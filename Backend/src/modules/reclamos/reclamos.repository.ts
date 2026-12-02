import type { SqlConnection } from '../../security/repository.js';
import { setClause } from '../operacion/operacion.sql.js';
import { Condiciones, instanteJunta, likeLiteral } from '../servicio/servicio.sql.js';
import type { CrearReclamo, EditarReclamo, ReclamoItem, ReclamosFiltro, ReclamosResponse, ResponderReclamo } from './reclamos.schema.js';

const tablas = `public.reclamos r LEFT JOIN public.conexiones c ON c.conexion_id=r.conexion_id AND c.junta_id=r.junta_id
  LEFT JOIN public.abonados a ON a.abonado_id=c.abonado_id AND a.junta_id=r.junta_id`;
const columnas = `r.reclamo_id AS "reclamoId", r.conexion_id AS "conexionId", c.codigo AS "conexionCodigo",
  CASE WHEN a.abonado_id IS NULL THEN NULL ELSE concat_ws(' ',a.primer_nombre,a.segundo_nombre,a.primer_apellido,a.segundo_apellido) END AS "abonadoNombre",
  r.categoria,r.tipo,r.descripcion,r.estado,${instanteJunta('r.fecha')} AS fecha,r.respuesta,
  ${instanteJunta('r.fecha_respuesta')} AS "fechaRespuesta",r.respondido_por AS "respondidoPor",r.usuario_id AS "usuarioId",
  (r.foto IS NOT NULL) AS "tieneFoto",r.datos_formulario AS "datosFormulario"`;
const editables = { categoria: 'categoria', tipo: 'tipo', descripcion: 'descripcion', conexionId: 'conexion_id', datosFormulario: 'datos_formulario' };

export class PostgresReclamosRepository {
  constructor(private readonly connection: SqlConnection) {}

  async conexion(juntaId: number, id: number) {
    return (await this.connection.query('SELECT 1 FROM public.conexiones WHERE junta_id=$1 AND conexion_id=$2', [juntaId,id])).rows.length > 0;
  }
  async bloquear(juntaId: number, id: number) {
    return (await this.connection.query<{ estado: ReclamoItem['estado'] }>('SELECT estado FROM public.reclamos WHERE junta_id=$1 AND reclamo_id=$2 FOR UPDATE', [juntaId,id])).rows[0] ?? null;
  }
  async obtener(juntaId: number, id: number) {
    return (await this.connection.query<ReclamoItem>(`SELECT ${columnas} FROM ${tablas} WHERE r.junta_id=$1 AND r.reclamo_id=$2`, [juntaId,id])).rows[0] ?? null;
  }
  async crear(juntaId: number, datos: CrearReclamo, usuarioId: number) {
    return (await this.connection.query<{ id: number }>(`INSERT INTO public.reclamos(junta_id,conexion_id,categoria,tipo,descripcion,usuario_id,datos_formulario)
      VALUES($1,$2,$3,$4,$5,$6,$7::jsonb) RETURNING reclamo_id AS id`,
    [juntaId,datos.conexionId ?? null,datos.categoria,datos.tipo,datos.descripcion,usuarioId,JSON.stringify(datos.datosFormulario ?? {})])).rows[0]!.id;
  }
  async editar(juntaId: number, id: number, datos: EditarReclamo) {
    const cambios = { ...datos, ...(datos.datosFormulario === undefined ? {} : { datosFormulario: JSON.stringify(datos.datosFormulario) }) };
    const set = setClause(editables, cambios, 3);
    await this.connection.query(`UPDATE public.reclamos SET ${set.sql} WHERE junta_id=$1 AND reclamo_id=$2`, [juntaId,id,...set.values]);
  }
  async responder(juntaId: number, id: number, datos: ResponderReclamo, usuarioId: number) {
    await this.connection.query(`UPDATE public.reclamos SET estado=$3::text,respuesta=$4,respondido_por=$5,
      fecha_respuesta=CASE WHEN $3::text IN ('resuelto','rechazado') THEN now() ELSE NULL END WHERE junta_id=$1 AND reclamo_id=$2`,
    [juntaId,id,datos.estado,datos.respuesta ?? null,datos.respuesta === undefined ? null : usuarioId]);
  }
  async listar(juntaId: number, filtro: ReclamosFiltro): Promise<ReclamosResponse> {
    const condiciones = new Condiciones(juntaId).si(filtro.categoria,'r.categoria=?').si(filtro.tipo,'r.tipo=?').si(filtro.estado,'r.estado=?')
      .si(filtro.conexionId,'r.conexion_id=?').si(filtro.desde,"(r.fecha AT TIME ZONE 'America/Tegucigalpa')::date>=?::date")
      .si(filtro.hasta,"(r.fecha AT TIME ZONE 'America/Tegucigalpa')::date<=?::date");
    if (filtro.q !== undefined) condiciones.add(`(r.descripcion ILIKE ? ESCAPE '\\' OR c.codigo ILIKE ? ESCAPE '\\' OR concat_ws(' ',a.primer_nombre,a.segundo_nombre,a.primer_apellido,a.segundo_apellido) ILIKE ? ESCAPE '\\')`, ...Array(3).fill(likeLiteral(filtro.q)));
    const where = condiciones.where('r.junta_id=$1');
    const total = (await this.connection.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${tablas} WHERE ${where}`, condiciones.values)).rows[0]!.n;
    const items = (await this.connection.query<ReclamoItem>(`SELECT ${columnas} FROM ${tablas} WHERE ${where} ORDER BY r.fecha DESC,r.reclamo_id DESC
      LIMIT $${condiciones.values.length+1} OFFSET $${condiciones.values.length+2}`, [...condiciones.values,filtro.limit,filtro.offset])).rows;
    const resumen = (await this.connection.query<ReclamosResponse['resumen']>(`SELECT count(*) FILTER (WHERE estado='abierto')::int AS abiertos,
      count(*) FILTER (WHERE estado='en_proceso')::int AS "enProceso",count(*) FILTER (WHERE estado='resuelto')::int AS resueltos,
      count(*) FILTER (WHERE estado='rechazado')::int AS rechazados FROM public.reclamos WHERE junta_id=$1`, [juntaId])).rows[0]!;
    return { items,total,resumen };
  }
  async guardarFoto(juntaId: number, id: number, foto: Buffer) {
    await this.connection.query('UPDATE public.reclamos SET foto=$3 WHERE junta_id=$1 AND reclamo_id=$2', [juntaId,id,foto]);
  }
  async foto(juntaId: number, id: number) {
    const row = (await this.connection.query<{ foto: Uint8Array | null }>('SELECT foto FROM public.reclamos WHERE junta_id=$1 AND reclamo_id=$2', [juntaId,id])).rows[0];
    return row === undefined ? undefined : row.foto === null ? null : Buffer.from(row.foto);
  }
}
