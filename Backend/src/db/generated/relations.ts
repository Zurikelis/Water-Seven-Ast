// Generado desde pg_constraint conservando el orden de cada FK compuesta.
import { relations } from 'drizzle-orm/relations';
import { juntas, juntaConfiguracion, roles, permisos, usuarios, bitacora, sectores, calles, tiposTarifa, tarifas, abonados, conexiones, conexionEstadoHistorial, talonarios, asambleas, asistencias, justificaciones, cargos, pagos, pagoDetalle, suspensiones, reconexiones, pegueRequisitos, cuentasBancarias, categoriasFinancieras, movimientos, pegues, saldosBancarios, informesTrimestrales, calendarioDistribucion, interrupciones, fotosIncidencia, reclamos, respaldoSaldosBancariosPreconciliacion, mantenimientos, rolPermiso, usuarioJuntaRol } from './schema.js';

export const juntasRelations = relations(juntas, ({ one, many }) => ({
  "abonados_junta_id_fkey_reverse": many(abonados, { relationName: "abonados_junta_id_fkey" }),
  "asambleas_junta_id_fkey_reverse": many(asambleas, { relationName: "asambleas_junta_id_fkey" }),
  "asistencias_junta_id_fkey_reverse": many(asistencias, { relationName: "asistencias_junta_id_fkey" }),
  "bitacora_junta_id_fkey_reverse": many(bitacora, { relationName: "bitacora_junta_id_fkey" }),
  "calendario_distribucion_junta_id_fkey_reverse": many(calendarioDistribucion, { relationName: "calendario_distribucion_junta_id_fkey" }),
  "calles_junta_id_fkey_reverse": many(calles, { relationName: "calles_junta_id_fkey" }),
  "cargos_junta_id_fkey_reverse": many(cargos, { relationName: "cargos_junta_id_fkey" }),
  "categorias_financieras_junta_id_fkey_reverse": many(categoriasFinancieras, { relationName: "categorias_financieras_junta_id_fkey" }),
  "conexion_estado_historial_junta_id_fkey_reverse": many(conexionEstadoHistorial, { relationName: "conexion_estado_historial_junta_id_fkey" }),
  "conexiones_junta_id_fkey_reverse": many(conexiones, { relationName: "conexiones_junta_id_fkey" }),
  "cuentas_bancarias_junta_id_fkey_reverse": many(cuentasBancarias, { relationName: "cuentas_bancarias_junta_id_fkey" }),
  "fotos_incidencia_junta_id_fkey_reverse": many(fotosIncidencia, { relationName: "fotos_incidencia_junta_id_fkey" }),
  "informes_trimestrales_junta_id_fkey_reverse": many(informesTrimestrales, { relationName: "informes_trimestrales_junta_id_fkey" }),
  "interrupciones_junta_id_fkey_reverse": many(interrupciones, { relationName: "interrupciones_junta_id_fkey" }),
  "junta_configuracion_junta_id_fkey_reverse": many(juntaConfiguracion, { relationName: "junta_configuracion_junta_id_fkey" }),
  "justificaciones_junta_id_fkey_reverse": many(justificaciones, { relationName: "justificaciones_junta_id_fkey" }),
  "mantenimientos_junta_id_fkey_reverse": many(mantenimientos, { relationName: "mantenimientos_junta_id_fkey" }),
  "movimientos_junta_id_fkey_reverse": many(movimientos, { relationName: "movimientos_junta_id_fkey" }),
  "pago_detalle_junta_id_fkey_reverse": many(pagoDetalle, { relationName: "pago_detalle_junta_id_fkey" }),
  "pagos_junta_id_fkey_reverse": many(pagos, { relationName: "pagos_junta_id_fkey" }),
  "pegue_requisitos_junta_id_fkey_reverse": many(pegueRequisitos, { relationName: "pegue_requisitos_junta_id_fkey" }),
  "pegues_junta_id_fkey_reverse": many(pegues, { relationName: "pegues_junta_id_fkey" }),
  "reclamos_junta_id_fkey_reverse": many(reclamos, { relationName: "reclamos_junta_id_fkey" }),
  "reconexiones_junta_id_fkey_reverse": many(reconexiones, { relationName: "reconexiones_junta_id_fkey" }),
  "saldos_bancarios_junta_id_fkey_reverse": many(saldosBancarios, { relationName: "saldos_bancarios_junta_id_fkey" }),
  "sectores_junta_id_fkey_reverse": many(sectores, { relationName: "sectores_junta_id_fkey" }),
  "suspensiones_junta_id_fkey_reverse": many(suspensiones, { relationName: "suspensiones_junta_id_fkey" }),
  "talonarios_junta_id_fkey_reverse": many(talonarios, { relationName: "talonarios_junta_id_fkey" }),
  "tarifas_junta_id_fkey_reverse": many(tarifas, { relationName: "tarifas_junta_id_fkey" }),
  "tipos_tarifa_junta_id_fkey_reverse": many(tiposTarifa, { relationName: "tipos_tarifa_junta_id_fkey" }),
  "usuario_junta_rol_junta_id_fkey_reverse": many(usuarioJuntaRol, { relationName: "usuario_junta_rol_junta_id_fkey" }),
}));

export const juntaConfiguracionRelations = relations(juntaConfiguracion, ({ one, many }) => ({
  "junta_configuracion_junta_id_fkey": one(juntas, { fields: [juntaConfiguracion.juntaId], references: [juntas.juntaId], relationName: "junta_configuracion_junta_id_fkey" }),
}));

export const rolesRelations = relations(roles, ({ one, many }) => ({
  "rol_permiso_rol_id_fkey_reverse": many(rolPermiso, { relationName: "rol_permiso_rol_id_fkey" }),
  "usuario_junta_rol_rol_id_fkey_reverse": many(usuarioJuntaRol, { relationName: "usuario_junta_rol_rol_id_fkey" }),
}));

export const permisosRelations = relations(permisos, ({ one, many }) => ({
  "rol_permiso_permiso_id_fkey_reverse": many(rolPermiso, { relationName: "rol_permiso_permiso_id_fkey" }),
}));

export const usuariosRelations = relations(usuarios, ({ one, many }) => ({
  "asambleas_usuario_id_fkey_reverse": many(asambleas, { relationName: "asambleas_usuario_id_fkey" }),
  "asistencias_usuario_id_fkey_reverse": many(asistencias, { relationName: "asistencias_usuario_id_fkey" }),
  "bitacora_usuario_id_fkey_reverse": many(bitacora, { relationName: "bitacora_usuario_id_fkey" }),
  "cargos_usuario_id_fkey_reverse": many(cargos, { relationName: "cargos_usuario_id_fkey" }),
  "conexion_estado_historial_usuario_id_fkey_reverse": many(conexionEstadoHistorial, { relationName: "conexion_estado_historial_usuario_id_fkey" }),
  "informes_trimestrales_generado_por_fkey_reverse": many(informesTrimestrales, { relationName: "informes_trimestrales_generado_por_fkey" }),
  "interrupciones_usuario_id_fkey_reverse": many(interrupciones, { relationName: "interrupciones_usuario_id_fkey" }),
  "justificaciones_usuario_id_fkey_reverse": many(justificaciones, { relationName: "justificaciones_usuario_id_fkey" }),
  "mantenimientos_usuario_id_fkey_reverse": many(mantenimientos, { relationName: "mantenimientos_usuario_id_fkey" }),
  "movimientos_usuario_id_fkey_reverse": many(movimientos, { relationName: "movimientos_usuario_id_fkey" }),
  "pagos_usuario_id_fkey_reverse": many(pagos, { relationName: "pagos_usuario_id_fkey" }),
  "pegues_usuario_id_fkey_reverse": many(pegues, { relationName: "pegues_usuario_id_fkey" }),
  "reclamos_usuario_id_fkey_reverse": many(reclamos, { relationName: "reclamos_usuario_id_fkey" }),
  "reconexiones_usuario_id_fkey_reverse": many(reconexiones, { relationName: "reconexiones_usuario_id_fkey" }),
  "saldos_bancarios_usuario_id_fkey_reverse": many(saldosBancarios, { relationName: "saldos_bancarios_usuario_id_fkey" }),
  "suspensiones_usuario_id_fkey_reverse": many(suspensiones, { relationName: "suspensiones_usuario_id_fkey" }),
  "usuario_junta_rol_usuario_id_fkey_reverse": many(usuarioJuntaRol, { relationName: "usuario_junta_rol_usuario_id_fkey" }),
}));

export const bitacoraRelations = relations(bitacora, ({ one, many }) => ({
  "bitacora_junta_id_fkey": one(juntas, { fields: [bitacora.juntaId], references: [juntas.juntaId], relationName: "bitacora_junta_id_fkey" }),
  "bitacora_usuario_id_fkey": one(usuarios, { fields: [bitacora.usuarioId], references: [usuarios.usuarioId], relationName: "bitacora_usuario_id_fkey" }),
}));

export const sectoresRelations = relations(sectores, ({ one, many }) => ({
  "sectores_junta_id_fkey": one(juntas, { fields: [sectores.juntaId], references: [juntas.juntaId], relationName: "sectores_junta_id_fkey" }),
  "fk_calendario_sector_reverse": many(calendarioDistribucion, { relationName: "fk_calendario_sector" }),
  "fk_calles_sector_reverse": many(calles, { relationName: "fk_calles_sector" }),
  "fk_interrupciones_sector_reverse": many(interrupciones, { relationName: "fk_interrupciones_sector" }),
}));

export const callesRelations = relations(calles, ({ one, many }) => ({
  "calles_junta_id_fkey": one(juntas, { fields: [calles.juntaId], references: [juntas.juntaId], relationName: "calles_junta_id_fkey" }),
  "fk_calles_sector": one(sectores, { fields: [calles.sectorId, calles.juntaId], references: [sectores.sectorId, sectores.juntaId], relationName: "fk_calles_sector" }),
  "fk_conexiones_calle_reverse": many(conexiones, { relationName: "fk_conexiones_calle" }),
  "fk_pegues_calle_reverse": many(pegues, { relationName: "fk_pegues_calle" }),
}));

export const tiposTarifaRelations = relations(tiposTarifa, ({ one, many }) => ({
  "tipos_tarifa_junta_id_fkey": one(juntas, { fields: [tiposTarifa.juntaId], references: [juntas.juntaId], relationName: "tipos_tarifa_junta_id_fkey" }),
  "fk_conexiones_tarifa_reverse": many(conexiones, { relationName: "fk_conexiones_tarifa" }),
  "fk_pegues_tarifa_reverse": many(pegues, { relationName: "fk_pegues_tarifa" }),
  "fk_tarifas_tipo_reverse": many(tarifas, { relationName: "fk_tarifas_tipo" }),
}));

export const tarifasRelations = relations(tarifas, ({ one, many }) => ({
  "fk_tarifas_tipo": one(tiposTarifa, { fields: [tarifas.tipoTarifaId, tarifas.juntaId], references: [tiposTarifa.tipoTarifaId, tiposTarifa.juntaId], relationName: "fk_tarifas_tipo" }),
  "tarifas_junta_id_fkey": one(juntas, { fields: [tarifas.juntaId], references: [juntas.juntaId], relationName: "tarifas_junta_id_fkey" }),
}));

export const abonadosRelations = relations(abonados, ({ one, many }) => ({
  "abonados_junta_id_fkey": one(juntas, { fields: [abonados.juntaId], references: [juntas.juntaId], relationName: "abonados_junta_id_fkey" }),
  "fk_conexiones_abonado_reverse": many(conexiones, { relationName: "fk_conexiones_abonado" }),
  "fk_pegues_abonado_reverse": many(pegues, { relationName: "fk_pegues_abonado" }),
}));

export const conexionesRelations = relations(conexiones, ({ one, many }) => ({
  "conexiones_junta_id_fkey": one(juntas, { fields: [conexiones.juntaId], references: [juntas.juntaId], relationName: "conexiones_junta_id_fkey" }),
  "fk_conexiones_abonado": one(abonados, { fields: [conexiones.abonadoId, conexiones.juntaId], references: [abonados.abonadoId, abonados.juntaId], relationName: "fk_conexiones_abonado" }),
  "fk_conexiones_calle": one(calles, { fields: [conexiones.calleId, conexiones.juntaId], references: [calles.calleId, calles.juntaId], relationName: "fk_conexiones_calle" }),
  "fk_conexiones_tarifa": one(tiposTarifa, { fields: [conexiones.tipoTarifaId, conexiones.juntaId], references: [tiposTarifa.tipoTarifaId, tiposTarifa.juntaId], relationName: "fk_conexiones_tarifa" }),
  "fk_asistencias_conexion_reverse": many(asistencias, { relationName: "fk_asistencias_conexion" }),
  "fk_cargos_conexion_reverse": many(cargos, { relationName: "fk_cargos_conexion" }),
  "fk_historial_conexion_reverse": many(conexionEstadoHistorial, { relationName: "fk_historial_conexion" }),
  "fk_justificaciones_conexion_reverse": many(justificaciones, { relationName: "fk_justificaciones_conexion" }),
  "fk_pagos_conexion_reverse": many(pagos, { relationName: "fk_pagos_conexion" }),
  "fk_pegues_conexion_reverse": many(pegues, { relationName: "fk_pegues_conexion" }),
  "fk_reclamos_conexion_reverse": many(reclamos, { relationName: "fk_reclamos_conexion" }),
  "fk_suspensiones_conexion_reverse": many(suspensiones, { relationName: "fk_suspensiones_conexion" }),
  "fk_talonarios_conexion_reverse": many(talonarios, { relationName: "fk_talonarios_conexion" }),
}));

export const conexionEstadoHistorialRelations = relations(conexionEstadoHistorial, ({ one, many }) => ({
  "conexion_estado_historial_junta_id_fkey": one(juntas, { fields: [conexionEstadoHistorial.juntaId], references: [juntas.juntaId], relationName: "conexion_estado_historial_junta_id_fkey" }),
  "conexion_estado_historial_usuario_id_fkey": one(usuarios, { fields: [conexionEstadoHistorial.usuarioId], references: [usuarios.usuarioId], relationName: "conexion_estado_historial_usuario_id_fkey" }),
  "fk_historial_conexion": one(conexiones, { fields: [conexionEstadoHistorial.conexionId, conexionEstadoHistorial.juntaId], references: [conexiones.conexionId, conexiones.juntaId], relationName: "fk_historial_conexion" }),
}));

export const talonariosRelations = relations(talonarios, ({ one, many }) => ({
  "fk_talonarios_conexion": one(conexiones, { fields: [talonarios.conexionId, talonarios.juntaId], references: [conexiones.conexionId, conexiones.juntaId], relationName: "fk_talonarios_conexion" }),
  "talonarios_junta_id_fkey": one(juntas, { fields: [talonarios.juntaId], references: [juntas.juntaId], relationName: "talonarios_junta_id_fkey" }),
  "fk_pagos_talonario_reverse": many(pagos, { relationName: "fk_pagos_talonario" }),
}));

export const asambleasRelations = relations(asambleas, ({ one, many }) => ({
  "asambleas_junta_id_fkey": one(juntas, { fields: [asambleas.juntaId], references: [juntas.juntaId], relationName: "asambleas_junta_id_fkey" }),
  "asambleas_usuario_id_fkey": one(usuarios, { fields: [asambleas.usuarioId], references: [usuarios.usuarioId], relationName: "asambleas_usuario_id_fkey" }),
  "fk_asistencias_asamblea_reverse": many(asistencias, { relationName: "fk_asistencias_asamblea" }),
  "fk_cargos_asamblea_reverse": many(cargos, { relationName: "fk_cargos_asamblea" }),
  "fk_justificaciones_asamblea_reverse": many(justificaciones, { relationName: "fk_justificaciones_asamblea" }),
}));

export const asistenciasRelations = relations(asistencias, ({ one, many }) => ({
  "asistencias_junta_id_fkey": one(juntas, { fields: [asistencias.juntaId], references: [juntas.juntaId], relationName: "asistencias_junta_id_fkey" }),
  "asistencias_usuario_id_fkey": one(usuarios, { fields: [asistencias.usuarioId], references: [usuarios.usuarioId], relationName: "asistencias_usuario_id_fkey" }),
  "fk_asistencias_asamblea": one(asambleas, { fields: [asistencias.asambleaId, asistencias.juntaId], references: [asambleas.asambleaId, asambleas.juntaId], relationName: "fk_asistencias_asamblea" }),
  "fk_asistencias_conexion": one(conexiones, { fields: [asistencias.conexionId, asistencias.juntaId], references: [conexiones.conexionId, conexiones.juntaId], relationName: "fk_asistencias_conexion" }),
}));

export const justificacionesRelations = relations(justificaciones, ({ one, many }) => ({
  "fk_justificaciones_asamblea": one(asambleas, { fields: [justificaciones.asambleaId, justificaciones.juntaId], references: [asambleas.asambleaId, asambleas.juntaId], relationName: "fk_justificaciones_asamblea" }),
  "fk_justificaciones_conexion": one(conexiones, { fields: [justificaciones.conexionId, justificaciones.juntaId], references: [conexiones.conexionId, conexiones.juntaId], relationName: "fk_justificaciones_conexion" }),
  "justificaciones_junta_id_fkey": one(juntas, { fields: [justificaciones.juntaId], references: [juntas.juntaId], relationName: "justificaciones_junta_id_fkey" }),
  "justificaciones_usuario_id_fkey": one(usuarios, { fields: [justificaciones.usuarioId], references: [usuarios.usuarioId], relationName: "justificaciones_usuario_id_fkey" }),
}));

export const cargosRelations = relations(cargos, ({ one, many }) => ({
  "cargos_junta_id_fkey": one(juntas, { fields: [cargos.juntaId], references: [juntas.juntaId], relationName: "cargos_junta_id_fkey" }),
  "cargos_usuario_id_fkey": one(usuarios, { fields: [cargos.usuarioId], references: [usuarios.usuarioId], relationName: "cargos_usuario_id_fkey" }),
  "fk_cargos_asamblea": one(asambleas, { fields: [cargos.asambleaId, cargos.juntaId], references: [asambleas.asambleaId, asambleas.juntaId], relationName: "fk_cargos_asamblea" }),
  "fk_cargos_conexion": one(conexiones, { fields: [cargos.conexionId, cargos.juntaId], references: [conexiones.conexionId, conexiones.juntaId], relationName: "fk_cargos_conexion" }),
  "fk_pago_detalle_cargo_reverse": many(pagoDetalle, { relationName: "fk_pago_detalle_cargo" }),
  "fk_pegues_cargo_reverse": many(pegues, { relationName: "fk_pegues_cargo" }),
  "fk_reconexiones_cargo_reverse": many(reconexiones, { relationName: "fk_reconexiones_cargo" }),
}));

export const pagosRelations = relations(pagos, ({ one, many }) => ({
  "fk_pagos_conexion": one(conexiones, { fields: [pagos.conexionId, pagos.juntaId], references: [conexiones.conexionId, conexiones.juntaId], relationName: "fk_pagos_conexion" }),
  "fk_pagos_talonario": one(talonarios, { fields: [pagos.talonarioId, pagos.juntaId], references: [talonarios.talonarioId, talonarios.juntaId], relationName: "fk_pagos_talonario" }),
  "pagos_junta_id_fkey": one(juntas, { fields: [pagos.juntaId], references: [juntas.juntaId], relationName: "pagos_junta_id_fkey" }),
  "pagos_usuario_id_fkey": one(usuarios, { fields: [pagos.usuarioId], references: [usuarios.usuarioId], relationName: "pagos_usuario_id_fkey" }),
  "fk_movimientos_pago_reverse": many(movimientos, { relationName: "fk_movimientos_pago" }),
  "fk_pago_detalle_pago_reverse": many(pagoDetalle, { relationName: "fk_pago_detalle_pago" }),
}));

export const pagoDetalleRelations = relations(pagoDetalle, ({ one, many }) => ({
  "fk_pago_detalle_cargo": one(cargos, { fields: [pagoDetalle.cargoId, pagoDetalle.conexionId, pagoDetalle.juntaId], references: [cargos.cargoId, cargos.conexionId, cargos.juntaId], relationName: "fk_pago_detalle_cargo" }),
  "fk_pago_detalle_pago": one(pagos, { fields: [pagoDetalle.pagoId, pagoDetalle.conexionId, pagoDetalle.juntaId], references: [pagos.pagoId, pagos.conexionId, pagos.juntaId], relationName: "fk_pago_detalle_pago" }),
  "pago_detalle_junta_id_fkey": one(juntas, { fields: [pagoDetalle.juntaId], references: [juntas.juntaId], relationName: "pago_detalle_junta_id_fkey" }),
}));

export const suspensionesRelations = relations(suspensiones, ({ one, many }) => ({
  "fk_suspensiones_conexion": one(conexiones, { fields: [suspensiones.conexionId, suspensiones.juntaId], references: [conexiones.conexionId, conexiones.juntaId], relationName: "fk_suspensiones_conexion" }),
  "suspensiones_junta_id_fkey": one(juntas, { fields: [suspensiones.juntaId], references: [juntas.juntaId], relationName: "suspensiones_junta_id_fkey" }),
  "suspensiones_usuario_id_fkey": one(usuarios, { fields: [suspensiones.usuarioId], references: [usuarios.usuarioId], relationName: "suspensiones_usuario_id_fkey" }),
  "fk_reconexiones_suspension_reverse": many(reconexiones, { relationName: "fk_reconexiones_suspension" }),
}));

export const reconexionesRelations = relations(reconexiones, ({ one, many }) => ({
  "fk_reconexiones_cargo": one(cargos, { fields: [reconexiones.cargoId, reconexiones.juntaId], references: [cargos.cargoId, cargos.juntaId], relationName: "fk_reconexiones_cargo" }),
  "fk_reconexiones_suspension": one(suspensiones, { fields: [reconexiones.suspensionId, reconexiones.juntaId], references: [suspensiones.suspensionId, suspensiones.juntaId], relationName: "fk_reconexiones_suspension" }),
  "reconexiones_junta_id_fkey": one(juntas, { fields: [reconexiones.juntaId], references: [juntas.juntaId], relationName: "reconexiones_junta_id_fkey" }),
  "reconexiones_usuario_id_fkey": one(usuarios, { fields: [reconexiones.usuarioId], references: [usuarios.usuarioId], relationName: "reconexiones_usuario_id_fkey" }),
}));

export const pegueRequisitosRelations = relations(pegueRequisitos, ({ one, many }) => ({
  "fk_pegue_requisitos_pegue": one(pegues, { fields: [pegueRequisitos.pegueId, pegueRequisitos.juntaId], references: [pegues.pegueId, pegues.juntaId], relationName: "fk_pegue_requisitos_pegue" }),
  "pegue_requisitos_junta_id_fkey": one(juntas, { fields: [pegueRequisitos.juntaId], references: [juntas.juntaId], relationName: "pegue_requisitos_junta_id_fkey" }),
}));

export const cuentasBancariasRelations = relations(cuentasBancarias, ({ one, many }) => ({
  "cuentas_bancarias_junta_id_fkey": one(juntas, { fields: [cuentasBancarias.juntaId], references: [juntas.juntaId], relationName: "cuentas_bancarias_junta_id_fkey" }),
  "fk_movimientos_cuenta_reverse": many(movimientos, { relationName: "fk_movimientos_cuenta" }),
  "fk_saldos_cuenta_reverse": many(saldosBancarios, { relationName: "fk_saldos_cuenta" }),
}));

export const categoriasFinancierasRelations = relations(categoriasFinancieras, ({ one, many }) => ({
  "categorias_financieras_junta_id_fkey": one(juntas, { fields: [categoriasFinancieras.juntaId], references: [juntas.juntaId], relationName: "categorias_financieras_junta_id_fkey" }),
  "fk_movimientos_categoria_reverse": many(movimientos, { relationName: "fk_movimientos_categoria" }),
}));

export const movimientosRelations = relations(movimientos, ({ one, many }) => ({
  "fk_movimientos_categoria": one(categoriasFinancieras, { fields: [movimientos.categoriaId, movimientos.tipo, movimientos.juntaId], references: [categoriasFinancieras.categoriaId, categoriasFinancieras.tipo, categoriasFinancieras.juntaId], relationName: "fk_movimientos_categoria" }),
  "fk_movimientos_cuenta": one(cuentasBancarias, { fields: [movimientos.cuentaId, movimientos.juntaId], references: [cuentasBancarias.cuentaId, cuentasBancarias.juntaId], relationName: "fk_movimientos_cuenta" }),
  "fk_movimientos_pago": one(pagos, { fields: [movimientos.pagoId, movimientos.juntaId], references: [pagos.pagoId, pagos.juntaId], relationName: "fk_movimientos_pago" }),
  "movimientos_junta_id_fkey": one(juntas, { fields: [movimientos.juntaId], references: [juntas.juntaId], relationName: "movimientos_junta_id_fkey" }),
  "movimientos_usuario_id_fkey": one(usuarios, { fields: [movimientos.usuarioId], references: [usuarios.usuarioId], relationName: "movimientos_usuario_id_fkey" }),
  "fk_mantenimientos_movimiento_reverse": many(mantenimientos, { relationName: "fk_mantenimientos_movimiento" }),
}));

export const peguesRelations = relations(pegues, ({ one, many }) => ({
  "fk_pegues_abonado": one(abonados, { fields: [pegues.abonadoId, pegues.juntaId], references: [abonados.abonadoId, abonados.juntaId], relationName: "fk_pegues_abonado" }),
  "fk_pegues_calle": one(calles, { fields: [pegues.calleId, pegues.juntaId], references: [calles.calleId, calles.juntaId], relationName: "fk_pegues_calle" }),
  "fk_pegues_cargo": one(cargos, { fields: [pegues.cargoId, pegues.juntaId], references: [cargos.cargoId, cargos.juntaId], relationName: "fk_pegues_cargo" }),
  "fk_pegues_conexion": one(conexiones, { fields: [pegues.conexionId, pegues.juntaId], references: [conexiones.conexionId, conexiones.juntaId], relationName: "fk_pegues_conexion" }),
  "fk_pegues_tarifa": one(tiposTarifa, { fields: [pegues.tipoTarifaId, pegues.juntaId], references: [tiposTarifa.tipoTarifaId, tiposTarifa.juntaId], relationName: "fk_pegues_tarifa" }),
  "pegues_junta_id_fkey": one(juntas, { fields: [pegues.juntaId], references: [juntas.juntaId], relationName: "pegues_junta_id_fkey" }),
  "pegues_usuario_id_fkey": one(usuarios, { fields: [pegues.usuarioId], references: [usuarios.usuarioId], relationName: "pegues_usuario_id_fkey" }),
  "fk_pegue_requisitos_pegue_reverse": many(pegueRequisitos, { relationName: "fk_pegue_requisitos_pegue" }),
}));

export const saldosBancariosRelations = relations(saldosBancarios, ({ one, many }) => ({
  "fk_saldos_cuenta": one(cuentasBancarias, { fields: [saldosBancarios.cuentaId, saldosBancarios.juntaId], references: [cuentasBancarias.cuentaId, cuentasBancarias.juntaId], relationName: "fk_saldos_cuenta" }),
  "saldos_bancarios_junta_id_fkey": one(juntas, { fields: [saldosBancarios.juntaId], references: [juntas.juntaId], relationName: "saldos_bancarios_junta_id_fkey" }),
  "saldos_bancarios_usuario_id_fkey": one(usuarios, { fields: [saldosBancarios.usuarioId], references: [usuarios.usuarioId], relationName: "saldos_bancarios_usuario_id_fkey" }),
}));

export const informesTrimestralesRelations = relations(informesTrimestrales, ({ one, many }) => ({
  "informes_trimestrales_generado_por_fkey": one(usuarios, { fields: [informesTrimestrales.generadoPor], references: [usuarios.usuarioId], relationName: "informes_trimestrales_generado_por_fkey" }),
  "informes_trimestrales_junta_id_fkey": one(juntas, { fields: [informesTrimestrales.juntaId], references: [juntas.juntaId], relationName: "informes_trimestrales_junta_id_fkey" }),
}));

export const calendarioDistribucionRelations = relations(calendarioDistribucion, ({ one, many }) => ({
  "calendario_distribucion_junta_id_fkey": one(juntas, { fields: [calendarioDistribucion.juntaId], references: [juntas.juntaId], relationName: "calendario_distribucion_junta_id_fkey" }),
  "fk_calendario_sector": one(sectores, { fields: [calendarioDistribucion.sectorId, calendarioDistribucion.juntaId], references: [sectores.sectorId, sectores.juntaId], relationName: "fk_calendario_sector" }),
}));

export const interrupcionesRelations = relations(interrupciones, ({ one, many }) => ({
  "fk_interrupciones_sector": one(sectores, { fields: [interrupciones.sectorId, interrupciones.juntaId], references: [sectores.sectorId, sectores.juntaId], relationName: "fk_interrupciones_sector" }),
  "interrupciones_junta_id_fkey": one(juntas, { fields: [interrupciones.juntaId], references: [juntas.juntaId], relationName: "interrupciones_junta_id_fkey" }),
  "interrupciones_usuario_id_fkey": one(usuarios, { fields: [interrupciones.usuarioId], references: [usuarios.usuarioId], relationName: "interrupciones_usuario_id_fkey" }),
}));

export const fotosIncidenciaRelations = relations(fotosIncidencia, ({ one, many }) => ({
  "fk_fotos_mantenimiento": one(mantenimientos, { fields: [fotosIncidencia.mantenimientoId, fotosIncidencia.juntaId], references: [mantenimientos.mantenimientoId, mantenimientos.juntaId], relationName: "fk_fotos_mantenimiento" }),
  "fk_fotos_reclamo": one(reclamos, { fields: [fotosIncidencia.reclamoId, fotosIncidencia.juntaId], references: [reclamos.reclamoId, reclamos.juntaId], relationName: "fk_fotos_reclamo" }),
  "fotos_incidencia_junta_id_fkey": one(juntas, { fields: [fotosIncidencia.juntaId], references: [juntas.juntaId], relationName: "fotos_incidencia_junta_id_fkey" }),
}));

export const reclamosRelations = relations(reclamos, ({ one, many }) => ({
  "fk_reclamos_conexion": one(conexiones, { fields: [reclamos.conexionId, reclamos.juntaId], references: [conexiones.conexionId, conexiones.juntaId], relationName: "fk_reclamos_conexion" }),
  "reclamos_junta_id_fkey": one(juntas, { fields: [reclamos.juntaId], references: [juntas.juntaId], relationName: "reclamos_junta_id_fkey" }),
  "reclamos_usuario_id_fkey": one(usuarios, { fields: [reclamos.usuarioId], references: [usuarios.usuarioId], relationName: "reclamos_usuario_id_fkey" }),
  "fk_fotos_reclamo_reverse": many(fotosIncidencia, { relationName: "fk_fotos_reclamo" }),
}));

export const mantenimientosRelations = relations(mantenimientos, ({ one, many }) => ({
  "fk_mantenimientos_movimiento": one(movimientos, { fields: [mantenimientos.movimientoId, mantenimientos.juntaId], references: [movimientos.movimientoId, movimientos.juntaId], relationName: "fk_mantenimientos_movimiento" }),
  "mantenimientos_junta_id_fkey": one(juntas, { fields: [mantenimientos.juntaId], references: [juntas.juntaId], relationName: "mantenimientos_junta_id_fkey" }),
  "mantenimientos_usuario_id_fkey": one(usuarios, { fields: [mantenimientos.usuarioId], references: [usuarios.usuarioId], relationName: "mantenimientos_usuario_id_fkey" }),
  "fk_fotos_mantenimiento_reverse": many(fotosIncidencia, { relationName: "fk_fotos_mantenimiento" }),
}));

export const rolPermisoRelations = relations(rolPermiso, ({ one, many }) => ({
  "rol_permiso_permiso_id_fkey": one(permisos, { fields: [rolPermiso.permisoId], references: [permisos.permisoId], relationName: "rol_permiso_permiso_id_fkey" }),
  "rol_permiso_rol_id_fkey": one(roles, { fields: [rolPermiso.rolId], references: [roles.rolId], relationName: "rol_permiso_rol_id_fkey" }),
}));

export const usuarioJuntaRolRelations = relations(usuarioJuntaRol, ({ one, many }) => ({
  "usuario_junta_rol_junta_id_fkey": one(juntas, { fields: [usuarioJuntaRol.juntaId], references: [juntas.juntaId], relationName: "usuario_junta_rol_junta_id_fkey" }),
  "usuario_junta_rol_rol_id_fkey": one(roles, { fields: [usuarioJuntaRol.rolId], references: [roles.rolId], relationName: "usuario_junta_rol_rol_id_fkey" }),
  "usuario_junta_rol_usuario_id_fkey": one(usuarios, { fields: [usuarioJuntaRol.usuarioId], references: [usuarios.usuarioId], relationName: "usuario_junta_rol_usuario_id_fkey" }),
}));
