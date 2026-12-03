import { AppError } from '../../errors/app-error.js';
import type { SqlConnection } from '../../security/repository.js';
import type { RespuestaIa, TurnoIa } from './asistente-ia.schema.js';

type Abonados = Omit<Extract<RespuestaIa, { tipo: 'abonados' }>, 'tipo' | 'codigo'>;
type Cuentas = Omit<Extract<RespuestaIa, { tipo: 'cuentas' }>, 'tipo' | 'codigo'>;
type Reclamos = Omit<Extract<RespuestaIa, { tipo: 'reclamos' }>, 'tipo' | 'codigo'>;
type Servicio = Omit<Extract<RespuestaIa, { tipo: 'servicio' }>, 'tipo' | 'codigo'>;
type Recaudacion = Pick<Extract<RespuestaIa, { tipo: 'recaudacion' }>, 'monto' | 'pagosValidos'>;
type Propietario = { juntaId: number; usuarioId: number };
type Conversacion = { conversacionId: string; titulo: string };
type Mensaje = {
  mensajeId: string; rol: 'usuario' | 'asistente'; texto: string; respuesta: unknown; creadoEn: Date;
};

const noEncontrada = () => new AppError('NOT_FOUND', 'Conversación no encontrada');

function parametrosConversacion({ juntaId, usuarioId }: Propietario, id: string) {
  if (BigInt(id) > 9223372036854775807n) throw noEncontrada();
  return [juntaId, usuarioId, id];
}

export class AsistenteIaRepository {
  constructor(private readonly connection: SqlConnection) {}

  async hoy(): Promise<string> {
    return (await this.connection.query<{ hoy: string }>('SELECT public.fn_hoy()::text AS hoy')).rows[0]!.hoy;
  }

  async verificarConversacion(propietario: Propietario, id: string, bloquear = false) {
    const { rows } = await this.connection.query(`
      SELECT 1 FROM public.ia_conversaciones
      WHERE junta_id=$1 AND usuario_id=$2 AND conversacion_id=$3::bigint
      ${bloquear ? 'FOR UPDATE' : ''}`, parametrosConversacion(propietario, id));
    if (!rows.length) throw noEncontrada();
  }

  async guardarTurno({ juntaId, usuarioId }: Propietario, id: string | undefined, pregunta: string, turno: TurnoIa) {
    try {
      if (id === undefined) {
        const titulo = Array.from(pregunta.replace(/\s+/g, ' ')).slice(0, 80).join('');
        const { rows } = await this.connection.query<{ id: string }>(`
          INSERT INTO public.ia_conversaciones(junta_id, usuario_id, titulo)
          VALUES ($1, $2, $3) RETURNING conversacion_id::text AS id`, [juntaId, usuarioId, titulo]);
        id = rows[0]!.id;
      }
      await this.connection.query(`
        INSERT INTO public.ia_mensajes(conversacion_id, rol, texto, respuesta)
        SELECT c.conversacion_id, m.rol, m.texto, m.respuesta
        FROM public.ia_conversaciones c
        CROSS JOIN (VALUES (1, 'usuario', $4::text, NULL), (2, 'asistente', $5::text, $6::jsonb))
          AS m(orden, rol, texto, respuesta)
        WHERE c.junta_id=$1 AND c.usuario_id=$2 AND c.conversacion_id=$3::bigint
        ORDER BY m.orden`, [juntaId, usuarioId, id, pregunta, turno.texto, JSON.stringify(turno.respuesta)]);
      await this.connection.query(`
        UPDATE public.ia_conversaciones SET actualizada_en=now()
        WHERE junta_id=$1 AND usuario_id=$2 AND conversacion_id=$3::bigint`, [juntaId, usuarioId, id]);
      return id;
    } catch {
      // El error de PostgreSQL puede incluir los valores de la fila.
      throw new AppError('INTERNAL_ERROR', 'No se pudo guardar el turno del asistente de IA');
    }
  }

  async listar({ juntaId, usuarioId }: Propietario, limit: number, offset: number) {
    type Fila = { total: number } & (
      (Conversacion & { actualizadaEn: Date }) | { conversacionId: null; titulo: null; actualizadaEn: null }
    );
    const { rows } = await this.connection.query<Fila>(`
      SELECT p.conversacion_id::text AS "conversacionId", p.titulo, p.actualizada_en AS "actualizadaEn", t.total
      FROM (SELECT count(*)::int AS total FROM public.ia_conversaciones WHERE junta_id=$1 AND usuario_id=$2) t
      LEFT JOIN (
        SELECT conversacion_id, titulo, actualizada_en FROM public.ia_conversaciones
        WHERE junta_id=$1 AND usuario_id=$2
        ORDER BY actualizada_en DESC, conversacion_id DESC LIMIT $3 OFFSET $4
      ) p ON true
      ORDER BY p.actualizada_en DESC, p.conversacion_id DESC`, [juntaId, usuarioId, limit, offset]);
    return {
      items: rows.flatMap(({ conversacionId, titulo, actualizadaEn }) =>
        conversacionId === null ? [] : [{ conversacionId, titulo, actualizadaEn: actualizadaEn.toISOString() }]),
      total: rows[0]!.total,
    };
  }

  async detalle(propietario: Propietario, id: string) {
    const { rows } = await this.connection.query<Conversacion & (Mensaje | { mensajeId: null })>(`
      SELECT c.conversacion_id::text AS "conversacionId", c.titulo, m.mensaje_id::text AS "mensajeId",
        m.rol, m.texto, m.respuesta, m.creado_en AS "creadoEn"
      FROM public.ia_conversaciones c
      LEFT JOIN public.ia_mensajes m ON m.conversacion_id=c.conversacion_id
      WHERE c.junta_id=$1 AND c.usuario_id=$2 AND c.conversacion_id=$3::bigint
      ORDER BY m.mensaje_id ASC`, parametrosConversacion(propietario, id));
    if (!rows.length) throw noEncontrada();
    return {
      conversacionId: rows[0]!.conversacionId, titulo: rows[0]!.titulo,
      mensajes: rows.flatMap(row => {
        if (row.mensajeId === null) return [];
        const { mensajeId, rol, texto, respuesta, creadoEn } = row;
        return [{ mensajeId, rol, texto, respuesta, creadoEn: creadoEn.toISOString() }];
      }),
    };
  }

  async borrar(propietario: Propietario, id: string) {
    const { rows } = await this.connection.query(`
      DELETE FROM public.ia_conversaciones
      WHERE junta_id=$1 AND usuario_id=$2 AND conversacion_id=$3::bigint
      RETURNING conversacion_id::text`, parametrosConversacion(propietario, id));
    if (!rows.length) throw noEncontrada();
  }

  async abonados(juntaId: number): Promise<Abonados> {
    return (await this.connection.query<Abonados>(`
      SELECT count(*)::int AS total, count(*) FILTER (WHERE estado='activo')::int AS activos,
        count(*) FILTER (WHERE estado='inactivo')::int AS inactivos, public.fn_hoy()::text AS "fechaConsulta"
      FROM public.abonados WHERE junta_id=$1`, [juntaId])).rows[0]!;
  }

  async cuentas(juntaId: number): Promise<Cuentas> {
    return (await this.connection.query<Cuentas>(`
      WITH morosos AS (
        SELECT DISTINCT abonado_id FROM public.vw_reporte_morosos
        WHERE junta_id=$1 AND estado_conexion IN ('activa','suspendida') AND meses_adeudados > 0
      )
      SELECT count(*)::int AS poblacion, count(m.abonado_id)::int AS "enMora",
        (count(*) - count(m.abonado_id))::int AS "alDia", public.fn_hoy()::text AS "fechaCorte"
      FROM public.abonados a LEFT JOIN morosos m ON m.abonado_id=a.abonado_id
      WHERE a.junta_id=$1 AND a.estado='activo'`, [juntaId])).rows[0]!;
  }

  async recaudacion(juntaId: number, desde: string, hasta: string): Promise<Recaudacion> {
    return (await this.connection.query<Recaudacion>(`
      SELECT count(*)::int AS "pagosValidos", COALESCE(sum(total),0)::numeric(14,2)::text AS monto
      FROM public.pagos
      WHERE junta_id=$1 AND estado='registrado' AND estado_verificacion <> 'rechazado'
        AND fecha_pago BETWEEN $2::date AND $3::date`, [juntaId, desde, hasta])).rows[0]!;
  }

  async reclamos(juntaId: number): Promise<Reclamos> {
    return (await this.connection.query<Reclamos>(`
      SELECT count(*) FILTER (WHERE estado='abierto')::int AS abiertos,
        count(*) FILTER (WHERE estado='en_proceso')::int AS "enProceso",
        count(*) FILTER (WHERE estado='resuelto')::int AS resueltos,
        count(*) FILTER (WHERE estado='rechazado')::int AS rechazados,
        public.fn_hoy()::text AS "fechaConsulta"
      FROM public.reclamos WHERE junta_id=$1`, [juntaId])).rows[0]!;
  }

  async servicio(juntaId: number): Promise<Servicio> {
    return (await this.connection.query<Servicio>(`
      SELECT
        (SELECT count(*) FROM public.mantenimientos WHERE junta_id=$1 AND estado='pendiente')::int AS "mantenimientosPendientes",
        (SELECT count(*) FROM public.mantenimientos WHERE junta_id=$1 AND estado='en_proceso')::int AS "mantenimientosEnProceso",
        (SELECT count(*) FROM public.interrupciones i
          JOIN public.calles c ON c.calle_id=i.calle_id
          JOIN public.sectores s ON s.sector_id=c.sector_id
          WHERE s.junta_id=$1 AND i.fecha_inicio <= now() AND i.fecha_fin IS NULL)::int AS "interrupcionesActivas",
        public.fn_hoy()::text AS "fechaConsulta"`, [juntaId])).rows[0]!;
  }
}
