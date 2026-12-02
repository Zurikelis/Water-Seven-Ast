// Generado desde pg_constraint conservando el orden de cada FK compuesta.
import { relations } from 'drizzle-orm/relations';
import { authRefreshTokens, cuentasBancarias, tiposTarifa, abonados, conexiones, interrupciones, reclamos, importacionAbonados, conciliaciones, conciliacionesDetalle, sectores, roles, calles, usuariosRoles, suspensiones, saldosBancarios, cargos, usuarios, pagoDetalle, categoriasFinancieras, mantenimientos, authRecuperaciones, authSesiones, iaConversaciones, iaMensajes, bitacora, mapeoCargoCategoria, distribucionProgramada, pagos, movimientos, juntas, solicitudesRegistroJunta, permisos, tiposInfraccion, infracciones, usuariosFotos, tarifas, invitaciones, juntasSellos, rolesPermisos, contadoresRecibo, invitacionesRoles, conciliacionesIdempotencia, conciliacionesSaldosReales } from './schema.js';

export const authRefreshTokensRelations = relations(authRefreshTokens, ({ one, many }) => ({
  "auth_refresh_tokens_sesion_id_fkey": one(authSesiones, { fields: [authRefreshTokens.sesionId], references: [authSesiones.sesionId], relationName: "auth_refresh_tokens_sesion_id_fkey" }),
}));

export const cuentasBancariasRelations = relations(cuentasBancarias, ({ one, many }) => ({
  "cuentas_bancarias_junta_id_fkey": one(juntas, { fields: [cuentasBancarias.juntaId], references: [juntas.juntaId], relationName: "cuentas_bancarias_junta_id_fkey" }),
  "fk_conciliaciones_cuenta_reverse": many(conciliaciones, { relationName: "fk_conciliaciones_cuenta" }),
  "fk_conciliaciones_detalle_cuenta_reverse": many(conciliacionesDetalle, { relationName: "fk_conciliaciones_detalle_cuenta" }),
  "fk_conciliaciones_saldos_reales_cuenta_reverse": many(conciliacionesSaldosReales, { relationName: "fk_conciliaciones_saldos_reales_cuenta" }),
  "movimientos_cuenta_id_fkey_reverse": many(movimientos, { relationName: "movimientos_cuenta_id_fkey" }),
  "fk_pagos_cuenta_junta_reverse": many(pagos, { relationName: "fk_pagos_cuenta_junta" }),
  "saldos_bancarios_cuenta_id_fkey_reverse": many(saldosBancarios, { relationName: "saldos_bancarios_cuenta_id_fkey" }),
}));

export const tiposTarifaRelations = relations(tiposTarifa, ({ one, many }) => ({
  "tipos_tarifa_junta_id_fkey": one(juntas, { fields: [tiposTarifa.juntaId], references: [juntas.juntaId], relationName: "tipos_tarifa_junta_id_fkey" }),
  "fk_abonados_tipo_tarifa_reverse": many(abonados, { relationName: "fk_abonados_tipo_tarifa" }),
  "fk_conexiones_tipo_tarifa_reverse": many(conexiones, { relationName: "fk_conexiones_tipo_tarifa" }),
  "tarifas_tipo_tarifa_id_fkey_reverse": many(tarifas, { relationName: "tarifas_tipo_tarifa_id_fkey" }),
}));

export const abonadosRelations = relations(abonados, ({ one, many }) => ({
  "abonados_junta_id_fkey": one(juntas, { fields: [abonados.juntaId], references: [juntas.juntaId], relationName: "abonados_junta_id_fkey" }),
  "fk_abonados_tipo_tarifa": one(tiposTarifa, { fields: [abonados.tipoTarifaId, abonados.juntaId], references: [tiposTarifa.tipoTarifaId, tiposTarifa.juntaId], relationName: "fk_abonados_tipo_tarifa" }),
  "fk_conexiones_abonados_reverse": many(conexiones, { relationName: "fk_conexiones_abonados" }),
}));

export const conexionesRelations = relations(conexiones, ({ one, many }) => ({
  "conexiones_junta_id_fkey": one(juntas, { fields: [conexiones.juntaId], references: [juntas.juntaId], relationName: "conexiones_junta_id_fkey" }),
  "fk_conexiones_abonados": one(abonados, { fields: [conexiones.abonadoId, conexiones.juntaId], references: [abonados.abonadoId, abonados.juntaId], relationName: "fk_conexiones_abonados" }),
  "fk_conexiones_calles": one(calles, { fields: [conexiones.calleId, conexiones.sectorId], references: [calles.calleId, calles.sectorId], relationName: "fk_conexiones_calles" }),
  "fk_conexiones_sectores": one(sectores, { fields: [conexiones.sectorId, conexiones.juntaId], references: [sectores.sectorId, sectores.juntaId], relationName: "fk_conexiones_sectores" }),
  "fk_conexiones_tipo_tarifa": one(tiposTarifa, { fields: [conexiones.tipoTarifaId, conexiones.juntaId], references: [tiposTarifa.tipoTarifaId, tiposTarifa.juntaId], relationName: "fk_conexiones_tipo_tarifa" }),
  "fk_cargo_conexion_reverse": many(cargos, { relationName: "fk_cargo_conexion" }),
  "fk_infracciones_conexion_reverse": many(infracciones, { relationName: "fk_infracciones_conexion" }),
  "fk_pagos_conexion_junta_reverse": many(pagos, { relationName: "fk_pagos_conexion_junta" }),
  "pagos_conexion_id_fkey_reverse": many(pagos, { relationName: "pagos_conexion_id_fkey" }),
  "fk_reclamos_conexion_junta_reverse": many(reclamos, { relationName: "fk_reclamos_conexion_junta" }),
  "suspensiones_conexion_id_fkey_reverse": many(suspensiones, { relationName: "suspensiones_conexion_id_fkey" }),
}));

export const interrupcionesRelations = relations(interrupciones, ({ one, many }) => ({
  "interrupciones_calle_id_fkey": one(calles, { fields: [interrupciones.calleId], references: [calles.calleId], relationName: "interrupciones_calle_id_fkey" }),
  "interrupciones_usuario_id_fkey": one(usuarios, { fields: [interrupciones.usuarioId], references: [usuarios.usuarioId], relationName: "interrupciones_usuario_id_fkey" }),
}));

export const reclamosRelations = relations(reclamos, ({ one, many }) => ({
  "fk_reclamos_conexion_junta": one(conexiones, { fields: [reclamos.conexionId, reclamos.juntaId], references: [conexiones.conexionId, conexiones.juntaId], relationName: "fk_reclamos_conexion_junta" }),
  "fk_reclamos_junta": one(juntas, { fields: [reclamos.juntaId], references: [juntas.juntaId], relationName: "fk_reclamos_junta" }),
  "reclamos_respondido_por_fkey": one(usuarios, { fields: [reclamos.respondidoPor], references: [usuarios.usuarioId], relationName: "reclamos_respondido_por_fkey" }),
  "reclamos_usuario_id_fkey": one(usuarios, { fields: [reclamos.usuarioId], references: [usuarios.usuarioId], relationName: "reclamos_usuario_id_fkey" }),
}));

export const importacionAbonadosRelations = relations(importacionAbonados, ({ one, many }) => ({
  "importacion_abonados_junta_id_fkey": one(juntas, { fields: [importacionAbonados.juntaId], references: [juntas.juntaId], relationName: "importacion_abonados_junta_id_fkey" }),
}));

export const conciliacionesRelations = relations(conciliaciones, ({ one, many }) => ({
  "conciliaciones_junta_id_fkey": one(juntas, { fields: [conciliaciones.juntaId], references: [juntas.juntaId], relationName: "conciliaciones_junta_id_fkey" }),
  "fk_conciliaciones_cuenta": one(cuentasBancarias, { fields: [conciliaciones.cuentaId, conciliaciones.juntaId], references: [cuentasBancarias.cuentaId, cuentasBancarias.juntaId], relationName: "fk_conciliaciones_cuenta" }),
  "fk_conciliaciones_generado_por": one(usuarios, { fields: [conciliaciones.generadoPor, conciliaciones.juntaId], references: [usuarios.usuarioId, usuarios.juntaId], relationName: "fk_conciliaciones_generado_por" }),
  "fk_conciliaciones_detalle_cabecera_reverse": many(conciliacionesDetalle, { relationName: "fk_conciliaciones_detalle_cabecera" }),
  "fk_conciliaciones_idempotencia_conciliacion_reverse": many(conciliacionesIdempotencia, { relationName: "fk_conciliaciones_idempotencia_conciliacion" }),
  "fk_conciliaciones_saldos_reales_cabecera_reverse": many(conciliacionesSaldosReales, { relationName: "fk_conciliaciones_saldos_reales_cabecera" }),
}));

export const conciliacionesDetalleRelations = relations(conciliacionesDetalle, ({ one, many }) => ({
  "fk_conciliaciones_detalle_cabecera": one(conciliaciones, { fields: [conciliacionesDetalle.conciliacionId, conciliacionesDetalle.juntaId], references: [conciliaciones.conciliacionId, conciliaciones.juntaId], relationName: "fk_conciliaciones_detalle_cabecera" }),
  "fk_conciliaciones_detalle_categoria": one(categoriasFinancieras, { fields: [conciliacionesDetalle.categoriaId], references: [categoriasFinancieras.categoriaId], relationName: "fk_conciliaciones_detalle_categoria" }),
  "fk_conciliaciones_detalle_cuenta": one(cuentasBancarias, { fields: [conciliacionesDetalle.cuentaId, conciliacionesDetalle.juntaId], references: [cuentasBancarias.cuentaId, cuentasBancarias.juntaId], relationName: "fk_conciliaciones_detalle_cuenta" }),
  "fk_conciliaciones_detalle_movimiento": one(movimientos, { fields: [conciliacionesDetalle.movimientoId], references: [movimientos.movimientoId], relationName: "fk_conciliaciones_detalle_movimiento" }),
}));

export const sectoresRelations = relations(sectores, ({ one, many }) => ({
  "sectores_junta_id_fkey": one(juntas, { fields: [sectores.juntaId], references: [juntas.juntaId], relationName: "sectores_junta_id_fkey" }),
  "calles_sector_id_fkey_reverse": many(calles, { relationName: "calles_sector_id_fkey" }),
  "fk_conexiones_sectores_reverse": many(conexiones, { relationName: "fk_conexiones_sectores" }),
  "fk_distribucion_sector_reverse": many(distribucionProgramada, { relationName: "fk_distribucion_sector" }),
  "fk_mantenimiento_sector_reverse": many(mantenimientos, { relationName: "fk_mantenimiento_sector" }),
}));

export const rolesRelations = relations(roles, ({ one, many }) => ({
  "roles_junta_id_fkey": one(juntas, { fields: [roles.juntaId], references: [juntas.juntaId], relationName: "roles_junta_id_fkey" }),
  "fk_invitaciones_roles_rol_reverse": many(invitacionesRoles, { relationName: "fk_invitaciones_roles_rol" }),
  "roles_permisos_rol_id_fkey_reverse": many(rolesPermisos, { relationName: "roles_permisos_rol_id_fkey" }),
  "fk_usuarios_roles_rol_junta_reverse": many(usuariosRoles, { relationName: "fk_usuarios_roles_rol_junta" }),
}));

export const callesRelations = relations(calles, ({ one, many }) => ({
  "calles_sector_id_fkey": one(sectores, { fields: [calles.sectorId], references: [sectores.sectorId], relationName: "calles_sector_id_fkey" }),
  "fk_conexiones_calles_reverse": many(conexiones, { relationName: "fk_conexiones_calles" }),
  "interrupciones_calle_id_fkey_reverse": many(interrupciones, { relationName: "interrupciones_calle_id_fkey" }),
}));

export const usuariosRolesRelations = relations(usuariosRoles, ({ one, many }) => ({
  "fk_usuarios_roles_rol_junta": one(roles, { fields: [usuariosRoles.rolId, usuariosRoles.juntaId], references: [roles.rolId, roles.juntaId], relationName: "fk_usuarios_roles_rol_junta" }),
  "fk_usuarios_roles_usuario_junta": one(usuarios, { fields: [usuariosRoles.usuarioId, usuariosRoles.juntaId], references: [usuarios.usuarioId, usuarios.juntaId], relationName: "fk_usuarios_roles_usuario_junta" }),
}));

export const suspensionesRelations = relations(suspensiones, ({ one, many }) => ({
  "fk_suspensiones_cargo_reconexion": one(cargos, { fields: [suspensiones.cargoReconexionId, suspensiones.conexionId], references: [cargos.cargoId, cargos.conexionId], relationName: "fk_suspensiones_cargo_reconexion" }),
  "suspensiones_conexion_id_fkey": one(conexiones, { fields: [suspensiones.conexionId], references: [conexiones.conexionId], relationName: "suspensiones_conexion_id_fkey" }),
  "suspensiones_usuario_id_fkey": one(usuarios, { fields: [suspensiones.usuarioId], references: [usuarios.usuarioId], relationName: "suspensiones_usuario_id_fkey" }),
  "suspensiones_usuario_reconexion_id_fkey": one(usuarios, { fields: [suspensiones.usuarioReconexionId], references: [usuarios.usuarioId], relationName: "suspensiones_usuario_reconexion_id_fkey" }),
}));

export const saldosBancariosRelations = relations(saldosBancarios, ({ one, many }) => ({
  "saldos_bancarios_cuenta_id_fkey": one(cuentasBancarias, { fields: [saldosBancarios.cuentaId], references: [cuentasBancarias.cuentaId], relationName: "saldos_bancarios_cuenta_id_fkey" }),
  "saldos_bancarios_usuario_id_fkey": one(usuarios, { fields: [saldosBancarios.usuarioId], references: [usuarios.usuarioId], relationName: "saldos_bancarios_usuario_id_fkey" }),
}));

export const cargosRelations = relations(cargos, ({ one, many }) => ({
  "cargos_anulado_por_fkey": one(usuarios, { fields: [cargos.anuladoPor], references: [usuarios.usuarioId], relationName: "cargos_anulado_por_fkey" }),
  "cargos_junta_id_fkey": one(juntas, { fields: [cargos.juntaId], references: [juntas.juntaId], relationName: "cargos_junta_id_fkey" }),
  "cargos_tarifa_id_fkey": one(tarifas, { fields: [cargos.tarifaId], references: [tarifas.tarifaId], relationName: "cargos_tarifa_id_fkey" }),
  "cargos_usuario_id_fkey": one(usuarios, { fields: [cargos.usuarioId], references: [usuarios.usuarioId], relationName: "cargos_usuario_id_fkey" }),
  "fk_cargo_conexion": one(conexiones, { fields: [cargos.conexionId, cargos.juntaId], references: [conexiones.conexionId, conexiones.juntaId], relationName: "fk_cargo_conexion" }),
  "fk_infracciones_cargo_reverse": many(infracciones, { relationName: "fk_infracciones_cargo" }),
  "fk_detalle_cargo_reverse": many(pagoDetalle, { relationName: "fk_detalle_cargo" }),
  "fk_suspensiones_cargo_reconexion_reverse": many(suspensiones, { relationName: "fk_suspensiones_cargo_reconexion" }),
}));

export const usuariosRelations = relations(usuarios, ({ one, many }) => ({
  "usuarios_junta_id_fkey": one(juntas, { fields: [usuarios.juntaId], references: [juntas.juntaId], relationName: "usuarios_junta_id_fkey" }),
  "auth_recuperaciones_usuario_id_fkey_reverse": many(authRecuperaciones, { relationName: "auth_recuperaciones_usuario_id_fkey" }),
  "auth_sesiones_usuario_id_fkey_reverse": many(authSesiones, { relationName: "auth_sesiones_usuario_id_fkey" }),
  "bitacora_usuario_id_fkey_reverse": many(bitacora, { relationName: "bitacora_usuario_id_fkey" }),
  "cargos_anulado_por_fkey_reverse": many(cargos, { relationName: "cargos_anulado_por_fkey" }),
  "cargos_usuario_id_fkey_reverse": many(cargos, { relationName: "cargos_usuario_id_fkey" }),
  "fk_conciliaciones_generado_por_reverse": many(conciliaciones, { relationName: "fk_conciliaciones_generado_por" }),
  "fk_conciliaciones_idempotencia_usuario_reverse": many(conciliacionesIdempotencia, { relationName: "fk_conciliaciones_idempotencia_usuario" }),
  "distribucion_programada_fin_marcado_por_fkey_reverse": many(distribucionProgramada, { relationName: "distribucion_programada_fin_marcado_por_fkey" }),
  "distribucion_programada_inicio_marcado_por_fkey_reverse": many(distribucionProgramada, { relationName: "distribucion_programada_inicio_marcado_por_fkey" }),
  "ia_conversaciones_usuario_id_fkey_reverse": many(iaConversaciones, { relationName: "ia_conversaciones_usuario_id_fkey" }),
  "infracciones_usuario_id_fkey_reverse": many(infracciones, { relationName: "infracciones_usuario_id_fkey" }),
  "interrupciones_usuario_id_fkey_reverse": many(interrupciones, { relationName: "interrupciones_usuario_id_fkey" }),
  "invitaciones_creada_por_fkey_reverse": many(invitaciones, { relationName: "invitaciones_creada_por_fkey" }),
  "invitaciones_revocada_por_fkey_reverse": many(invitaciones, { relationName: "invitaciones_revocada_por_fkey" }),
  "invitaciones_usuario_id_fkey_reverse": many(invitaciones, { relationName: "invitaciones_usuario_id_fkey" }),
  "juntas_sellos_usuario_id_fkey_reverse": many(juntasSellos, { relationName: "juntas_sellos_usuario_id_fkey" }),
  "mantenimientos_usuario_id_fkey_reverse": many(mantenimientos, { relationName: "mantenimientos_usuario_id_fkey" }),
  "movimientos_anulado_por_fkey_reverse": many(movimientos, { relationName: "movimientos_anulado_por_fkey" }),
  "movimientos_usuario_id_fkey_reverse": many(movimientos, { relationName: "movimientos_usuario_id_fkey" }),
  "pagos_anulado_por_fkey_reverse": many(pagos, { relationName: "pagos_anulado_por_fkey" }),
  "pagos_usuario_id_fkey_reverse": many(pagos, { relationName: "pagos_usuario_id_fkey" }),
  "pagos_verificado_por_fkey_reverse": many(pagos, { relationName: "pagos_verificado_por_fkey" }),
  "reclamos_respondido_por_fkey_reverse": many(reclamos, { relationName: "reclamos_respondido_por_fkey" }),
  "reclamos_usuario_id_fkey_reverse": many(reclamos, { relationName: "reclamos_usuario_id_fkey" }),
  "saldos_bancarios_usuario_id_fkey_reverse": many(saldosBancarios, { relationName: "saldos_bancarios_usuario_id_fkey" }),
  "solicitudes_registro_junta_resuelto_por_fkey_reverse": many(solicitudesRegistroJunta, { relationName: "solicitudes_registro_junta_resuelto_por_fkey" }),
  "suspensiones_usuario_id_fkey_reverse": many(suspensiones, { relationName: "suspensiones_usuario_id_fkey" }),
  "suspensiones_usuario_reconexion_id_fkey_reverse": many(suspensiones, { relationName: "suspensiones_usuario_reconexion_id_fkey" }),
  "tarifas_cancelada_por_fkey_reverse": many(tarifas, { relationName: "tarifas_cancelada_por_fkey" }),
  "usuarios_fotos_usuario_id_fkey_reverse": many(usuariosFotos, { relationName: "usuarios_fotos_usuario_id_fkey" }),
  "fk_usuarios_roles_usuario_junta_reverse": many(usuariosRoles, { relationName: "fk_usuarios_roles_usuario_junta" }),
}));

export const pagoDetalleRelations = relations(pagoDetalle, ({ one, many }) => ({
  "fk_detalle_cargo": one(cargos, { fields: [pagoDetalle.cargoId, pagoDetalle.conexionId], references: [cargos.cargoId, cargos.conexionId], relationName: "fk_detalle_cargo" }),
  "fk_detalle_pago": one(pagos, { fields: [pagoDetalle.pagoId, pagoDetalle.conexionId], references: [pagos.pagoId, pagos.conexionId], relationName: "fk_detalle_pago" }),
}));

export const categoriasFinancierasRelations = relations(categoriasFinancieras, ({ one, many }) => ({
  "fk_conciliaciones_detalle_categoria_reverse": many(conciliacionesDetalle, { relationName: "fk_conciliaciones_detalle_categoria" }),
  "mapeo_cargo_categoria_categoria_id_fkey_reverse": many(mapeoCargoCategoria, { relationName: "mapeo_cargo_categoria_categoria_id_fkey" }),
  "movimientos_categoria_id_fkey_reverse": many(movimientos, { relationName: "movimientos_categoria_id_fkey" }),
}));

export const mantenimientosRelations = relations(mantenimientos, ({ one, many }) => ({
  "fk_mantenimiento_sector": one(sectores, { fields: [mantenimientos.sectorId, mantenimientos.juntaId], references: [sectores.sectorId, sectores.juntaId], relationName: "fk_mantenimiento_sector" }),
  "mantenimientos_junta_id_fkey": one(juntas, { fields: [mantenimientos.juntaId], references: [juntas.juntaId], relationName: "mantenimientos_junta_id_fkey" }),
  "mantenimientos_movimiento_id_fkey": one(movimientos, { fields: [mantenimientos.movimientoId], references: [movimientos.movimientoId], relationName: "mantenimientos_movimiento_id_fkey" }),
  "mantenimientos_usuario_id_fkey": one(usuarios, { fields: [mantenimientos.usuarioId], references: [usuarios.usuarioId], relationName: "mantenimientos_usuario_id_fkey" }),
}));

export const authRecuperacionesRelations = relations(authRecuperaciones, ({ one, many }) => ({
  "auth_recuperaciones_usuario_id_fkey": one(usuarios, { fields: [authRecuperaciones.usuarioId], references: [usuarios.usuarioId], relationName: "auth_recuperaciones_usuario_id_fkey" }),
}));

export const authSesionesRelations = relations(authSesiones, ({ one, many }) => ({
  "auth_sesiones_usuario_id_fkey": one(usuarios, { fields: [authSesiones.usuarioId], references: [usuarios.usuarioId], relationName: "auth_sesiones_usuario_id_fkey" }),
  "auth_refresh_tokens_sesion_id_fkey_reverse": many(authRefreshTokens, { relationName: "auth_refresh_tokens_sesion_id_fkey" }),
}));

export const iaConversacionesRelations = relations(iaConversaciones, ({ one, many }) => ({
  "ia_conversaciones_junta_id_fkey": one(juntas, { fields: [iaConversaciones.juntaId], references: [juntas.juntaId], relationName: "ia_conversaciones_junta_id_fkey" }),
  "ia_conversaciones_usuario_id_fkey": one(usuarios, { fields: [iaConversaciones.usuarioId], references: [usuarios.usuarioId], relationName: "ia_conversaciones_usuario_id_fkey" }),
  "ia_mensajes_conversacion_id_fkey_reverse": many(iaMensajes, { relationName: "ia_mensajes_conversacion_id_fkey" }),
}));

export const iaMensajesRelations = relations(iaMensajes, ({ one, many }) => ({
  "ia_mensajes_conversacion_id_fkey": one(iaConversaciones, { fields: [iaMensajes.conversacionId], references: [iaConversaciones.conversacionId], relationName: "ia_mensajes_conversacion_id_fkey" }),
}));

export const bitacoraRelations = relations(bitacora, ({ one, many }) => ({
  "bitacora_junta_id_fkey": one(juntas, { fields: [bitacora.juntaId], references: [juntas.juntaId], relationName: "bitacora_junta_id_fkey" }),
  "bitacora_usuario_id_fkey": one(usuarios, { fields: [bitacora.usuarioId], references: [usuarios.usuarioId], relationName: "bitacora_usuario_id_fkey" }),
}));

export const mapeoCargoCategoriaRelations = relations(mapeoCargoCategoria, ({ one, many }) => ({
  "mapeo_cargo_categoria_categoria_id_fkey": one(categoriasFinancieras, { fields: [mapeoCargoCategoria.categoriaId], references: [categoriasFinancieras.categoriaId], relationName: "mapeo_cargo_categoria_categoria_id_fkey" }),
}));

export const distribucionProgramadaRelations = relations(distribucionProgramada, ({ one, many }) => ({
  "distribucion_programada_fin_marcado_por_fkey": one(usuarios, { fields: [distribucionProgramada.finMarcadoPor], references: [usuarios.usuarioId], relationName: "distribucion_programada_fin_marcado_por_fkey" }),
  "distribucion_programada_inicio_marcado_por_fkey": one(usuarios, { fields: [distribucionProgramada.inicioMarcadoPor], references: [usuarios.usuarioId], relationName: "distribucion_programada_inicio_marcado_por_fkey" }),
  "distribucion_programada_junta_id_fkey": one(juntas, { fields: [distribucionProgramada.juntaId], references: [juntas.juntaId], relationName: "distribucion_programada_junta_id_fkey" }),
  "fk_distribucion_sector": one(sectores, { fields: [distribucionProgramada.sectorId, distribucionProgramada.juntaId], references: [sectores.sectorId, sectores.juntaId], relationName: "fk_distribucion_sector" }),
}));

export const pagosRelations = relations(pagos, ({ one, many }) => ({
  "fk_pagos_conexion_junta": one(conexiones, { fields: [pagos.conexionId, pagos.juntaId], references: [conexiones.conexionId, conexiones.juntaId], relationName: "fk_pagos_conexion_junta" }),
  "fk_pagos_cuenta_junta": one(cuentasBancarias, { fields: [pagos.cuentaId, pagos.juntaId], references: [cuentasBancarias.cuentaId, cuentasBancarias.juntaId], relationName: "fk_pagos_cuenta_junta" }),
  "pagos_anulado_por_fkey": one(usuarios, { fields: [pagos.anuladoPor], references: [usuarios.usuarioId], relationName: "pagos_anulado_por_fkey" }),
  "pagos_conexion_id_fkey": one(conexiones, { fields: [pagos.conexionId], references: [conexiones.conexionId], relationName: "pagos_conexion_id_fkey" }),
  "pagos_usuario_id_fkey": one(usuarios, { fields: [pagos.usuarioId], references: [usuarios.usuarioId], relationName: "pagos_usuario_id_fkey" }),
  "pagos_verificado_por_fkey": one(usuarios, { fields: [pagos.verificadoPor], references: [usuarios.usuarioId], relationName: "pagos_verificado_por_fkey" }),
  "movimientos_pago_id_fkey_reverse": many(movimientos, { relationName: "movimientos_pago_id_fkey" }),
  "fk_detalle_pago_reverse": many(pagoDetalle, { relationName: "fk_detalle_pago" }),
}));

export const movimientosRelations = relations(movimientos, ({ one, many }) => ({
  "movimientos_anulado_por_fkey": one(usuarios, { fields: [movimientos.anuladoPor], references: [usuarios.usuarioId], relationName: "movimientos_anulado_por_fkey" }),
  "movimientos_categoria_id_fkey": one(categoriasFinancieras, { fields: [movimientos.categoriaId], references: [categoriasFinancieras.categoriaId], relationName: "movimientos_categoria_id_fkey" }),
  "movimientos_cuenta_id_fkey": one(cuentasBancarias, { fields: [movimientos.cuentaId], references: [cuentasBancarias.cuentaId], relationName: "movimientos_cuenta_id_fkey" }),
  "movimientos_pago_id_fkey": one(pagos, { fields: [movimientos.pagoId], references: [pagos.pagoId], relationName: "movimientos_pago_id_fkey" }),
  "movimientos_usuario_id_fkey": one(usuarios, { fields: [movimientos.usuarioId], references: [usuarios.usuarioId], relationName: "movimientos_usuario_id_fkey" }),
  "fk_conciliaciones_detalle_movimiento_reverse": many(conciliacionesDetalle, { relationName: "fk_conciliaciones_detalle_movimiento" }),
  "mantenimientos_movimiento_id_fkey_reverse": many(mantenimientos, { relationName: "mantenimientos_movimiento_id_fkey" }),
}));

export const juntasRelations = relations(juntas, ({ one, many }) => ({
  "abonados_junta_id_fkey_reverse": many(abonados, { relationName: "abonados_junta_id_fkey" }),
  "bitacora_junta_id_fkey_reverse": many(bitacora, { relationName: "bitacora_junta_id_fkey" }),
  "cargos_junta_id_fkey_reverse": many(cargos, { relationName: "cargos_junta_id_fkey" }),
  "conciliaciones_junta_id_fkey_reverse": many(conciliaciones, { relationName: "conciliaciones_junta_id_fkey" }),
  "conexiones_junta_id_fkey_reverse": many(conexiones, { relationName: "conexiones_junta_id_fkey" }),
  "contadores_recibo_junta_id_fkey_reverse": many(contadoresRecibo, { relationName: "contadores_recibo_junta_id_fkey" }),
  "cuentas_bancarias_junta_id_fkey_reverse": many(cuentasBancarias, { relationName: "cuentas_bancarias_junta_id_fkey" }),
  "distribucion_programada_junta_id_fkey_reverse": many(distribucionProgramada, { relationName: "distribucion_programada_junta_id_fkey" }),
  "ia_conversaciones_junta_id_fkey_reverse": many(iaConversaciones, { relationName: "ia_conversaciones_junta_id_fkey" }),
  "importacion_abonados_junta_id_fkey_reverse": many(importacionAbonados, { relationName: "importacion_abonados_junta_id_fkey" }),
  "infracciones_junta_id_fkey_reverse": many(infracciones, { relationName: "infracciones_junta_id_fkey" }),
  "invitaciones_junta_id_fkey_reverse": many(invitaciones, { relationName: "invitaciones_junta_id_fkey" }),
  "juntas_sellos_junta_id_fkey_reverse": many(juntasSellos, { relationName: "juntas_sellos_junta_id_fkey" }),
  "mantenimientos_junta_id_fkey_reverse": many(mantenimientos, { relationName: "mantenimientos_junta_id_fkey" }),
  "fk_reclamos_junta_reverse": many(reclamos, { relationName: "fk_reclamos_junta" }),
  "roles_junta_id_fkey_reverse": many(roles, { relationName: "roles_junta_id_fkey" }),
  "sectores_junta_id_fkey_reverse": many(sectores, { relationName: "sectores_junta_id_fkey" }),
  "solicitudes_registro_junta_junta_id_fkey_reverse": many(solicitudesRegistroJunta, { relationName: "solicitudes_registro_junta_junta_id_fkey" }),
  "tipos_infraccion_junta_id_fkey_reverse": many(tiposInfraccion, { relationName: "tipos_infraccion_junta_id_fkey" }),
  "tipos_tarifa_junta_id_fkey_reverse": many(tiposTarifa, { relationName: "tipos_tarifa_junta_id_fkey" }),
  "usuarios_junta_id_fkey_reverse": many(usuarios, { relationName: "usuarios_junta_id_fkey" }),
}));

export const solicitudesRegistroJuntaRelations = relations(solicitudesRegistroJunta, ({ one, many }) => ({
  "solicitudes_registro_junta_junta_id_fkey": one(juntas, { fields: [solicitudesRegistroJunta.juntaId], references: [juntas.juntaId], relationName: "solicitudes_registro_junta_junta_id_fkey" }),
  "solicitudes_registro_junta_resuelto_por_fkey": one(usuarios, { fields: [solicitudesRegistroJunta.resueltoPor], references: [usuarios.usuarioId], relationName: "solicitudes_registro_junta_resuelto_por_fkey" }),
}));

export const permisosRelations = relations(permisos, ({ one, many }) => ({
  "roles_permisos_permiso_id_fkey_reverse": many(rolesPermisos, { relationName: "roles_permisos_permiso_id_fkey" }),
}));

export const tiposInfraccionRelations = relations(tiposInfraccion, ({ one, many }) => ({
  "tipos_infraccion_junta_id_fkey": one(juntas, { fields: [tiposInfraccion.juntaId], references: [juntas.juntaId], relationName: "tipos_infraccion_junta_id_fkey" }),
  "fk_infracciones_tipo_reverse": many(infracciones, { relationName: "fk_infracciones_tipo" }),
}));

export const infraccionesRelations = relations(infracciones, ({ one, many }) => ({
  "fk_infracciones_cargo": one(cargos, { fields: [infracciones.cargoId, infracciones.conexionId], references: [cargos.cargoId, cargos.conexionId], relationName: "fk_infracciones_cargo" }),
  "fk_infracciones_conexion": one(conexiones, { fields: [infracciones.conexionId, infracciones.juntaId], references: [conexiones.conexionId, conexiones.juntaId], relationName: "fk_infracciones_conexion" }),
  "fk_infracciones_tipo": one(tiposInfraccion, { fields: [infracciones.tipoInfraccionId, infracciones.juntaId], references: [tiposInfraccion.tipoInfraccionId, tiposInfraccion.juntaId], relationName: "fk_infracciones_tipo" }),
  "infracciones_junta_id_fkey": one(juntas, { fields: [infracciones.juntaId], references: [juntas.juntaId], relationName: "infracciones_junta_id_fkey" }),
  "infracciones_usuario_id_fkey": one(usuarios, { fields: [infracciones.usuarioId], references: [usuarios.usuarioId], relationName: "infracciones_usuario_id_fkey" }),
}));

export const usuariosFotosRelations = relations(usuariosFotos, ({ one, many }) => ({
  "usuarios_fotos_usuario_id_fkey": one(usuarios, { fields: [usuariosFotos.usuarioId], references: [usuarios.usuarioId], relationName: "usuarios_fotos_usuario_id_fkey" }),
}));

export const tarifasRelations = relations(tarifas, ({ one, many }) => ({
  "tarifas_cancelada_por_fkey": one(usuarios, { fields: [tarifas.canceladaPor], references: [usuarios.usuarioId], relationName: "tarifas_cancelada_por_fkey" }),
  "tarifas_tipo_tarifa_id_fkey": one(tiposTarifa, { fields: [tarifas.tipoTarifaId], references: [tiposTarifa.tipoTarifaId], relationName: "tarifas_tipo_tarifa_id_fkey" }),
  "cargos_tarifa_id_fkey_reverse": many(cargos, { relationName: "cargos_tarifa_id_fkey" }),
}));

export const invitacionesRelations = relations(invitaciones, ({ one, many }) => ({
  "invitaciones_creada_por_fkey": one(usuarios, { fields: [invitaciones.creadaPor], references: [usuarios.usuarioId], relationName: "invitaciones_creada_por_fkey" }),
  "invitaciones_junta_id_fkey": one(juntas, { fields: [invitaciones.juntaId], references: [juntas.juntaId], relationName: "invitaciones_junta_id_fkey" }),
  "invitaciones_revocada_por_fkey": one(usuarios, { fields: [invitaciones.revocadaPor], references: [usuarios.usuarioId], relationName: "invitaciones_revocada_por_fkey" }),
  "invitaciones_usuario_id_fkey": one(usuarios, { fields: [invitaciones.usuarioId], references: [usuarios.usuarioId], relationName: "invitaciones_usuario_id_fkey" }),
  "fk_invitaciones_roles_invitacion_reverse": many(invitacionesRoles, { relationName: "fk_invitaciones_roles_invitacion" }),
}));

export const juntasSellosRelations = relations(juntasSellos, ({ one, many }) => ({
  "juntas_sellos_junta_id_fkey": one(juntas, { fields: [juntasSellos.juntaId], references: [juntas.juntaId], relationName: "juntas_sellos_junta_id_fkey" }),
  "juntas_sellos_usuario_id_fkey": one(usuarios, { fields: [juntasSellos.usuarioId], references: [usuarios.usuarioId], relationName: "juntas_sellos_usuario_id_fkey" }),
}));

export const rolesPermisosRelations = relations(rolesPermisos, ({ one, many }) => ({
  "roles_permisos_permiso_id_fkey": one(permisos, { fields: [rolesPermisos.permisoId], references: [permisos.permisoId], relationName: "roles_permisos_permiso_id_fkey" }),
  "roles_permisos_rol_id_fkey": one(roles, { fields: [rolesPermisos.rolId], references: [roles.rolId], relationName: "roles_permisos_rol_id_fkey" }),
}));

export const contadoresReciboRelations = relations(contadoresRecibo, ({ one, many }) => ({
  "contadores_recibo_junta_id_fkey": one(juntas, { fields: [contadoresRecibo.juntaId], references: [juntas.juntaId], relationName: "contadores_recibo_junta_id_fkey" }),
}));

export const invitacionesRolesRelations = relations(invitacionesRoles, ({ one, many }) => ({
  "fk_invitaciones_roles_invitacion": one(invitaciones, { fields: [invitacionesRoles.invitacionId, invitacionesRoles.juntaId], references: [invitaciones.invitacionId, invitaciones.juntaId], relationName: "fk_invitaciones_roles_invitacion" }),
  "fk_invitaciones_roles_rol": one(roles, { fields: [invitacionesRoles.rolId, invitacionesRoles.juntaId], references: [roles.rolId, roles.juntaId], relationName: "fk_invitaciones_roles_rol" }),
}));

export const conciliacionesIdempotenciaRelations = relations(conciliacionesIdempotencia, ({ one, many }) => ({
  "fk_conciliaciones_idempotencia_conciliacion": one(conciliaciones, { fields: [conciliacionesIdempotencia.conciliacionId, conciliacionesIdempotencia.juntaId], references: [conciliaciones.conciliacionId, conciliaciones.juntaId], relationName: "fk_conciliaciones_idempotencia_conciliacion" }),
  "fk_conciliaciones_idempotencia_usuario": one(usuarios, { fields: [conciliacionesIdempotencia.usuarioId, conciliacionesIdempotencia.juntaId], references: [usuarios.usuarioId, usuarios.juntaId], relationName: "fk_conciliaciones_idempotencia_usuario" }),
}));

export const conciliacionesSaldosRealesRelations = relations(conciliacionesSaldosReales, ({ one, many }) => ({
  "fk_conciliaciones_saldos_reales_cabecera": one(conciliaciones, { fields: [conciliacionesSaldosReales.conciliacionId, conciliacionesSaldosReales.juntaId], references: [conciliaciones.conciliacionId, conciliaciones.juntaId], relationName: "fk_conciliaciones_saldos_reales_cabecera" }),
  "fk_conciliaciones_saldos_reales_cuenta": one(cuentasBancarias, { fields: [conciliacionesSaldosReales.cuentaId, conciliacionesSaldosReales.juntaId], references: [cuentasBancarias.cuentaId, cuentasBancarias.juntaId], relationName: "fk_conciliaciones_saldos_reales_cuenta" }),
}));
