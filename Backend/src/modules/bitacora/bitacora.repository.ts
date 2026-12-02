import type { SqlConnection } from '../../security/repository.js';
import type { AuditQuery } from './bitacora.schema.js';

// Historical DBA events may lack module. Fixed SQL only; never interpolate filter values.
const moduleSql = `COALESCE(CASE WHEN jsonb_typeof(b.detalle->'module')='string' THEN NULLIF(btrim(b.detalle->>'module'),'') END,
  CASE
    WHEN b.tabla IN ('pagos','pago_detalle','cargos','suspensiones','reconexiones') THEN 'cobros'
    WHEN b.tabla IN ('cuentas_bancarias','movimientos','saldos_bancarios','categorias_financieras','mapeo_cargo_categoria') THEN 'finanzas'
    WHEN b.tabla IN ('abonados','conexiones','conexion_estado_historial') THEN 'operacion'
    WHEN b.tabla IN ('sectores','calles','tipos_tarifa','tarifas','distribucion_programada') THEN 'catalogos'
    WHEN b.tabla IN ('usuarios','usuarios_roles','roles','roles_permisos','auth_sesiones','auth_recuperaciones') THEN 'security'
    WHEN b.tabla='juntas' THEN 'juntas'
    WHEN b.tabla='juntas_sellos' THEN 'sello_recibo'
    WHEN b.tabla='usuarios_fotos' THEN 'foto_perfil'
    WHEN b.tabla IN ('invitaciones','invitaciones_roles') THEN 'invitaciones'
    WHEN b.tabla='solicitudes_registro_junta' THEN 'registro'
    WHEN b.tabla='reclamos' THEN 'reclamos'
    WHEN b.tabla IN ('mantenimientos','interrupciones') THEN 'servicio'
    ELSE 'sin_clasificar' END)`;

// Categoría de la acción, para el color y el filtro: una sola expresión, como el módulo. Lo que no se lista es edición.
const categoriaSql = `CASE
  WHEN b.accion IN ('LOGIN','LOGOUT','REFRESH','REFRESH_REUTILIZADO','CAMBIO_PASSWORD','SOLICITUD_RECUPERACION','RESET_PASSWORD') THEN 'sesion'
  WHEN b.accion ~ '^(ANULAR|CANCELAR|QUITAR|ELIMINAR|REVOCAR|RECHAZAR)_' OR b.accion ~ '_(ELIMINAR|ANULADO|RECHAZADO|SUSPENDIDA)$' THEN 'anulacion'
  WHEN b.accion ~ '^(CREAR|REGISTRAR|APROBAR|ACEPTAR|ACTIVAR|GENERAR|CARGAR|SUBIR|IMPORTACION)_' OR b.accion IN ('PAGO_REGISTRADO','INFRACCION_REGISTRADA') THEN 'creacion'
  ELSE 'edicion' END`;

// Quién lo hizo: nombre, correo y roles activos en la junta del evento (la propia de la cuenta si el evento no tiene junta).
// Nunca DNI ni credenciales. El superadmin figura como Superadministrador.
const usuarioSql = `CASE WHEN u.usuario_id IS NULL THEN NULL ELSE jsonb_build_object(
  'nombre',u.primer_nombre||' '||u.primer_apellido,'correo',u.correo,
  'roles',COALESCE((SELECT jsonb_agg(x.nombre ORDER BY x.nombre) FROM (
      SELECT DISTINCT CASE WHEN r.codigo='superadmin' THEN 'Superadministrador' ELSE r.nombre END AS nombre
      FROM public.usuarios_roles ur JOIN public.roles r ON r.rol_id=ur.rol_id AND r.junta_id=ur.junta_id
      WHERE ur.usuario_id=u.usuario_id AND ur.junta_id=COALESCE(b.junta_id,u.junta_id) AND r.estado='activo') x),'[]'::jsonb)) END`;

function filtered(juntaId: number | undefined, query: AuditQuery) {
  const values: unknown[] = [];
  const conditions: string[] = [];
  const add = (expression: string, value: unknown) => { values.push(value); conditions.push(`${expression}$${values.length}`); };
  if (juntaId !== undefined) add('b.junta_id=', juntaId);
  if (query.usuarioId !== undefined) add('b.usuario_id=', query.usuarioId);
  if (query.registroId !== undefined) add('b.registro_id=', query.registroId);
  if (query.accion) add('b.accion=', query.accion);
  if (query.tabla) add('b.tabla=', query.tabla);
  if (query.modulo) add(`${moduleSql}=`, query.modulo);
  if (query.categoria) add(`${categoriaSql}=`, query.categoria);
  if (query.persona) {
    // Búsqueda literal (position, sin comodines) en nombre o correo; solo acota eventos que ya pertenecen a la consulta.
    values.push(query.persona);
    conditions.push(`b.usuario_id IN (SELECT u.usuario_id FROM public.usuarios u WHERE position(lower($${values.length}::text)
      in lower(concat_ws(' ',u.primer_nombre,u.segundo_nombre,u.primer_apellido,u.segundo_apellido,u.correo)))>0)`);
  }
  if (query.desde) add('b.fecha>=', query.desde);
  if (query.hasta) add('b.fecha<=', query.hasta);
  return { values, where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '' };
}

export class PostgresBitacoraRepository {
  constructor(private readonly connection: SqlConnection) {}
  async listar(juntaId: number | undefined, query: AuditQuery) {
    const { values, where } = filtered(juntaId, query);
    values.push(query.limit, query.offset);
    return (await this.connection.query(`SELECT b.bitacora_id::text AS id,b.junta_id AS "juntaId",b.usuario_id AS "usuarioId",
      b.accion,b.tabla,b.registro_id::text AS "registroId",b.fecha::text AS fecha,b.ip_origen AS "ipOrigen",${moduleSql} AS modulo,
      ${categoriaSql} AS categoria,
      jsonb_strip_nulls(jsonb_build_object('module',b.detalle->'module','fields',b.detalle->'fields','roleIds',b.detalle->'roleIds','active',b.detalle->'active','tipoCargo',b.detalle->'tipoCargo',
        'motivo',CASE WHEN b.accion='CONEXION_SUSPENDIDA' AND jsonb_typeof(b.detalle->'motivo')='string' THEN to_jsonb(left(b.detalle->>'motivo',200)) END,
        'forzada',CASE WHEN b.accion='CONEXION_SUSPENDIDA' AND jsonb_typeof(b.detalle->'forzada')='boolean' THEN b.detalle->'forzada' END))
        || CASE WHEN jsonb_typeof(b.detalle->'cambios')='array' THEN jsonb_build_object('cambios',b.detalle->'cambios') ELSE '{}'::jsonb END AS detalle,
      ${usuarioSql} AS usuario,
      CASE WHEN j.junta_id IS NULL THEN NULL ELSE jsonb_build_object('nombre',j.nombre) END AS junta
      FROM public.bitacora b LEFT JOIN public.usuarios u ON u.usuario_id=b.usuario_id LEFT JOIN public.juntas j ON j.junta_id=b.junta_id
      ${where} ORDER BY b.bitacora_id DESC LIMIT $${values.length - 1} OFFSET $${values.length}`, values)).rows;
  }
  async resumen(juntaId: number | undefined, query: AuditQuery) {
    const { values, where } = filtered(juntaId, query);
    values.push(query.limit, query.offset);
    const result = await this.connection.query(`WITH filtrados AS (
        SELECT b.usuario_id,b.fecha FROM public.bitacora b ${where}
      ), actores AS (
        SELECT usuario_id,count(*)::int AS eventos,min(fecha) AS primera,max(fecha) AS ultima FROM filtrados GROUP BY usuario_id
      ), pagina AS (
        SELECT * FROM actores ORDER BY eventos DESC,usuario_id ASC NULLS LAST LIMIT $${values.length - 1} OFFSET $${values.length}
      ) SELECT (SELECT count(*)::int FROM filtrados) AS "totalEventos",(SELECT count(*)::int FROM actores) AS "totalActores",
        COALESCE((SELECT jsonb_agg(jsonb_build_object('usuarioId',usuario_id,'eventos',eventos,
          'primeraActividad',to_char(primera AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          'ultimaActividad',to_char(ultima AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
          ORDER BY eventos DESC,usuario_id ASC NULLS LAST) FROM pagina),'[]'::jsonb) AS "porActor"`, values);
    return result.rows[0];
  }
}
