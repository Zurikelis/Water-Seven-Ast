import type { SqlConnection } from './repository.js';
import { knownPermissions } from './policy.js';
export const permissionCatalogError='catálogo de permisos no cargado: aplique el script 018 del DBA';
export async function inspectSecuritySchema(connection: SqlConnection) {
  const expected: Record<string, string[]> = {
    usuarios: ['usuario_id','junta_id','usuario','correo','contrasena_hash','primer_nombre','primer_apellido','estado','debe_cambiar_password','auth_version'],
    roles: ['rol_id','junta_id','codigo','nombre','descripcion','estado'], usuarios_roles: ['usuario_id','rol_id','junta_id'],
    juntas: ['junta_id','nombre','direccion','personeria_juridica','telefono','correo','logo','estado','fecha_creacion',
      'meses_suspension','dia_vencimiento_mes','costo_reconexion','costo_pegue','distribucion_ciclo_dias','distribucion_horas_turno','distribucion_fecha_base','distribucion_hora_inicio'],
    distribucion_programada:['distribucion_id','junta_id','sector_id','fecha','hora_inicio','hora_fin','estado','observaciones','inicio_real','fin_real','inicio_marcado_por','fin_marcado_por'],
    sectores: ['sector_id','junta_id','nombre','estado'], calles: ['calle_id','sector_id','nombre','estado'],
    tipos_tarifa: ['tipo_tarifa_id','junta_id','codigo','nombre','descripcion','estado','requiere_tercera_edad','requiere_cisterna'],
    tarifas: ['tarifa_id','tipo_tarifa_id','monto_mensual','vigente_desde','vigente_hasta'],
    bitacora: ['bitacora_id','junta_id','usuario_id','accion','tabla','registro_id','detalle','ip_origen','fecha'],
    auth_sesiones: ['sesion_id','usuario_id','auth_version','creada_en','ultimo_uso','expira_en','revocada_en'],
    auth_refresh_tokens: ['sesion_id','token_hash','creado_en','expira_en','consumido_en'],
    auth_recuperaciones: ['usuario_id','auth_version','token_hash','creado_en','expira_en','usado_en'],
  };
  const columns = (await connection.query<{ table_name: string; column_name: string }>("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public'", [])).rows;
  const pending = Object.entries(expected).flatMap(([table, names]) => names.filter(name => !columns.some(c => c.table_name === table && c.column_name === name)).map(name => `${table}.${name}`));
  const triggers = (await connection.query<{ name: string }>("SELECT tgname AS name FROM pg_trigger WHERE NOT tgisinternal AND tgenabled <> 'D' AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace)", [])).rows;
  for (const name of ['trg_usuarios_auth_version','trg_usuarios_roles_auth_version','trg_usuarios_roles_set_junta']) if (!triggers.some(t => t.name === name)) pending.push(name);
  const keys = (await connection.query<{ definition: string }>("SELECT pg_get_constraintdef(oid,true) AS definition FROM pg_constraint WHERE conrelid=to_regclass('public.usuarios_roles') AND contype='f'", [])).rows.map(k => k.definition.replaceAll(' ', ''));
  for (const [column,target] of [['usuario_id','usuarios'],['rol_id','roles']]) {
    if (!keys.some(k => k.includes(`FOREIGNKEY(${column},junta_id)REFERENCES${target}(${column},junta_id)`))) pending.push(`usuarios_roles → ${target}(${column},junta_id)`);
  }
  const exclusions = (await connection.query<{ name: string }>("SELECT conname AS name FROM pg_constraint WHERE conrelid=to_regclass('public.tarifas') AND contype='x'", [])).rows;
  if (!exclusions.some(c => c.name === 'ex_tarifas_sin_traslape')) pending.push('ex_tarifas_sin_traslape');
  const routines=(await connection.query<{exists:boolean}>("SELECT to_regprocedure('public.sp_distribucion_generar(integer,date,date)') IS NOT NULL AS exists",[])).rows;
  if(!routines[0]?.exists)pending.push('sp_distribucion_generar(integer,date,date)');
  const catalog=(await connection.query<{code:string}>('SELECT codigo AS code FROM public.permisos ORDER BY codigo')).rows.map(row => row.code);
  if (catalog.length === 0 || knownPermissions.some(code => !catalog.includes(code))) throw new Error(permissionCatalogError);
  return { ready: pending.length === 0, pending };
}
