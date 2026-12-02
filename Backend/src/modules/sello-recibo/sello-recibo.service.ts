import { createHash, randomUUID } from 'node:crypto';
import { AppError } from '../../errors/app-error.js';
import type { Identity, SecurityTx } from '../../security/repository.js';
import type { SecurityService } from '../../security/service.js';
import type { AlmacenamientoSellos } from './almacenamiento.js';
import { SelloInvalido, validarSelloPng } from './png.js';

type Sello = { bucket: string; clave: string; sha256: string; tamanoBytes: number; ancho: number; alto: number; actualizadaEn: string };
export type SelloEstado = { existe: true; actualizadaEn: string; ancho: number; alto: number; tamanoBytes: number } | { existe: false };

const sqlFailure = (error: unknown): never => { if (error instanceof AppError) throw error; throw new AppError('INTERNAL_ERROR', 'No se pudo guardar el sello'); };
const unavailable = () => new AppError('ALMACENAMIENTO_NO_DISPONIBLE', 'El almacenamiento no está disponible');
const instante = "to_char(actualizada_en AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')";

/**
 * Firma o sello de la junta que se imprime en sus recibos: una imagen PNG sin fondo por junta. Lectura con `cobros.ver`
 * (se necesita para imprimir); alta, reemplazo y baja con `juntas.editar`, porque es el aval de la junta.
 */
export class SelloReciboService {
  constructor(private readonly security: SecurityService, private readonly storage: AlmacenamientoSellos | undefined, private readonly log: (mensaje: string) => void) {}

  private configured(): AlmacenamientoSellos {
    if (!this.storage) throw new AppError('ALMACENAMIENTO_NO_CONFIGURADO', 'El almacenamiento del sello no está configurado');
    return this.storage;
  }
  private async find(tx: SecurityTx, juntaId: number) {
    return (await tx.connection.query<Sello>(`SELECT bucket,clave,sha256,tamano_bytes AS "tamanoBytes",ancho,alto,${instante} AS "actualizadaEn"
      FROM public.juntas_sellos WHERE junta_id=$1`, [juntaId])).rows[0] ?? null;
  }
  private async cleanup(sello: { clave: string; bucket: string }) {
    try { await this.configured().borrar(sello.clave, sello.bucket); } catch { this.log('No se pudo eliminar un objeto de sello de junta'); }
  }

  async estado(identity: Identity, juntaId: number): Promise<SelloEstado> {
    const sello = await this.security.withActor(identity, async (tx, actor) => {
      await tx.authorize(actor, juntaId, 'cobros.ver');
      return this.find(tx, juntaId);
    }).catch(sqlFailure);
    return sello ? { existe: true, actualizadaEn: sello.actualizadaEn, ancho: sello.ancho, alto: sello.alto, tamanoBytes: sello.tamanoBytes } : { existe: false };
  }

  async imagen(identity: Identity, juntaId: number) {
    const sello = await this.security.withActor(identity, async (tx, actor) => {
      await tx.authorize(actor, juntaId, 'cobros.ver');
      const sello = await this.find(tx, juntaId);
      if (!sello) throw new AppError('NOT_FOUND', 'La junta no tiene sello cargado');
      this.configured();
      return sello;
    }).catch(sqlFailure);
    let bytes: Buffer;
    try { bytes = await this.configured().obtener(sello.clave, sello.bucket); } catch (error) { if (error instanceof AppError) throw error; throw unavailable(); }
    return { bytes, sha256: sello.sha256 };
  }

  async guardar(identity: Identity, juntaId: number, bytes: Buffer) {
    // Autorizar antes de cualquier efecto en el almacenamiento y volver a comprobar al confirmar.
    await this.security.withActor(identity, async (tx, actor) => { await tx.authorize(actor, juntaId, 'juntas.editar'); this.configured(); }).catch(sqlFailure);
    let medidas: { ancho: number; alto: number };
    try { medidas = validarSelloPng(bytes); }
    catch (error) { throw error instanceof SelloInvalido ? new AppError('BAD_REQUEST', error.message) : error; }
    const storage = this.configured();
    const nuevo = { bucket: storage.bucket ?? 'sellos-juntas', clave: `juntas/${juntaId}/sello/${randomUUID()}.png` };
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    try { await storage.subir(nuevo.clave, bytes, 'image/png'); }
    catch { await this.cleanup(nuevo); throw unavailable(); }
    let resultado: { anterior: Sello | null; actual: Sello };
    try {
      resultado = await this.security.withActor(identity, async (tx, actor) => {
        await tx.authorize(actor, juntaId, 'juntas.editar');
        await tx.connection.query("SELECT pg_advisory_xact_lock(hashtext('sello_junta'),$1)", [juntaId]);
        const anterior = await this.find(tx, juntaId);
        await tx.connection.query(`INSERT INTO public.juntas_sellos(junta_id,bucket,clave,tipo,tamano_bytes,ancho,alto,sha256,usuario_id)
          VALUES($1,$2,$3,'image/png',$4,$5,$6,$7,$8)
          ON CONFLICT(junta_id) DO UPDATE SET bucket=EXCLUDED.bucket,clave=EXCLUDED.clave,tipo=EXCLUDED.tipo,tamano_bytes=EXCLUDED.tamano_bytes,
            ancho=EXCLUDED.ancho,alto=EXCLUDED.alto,sha256=EXCLUDED.sha256,usuario_id=EXCLUDED.usuario_id,actualizada_en=now()`,
          [juntaId, nuevo.bucket, nuevo.clave, bytes.length, medidas.ancho, medidas.alto, sha256, actor.id]);
        // Solo el nombre del campo: nunca los bytes, la clave del objeto ni el hash.
        await tx.audit(actor.id, juntaId, 'CARGAR_SELLO_JUNTA', 'juntas_sellos', juntaId, { fields: ['sello'] }, 'sello_recibo');
        return { anterior, actual: (await this.find(tx, juntaId))! };
      });
    } catch (error) { await this.cleanup(nuevo); return sqlFailure(error); }
    if (resultado.anterior && resultado.anterior.clave !== nuevo.clave) await this.cleanup(resultado.anterior);
    const { actual } = resultado;
    return { existe: true as const, actualizadaEn: actual.actualizadaEn, ancho: actual.ancho, alto: actual.alto, tamanoBytes: actual.tamanoBytes };
  }

  async quitar(identity: Identity, juntaId: number) {
    const anterior = await this.security.withActor(identity, async (tx, actor) => {
      await tx.authorize(actor, juntaId, 'juntas.editar');
      await tx.connection.query("SELECT pg_advisory_xact_lock(hashtext('sello_junta'),$1)", [juntaId]);
      const anterior = await this.find(tx, juntaId);
      if (anterior) {
        this.configured();
        await tx.connection.query('DELETE FROM public.juntas_sellos WHERE junta_id=$1', [juntaId]);
        await tx.audit(actor.id, juntaId, 'QUITAR_SELLO_JUNTA', 'juntas_sellos', juntaId, { fields: ['sello'] }, 'sello_recibo');
      }
      return anterior;
    }).catch(sqlFailure);
    if (anterior) await this.cleanup(anterior);
  }
}
