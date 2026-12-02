export const administrationPermissions = ['usuarios.ver', 'usuarios.crear', 'usuarios.editar', 'usuarios.asignar_roles', 'roles.ver', 'roles.crear', 'roles.editar', 'roles.permisos',
  'juntas.ver', 'juntas.editar', 'catalogos.ver', 'catalogos.editar', 'bitacora.ver'] as const;
export const operationPermissions = [
  'abonados.ver', 'abonados.crear', 'abonados.editar',
  'conexiones.ver', 'conexiones.crear', 'conexiones.editar', 'conexiones.estado',
  'cobros.ver', 'cobros.editar', 'cobros.verificar', 'cobros.anular', 'cobros.suspender',
  'reclamos.ver', 'reclamos.crear', 'reclamos.responder',
  'invitaciones.ver', 'invitaciones.crear', 'invitaciones.revocar',
  'finanzas.ver', 'finanzas.editar', 'servicio.ver', 'servicio.editar',
  'ia.consultar',
] as const;
export const knownPermissions = [...administrationPermissions, ...operationPermissions] as const;
