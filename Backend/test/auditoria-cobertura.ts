// Explicit inventory: adding a mutating route requires an owner and execution evidence.
// This is classification, not a claim that comparing OpenAPI executes each mutation.
export type CoberturaAuditoria = { ruta: string; acciones: string[]; tabla: string; origen: 'API' | 'DBA' | 'mixto' | 'excepcion'; prueba: string; condicion?: string };
export const coberturaAuditoria: CoberturaAuditoria[] = [];
function grupo(prueba: string, origen: CoberturaAuditoria['origen'], filas: [string, string, string, string?][]) {
  for (const [ruta, acciones, tabla, condicion] of filas) coberturaAuditoria.push({ ruta, acciones: acciones ? acciones.split(',') : [], tabla, origen, prueba, ...(condicion ? { condicion } : {}) });
}
const j = '/juntas/{juntaId}';
grupo('asistente-ia-historial.test.ts', 'excepcion', [
  [`POST ${j}/asistente-ia/consultas`, '', 'ia_conversaciones, ia_mensajes',
    'Guarda un turno en el historial privado del actor. Sin auditoría de negocio.'],
  [`DELETE ${j}/asistente-ia/conversaciones/{conversacionId}`, '', 'ia_conversaciones, ia_mensajes',
    'Borra una conversación privada del actor y sus mensajes. Sin auditoría de negocio.'],
]);
grupo('conciliaciones-sql-integration.test.ts', 'API', [
  [`POST ${j}/conciliaciones`, 'CREAR_CONCILIACION', 'conciliaciones', 'Solo al generar; replay no agrega evento'],
]);
grupo('security.test.ts', 'API', [
  ['POST /auth/login','LOGIN','auth_sesiones','Solo credencial válida'],
  ['POST /auth/refresh','REFRESH,REFRESH_REUTILIZADO','auth_sesiones','Reutilización revoca; token inventado no audita actor ajeno'],
  ['POST /auth/logout','LOGOUT','auth_sesiones'],
  ['POST /auth/change-password','CAMBIO_PASSWORD','usuarios'],
  ['POST /auth/forgot-password','SOLICITUD_RECUPERACION','usuarios','Cuenta identificada; respuesta pública genérica'],
  ['POST /auth/reset-password','RESET_PASSWORD','usuarios'],
  ['PATCH /auth/me','EDITAR_PERFIL','usuarios'],
  ['POST /roles','CREAR_ROL','roles'],
  ['PUT /roles/{rolId}','EDITAR_ROL','roles'],
  [`POST ${j}/usuarios`,'CREAR_USUARIO','usuarios'],
  [`PATCH ${j}/usuarios/{usuarioId}`,'EDITAR_USUARIO','usuarios'],
  ['PATCH /usuarios/{usuarioId}','EDITAR_USUARIO','usuarios'],
  [`PATCH ${j}/usuarios/{usuarioId}/estado`,'ESTADO_USUARIO','usuarios'],
  [`PUT ${j}/usuarios/{usuarioId}/roles`,'ASIGNAR_ROLES','usuarios_roles'],
]);
grupo('s1-cierre.test.ts', 'API', [
  [`POST ${j}/usuarios/{usuarioId}/reset-password`,'RESET_PASSWORD_ADMIN','usuarios'],
  ['PATCH /roles/{rolId}/estado','ESTADO_ROL','roles'],
]);
grupo('rbac-dinamico.test.ts', 'API', [['PUT /roles/{rolId}/permisos','ASIGNAR_PERMISOS_ROL','roles']]);
grupo('sprint1-integration.test.ts', 'API', [
  ['POST /juntas','CREAR_JUNTA','juntas'], [`PATCH ${j}`,'EDITAR_JUNTA','juntas'],
  [`PATCH ${j}/estado`,'ESTADO_JUNTA','juntas'],
  [`PUT ${j}/configuracion`,'CONFIGURAR_JUNTA','juntas'], [`PATCH ${j}/configuracion`,'CONFIGURAR_JUNTA','juntas'],
  [`PUT ${j}/calendario/configuracion`,'CONFIGURAR_DISTRIBUCION','juntas'],
  [`POST ${j}/calendario`,'CREAR_TURNO','distribucion_programada'],
  [`PATCH ${j}/calendario/{registroId}`,'EDITAR_TURNO','distribucion_programada'],
  [`PATCH ${j}/calendario/{registroId}/estado`,'CANCELAR_TURNO','distribucion_programada'],
  [`POST ${j}/calendario/generar`,'GENERAR_DISTRIBUCION','distribucion_programada','Repetición sin turnos nuevos conserva auditoría del intento'],
]);
for (const [path, tabla, entidad] of [['sectores','sectores','SECTOR'],['calles','calles','CALLE'],['tipos-tarifa','tipos_tarifa','TIPO_TARIFA']] as const)
  grupo('sprint1-integration.test.ts', 'API', [
    [`POST ${j}/${path}`,`CREAR_${entidad}`,tabla],
    [`PATCH ${j}/${path}/{registroId}`,`EDITAR_${entidad}`,tabla],
    [`PATCH ${j}/${path}/{registroId}/estado`,`ESTADO_${entidad}`,tabla],
  ]);
grupo('sprint1-integration.test.ts', 'API', [[`POST ${j}/tarifas`,'CREAR_TARIFA','tarifas']]);
grupo('tarifas-correccion.test.ts', 'API', [[`PATCH ${j}/tarifas/{registroId}`,'EDITAR_TARIFA','tarifas']]);
grupo('tarifas-cancelacion.test.ts', 'API', [[`PATCH ${j}/tarifas/{registroId}/estado`,'CANCELAR_TARIFA','tarifas']]);
for (const [path, tabla, entidad] of [['abonados','abonados','ABONADO'],['conexiones','conexiones','CONEXION']] as const)
  grupo(path === 'abonados' ? 'operacion-abonados.test.ts' : 'operacion-conexiones.test.ts', 'API', [
    [`POST ${j}/${path}`,`CREAR_${entidad}`,tabla], [`PATCH ${j}/${path}/{registroId}`,`EDITAR_${entidad}`,tabla],
    ...(path === 'abonados' ? [[`PATCH ${j}/${path}/{registroId}/estado`,`ESTADO_${entidad}`,tabla] as [string,string,string]] : []),
  ]);
grupo('operacion-conexiones.test.ts', 'API', [
  [`POST ${j}/conexiones/{registroId}/activar`,'ACTIVAR_CONEXION','conexiones'],
  [`POST ${j}/conexiones/{registroId}/cancelar`,'CANCELAR_CONEXION','conexiones'],
]);
grupo('operacion-conexiones.test.ts', 'DBA', [[`POST ${j}/conexiones/{registroId}/suspension`,'CONEXION_SUSPENDIDA','conexiones']]);
grupo('operacion-conexiones.test.ts', 'mixto', [[`POST ${j}/conexiones/{registroId}/reconexion`,'CONEXION_RECONECTADA,INTENTAR_RECONEXION','conexiones','DBA si reconecta; API si queda pendiente']]);
grupo('operacion-cargos.test.ts', 'DBA', [[`POST ${j}/mensualidades/generar`,'GENERAR_MENSUALIDADES','cargos']]);
grupo('operacion-cargos.test.ts', 'API', [
  [`POST ${j}/conexiones/{registroId}/cargo-pegue`,'CREAR_CARGO_PEGUE','cargos'],
  [`POST ${j}/conexiones/{registroId}/cargos-anticipados`,'GENERAR_CARGOS_ANTICIPADOS','conexiones'],
  [`POST ${j}/cargos/{registroId}/anulacion`,'ANULAR_CARGO','cargos'],
]);
grupo('operacion-pagos.test.ts', 'DBA', [
  [`POST ${j}/pagos`,'PAGO_REGISTRADO','pagos','Replay idempotente no crea otra entrada; pagos-idempotencia.test.ts'],
  [`POST ${j}/pagos/{registroId}/anulacion`,'PAGO_ANULADO','pagos'],
  [`POST ${j}/pagos/{registroId}/verificacion`,'PAGO_VERIFICADO,PAGO_RECHAZADO','pagos'],
]);
grupo('operacion-tarifa-conexion.test.ts', 'API', [[`PATCH ${j}/conexiones/{registroId}/excepcion-tarifa`,'EDITAR_EXCEPCION_TARIFA','conexiones']]);
grupo('finanzas-integration.test.ts', 'API', [
  [`POST ${j}/cuentas-bancarias`,'CREAR_CUENTA_BANCARIA','cuentas_bancarias'],
  [`PATCH ${j}/cuentas-bancarias/{registroId}`,'EDITAR_CUENTA_BANCARIA','cuentas_bancarias'],
  [`POST ${j}/movimientos`,'REGISTRAR_GASTO','movimientos'],
  [`POST ${j}/movimientos/{registroId}/anulacion`,'ANULAR_MOVIMIENTO','movimientos'],
]);
grupo('finanzas-auditoria.test.ts', 'API', [
  [`PATCH ${j}/cuentas-bancarias/{registroId}/estado`,'ESTADO_CUENTA_BANCARIA','cuentas_bancarias'],
  [`PUT ${j}/mapeo-cargo-categoria/{tipoCargo}`,'ACTUALIZAR_MAPEO_CARGO','mapeo_cargo_categoria'],
]);
for (const path of [`${j}/categorias-financieras`, '/finanzas/categorias']) grupo('finanzas-auditoria.test.ts','API',[
  [`POST ${path}`,'CREAR_CATEGORIA_FINANCIERA','categorias_financieras'],
  [`PATCH ${path}/{registroId}`,'EDITAR_CATEGORIA_FINANCIERA','categorias_financieras'],
  [`PATCH ${path}/{registroId}/estado`,'ESTADO_CATEGORIA_FINANCIERA','categorias_financieras'],
]);
grupo('finanzas-saldos-informes.test.ts','API',[[`POST ${j}/saldos-bancarios`,'REGISTRAR_SALDO_CORTE','saldos_bancarios']]);
for (const [path, tabla, entidad] of [['interrupciones','interrupciones','INTERRUPCION'],['mantenimientos','mantenimientos','MANTENIMIENTO']] as const)
  grupo('servicio-integration.test.ts','API',[[`POST ${j}/${path}`,`CREAR_${entidad}`,tabla],[`PATCH ${j}/${path}/{registroId}`,`EDITAR_${entidad}`,tabla]]);
grupo('servicio-integration.test.ts','API',[[`PUT ${j}/mantenimientos/{registroId}/foto`,'SUBIR_FOTO_MANTENIMIENTO','mantenimientos']]);
grupo('reclamos-integration.test.ts','API',[
  [`POST ${j}/reclamos`,'CREAR_RECLAMO','reclamos'], [`PATCH ${j}/reclamos/{registroId}`,'EDITAR_RECLAMO','reclamos'],
  [`POST ${j}/reclamos/{registroId}/respuesta`,'RESPONDER_RECLAMO','reclamos'], [`PUT ${j}/reclamos/{registroId}/foto`,'FOTO_RECLAMO','reclamos'],
]);
grupo('invitaciones-integration.test.ts','API',[
  [`POST ${j}/invitaciones`,'CREAR_INVITACION','invitaciones'],
  [`POST ${j}/invitaciones/{registroId}/reenvio`,'REENVIAR_INVITACION','invitaciones','Envío de correo posterior al commit; se informa si falla'],
  [`POST ${j}/invitaciones/{registroId}/revocacion`,'REVOCAR_INVITACION','invitaciones'],
  ['POST /invitaciones/{token}/aceptacion','ACEPTAR_INVITACION','invitaciones','Actor es la cuenta creada'],
]);
grupo('registro-juntas.test.ts','API',[
  ['POST /solicitudes-registro/{solicitudId}/aprobacion','APROBAR_REGISTRO_JUNTA,CREAR_JUNTA,CREAR_USUARIO','solicitudes_registro_junta'],
  ['POST /solicitudes-registro/{solicitudId}/rechazo','RECHAZAR_REGISTRO_JUNTA','solicitudes_registro_junta'],
]);
grupo('registro-juntas.test.ts','excepcion',[
  ['POST /registro-juntas','','solicitudes_registro_junta','Solicitud pública sin actor autenticado: conserva solicitud e IP, no crea cuentas, roles ni junta; aprobación y rechazo sí se auditan'],
]);
grupo('foto-perfil.test.ts','API',[
  ['PUT /auth/me/foto','FOTO_PERFIL_ACTUALIZAR','usuarios_fotos'],
  ['DELETE /auth/me/foto','FOTO_PERFIL_ELIMINAR','usuarios_fotos','Sin foto no hay cambio efectivo ni entrada nueva'],
  ['DELETE /usuarios/{usuarioId}/foto','FOTO_PERFIL_ELIMINAR','usuarios_fotos','Sin foto no hay cambio efectivo ni entrada nueva'],
]);
grupo('sello-recibo.test.ts','API',[
  [`PUT ${j}/sello-recibo`,'CARGAR_SELLO_JUNTA','juntas_sellos'],
  [`DELETE ${j}/sello-recibo`,'QUITAR_SELLO_JUNTA','juntas_sellos','Baja sin sello idempotente; no audita cambio inexistente'],
]);
