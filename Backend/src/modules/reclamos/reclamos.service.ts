import { AppError } from '../../errors/app-error.js';
import { tipoPorFirma, type TipoFoto } from '../servicio/foto.js';
import type { PostgresReclamosRepository } from './reclamos.repository.js';
import type { CrearReclamo, EditarReclamo, ReclamoItem, ReclamosFiltro, ResponderReclamo } from './reclamos.schema.js';

export const TRANSICIONES: Record<ReclamoItem['estado'], ResponderReclamo['estado'][]> = {
  abierto: ['en_proceso','resuelto','rechazado'], en_proceso: ['resuelto','rechazado'], resuelto: [], rechazado: [],
};
const noExiste = () => new AppError('NOT_FOUND','El reclamo no existe en esta junta');
export class ReclamosService {
  constructor(private readonly repo: PostgresReclamosRepository) {}
  private async validarConexion(juntaId: number, conexionId: number | null | undefined) {
    if (conexionId != null && !await this.repo.conexion(juntaId,conexionId)) throw new AppError('NOT_FOUND','La conexión no existe en esta junta');
  }
  private async bloquear(juntaId: number, id: number) {
    const actual = await this.repo.bloquear(juntaId,id);
    if (!actual) throw noExiste();
    return actual;
  }
  async obtener(juntaId: number, id: number) {
    const item = await this.repo.obtener(juntaId,id);
    if (!item) throw noExiste();
    return item;
  }
  listar(juntaId: number, filtro: ReclamosFiltro) { return this.repo.listar(juntaId,filtro); }
  async crear(juntaId: number, datos: CrearReclamo, actorId: number) {
    await this.validarConexion(juntaId,datos.conexionId);
    return this.obtener(juntaId,await this.repo.crear(juntaId,datos,actorId));
  }
  async editar(juntaId: number, id: number, datos: EditarReclamo) {
    if ((await this.bloquear(juntaId,id)).estado !== 'abierto') throw new AppError('CONFLICT','Solo se edita un reclamo abierto');
    await this.validarConexion(juntaId,datos.conexionId);
    await this.repo.editar(juntaId,id,datos);
    return this.obtener(juntaId,id);
  }
  async responder(juntaId: number, id: number, datos: ResponderReclamo, actorId: number) {
    const actual = await this.bloquear(juntaId,id);
    if (!TRANSICIONES[actual.estado].includes(datos.estado)) throw new AppError('CONFLICT','Cambio de estado no permitido');
    await this.repo.responder(juntaId,id,datos,actorId);
    return this.obtener(juntaId,id);
  }
  async subirFoto(juntaId: number, id: number, foto: Buffer, declarado: TipoFoto) {
    const actual = await this.bloquear(juntaId,id);
    if (actual.estado === 'resuelto' || actual.estado === 'rechazado') throw new AppError('CONFLICT','El reclamo ya está cerrado');
    if (tipoPorFirma(foto) !== declarado) throw new AppError('BAD_REQUEST','El archivo no es una imagen válida');
    await this.repo.guardarFoto(juntaId,id,foto);
    return this.obtener(juntaId,id);
  }
  async leerFoto(juntaId: number, id: number) {
    const foto = await this.repo.foto(juntaId,id);
    if (foto === undefined) throw noExiste();
    const tipo = foto === null ? null : tipoPorFirma(foto);
    if (foto === null || tipo === null) throw new AppError('NOT_FOUND','El reclamo no tiene foto');
    return { foto,tipo };
  }
}
