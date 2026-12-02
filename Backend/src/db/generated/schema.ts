import { pgTable, uniqueIndex, integer, varchar, boolean, timestamp, foreignKey, check, smallint, numeric, char, unique, index, bigint, text, date, time, primaryKey } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const juntas = pgTable("juntas", {
	juntaId: integer("junta_id").primaryKey().generatedByDefaultAsIdentity({ name: "juntas_junta_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	nombre: varchar({ length: 150 }).notNull(),
	municipio: varchar({ length: 80 }),
	departamento: varchar({ length: 80 }),
	direccion: varchar({ length: 250 }),
	personeriaJuridica: varchar("personeria_juridica", { length: 100 }),
	telefono: varchar({ length: 20 }),
	correo: varchar({ length: 120 }),
	logoUrl: varchar("logo_url", { length: 300 }),
	activa: boolean().default(true).notNull(),
	fechaCreacion: timestamp("fecha_creacion", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	uniqueIndex("uq_juntas_nombre_municipio").using("btree", sql.raw("nombre"), sql.raw("COALESCE(municipio, ''::character varying)")),
]);

export const juntaConfiguracion = pgTable("junta_configuracion", {
	juntaId: integer("junta_id").primaryKey().notNull(),
	mesesSuspension: smallint("meses_suspension").default(3).notNull(),
	costoReconexion: numeric("costo_reconexion", { precision: 12, scale:  2 }).default('200.00').notNull(),
	costoPegue: numeric("costo_pegue", { precision: 12, scale:  2 }).default('6800.00').notNull(),
	multaInasistencia: numeric("multa_inasistencia", { precision: 12, scale:  2 }).default('50.00').notNull(),
	costoReposicionTalonario: numeric("costo_reposicion_talonario", { precision: 12, scale:  2 }).default('50.00').notNull(),
	diaVencimientoMes: smallint("dia_vencimiento_mes").default(30).notNull(),
	moneda: char({ length: 3 }).default('HNL').notNull(),
}, (table) => [
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "junta_configuracion_junta_id_fkey"
		}),
	check("ck_config_costos", sql`(costo_reconexion >= (0)::numeric) AND (costo_pegue >= (0)::numeric) AND (multa_inasistencia >= (0)::numeric) AND (costo_reposicion_talonario >= (0)::numeric)`),
	check("junta_configuracion_dia_vencimiento_mes_check", sql`(dia_vencimiento_mes >= 1) AND (dia_vencimiento_mes <= 31)`),
	check("junta_configuracion_meses_suspension_check", sql`(meses_suspension >= 1) AND (meses_suspension <= 24)`),
]);

export const roles = pgTable("roles", {
	rolId: integer("rol_id").primaryKey().generatedByDefaultAsIdentity({ name: "roles_rol_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	codigo: varchar({ length: 30 }).notNull(),
	nombre: varchar({ length: 60 }).notNull(),
	descripcion: varchar({ length: 200 }),
}, (table) => [
	unique("roles_codigo_key").on(table.codigo),
]);

export const permisos = pgTable("permisos", {
	permisoId: integer("permiso_id").primaryKey().generatedByDefaultAsIdentity({ name: "permisos_permiso_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	codigo: varchar({ length: 60 }).notNull(),
	descripcion: varchar({ length: 200 }),
}, (table) => [
	unique("permisos_codigo_key").on(table.codigo),
]);

export const usuarios = pgTable("usuarios", {
	usuarioId: integer("usuario_id").primaryKey().generatedByDefaultAsIdentity({ name: "usuarios_usuario_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	nombreUsuario: varchar("nombre_usuario", { length: 50 }).notNull(),
	correo: varchar({ length: 120 }).notNull(),
	passwordHash: varchar("password_hash", { length: 255 }).notNull(),
	nombreCompleto: varchar("nombre_completo", { length: 150 }).notNull(),
	esSuperadmin: boolean("es_superadmin").default(false).notNull(),
	activo: boolean().default(true).notNull(),
	ultimoAcceso: timestamp("ultimo_acceso", { withTimezone: true, mode: 'string' }),
	fechaCreacion: timestamp("fecha_creacion", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	unique("usuarios_nombre_usuario_key").on(table.nombreUsuario),
	unique("usuarios_correo_key").on(table.correo),
]);

export const bitacora = pgTable("bitacora", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	bitacoraId: bigint("bitacora_id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "bitacora_bitacora_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	juntaId: integer("junta_id"),
	usuarioId: integer("usuario_id"),
	accion: varchar({ length: 40 }).notNull(),
	tabla: varchar({ length: 60 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	registroId: bigint("registro_id", { mode: "number" }),
	detalle: text(),
	ipOrigen: varchar("ip_origen", { length: 45 }),
	fecha: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ix_bitacora_junta_fecha").using("btree", sql.raw("junta_id"), sql.raw("fecha")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "bitacora_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "bitacora_usuario_id_fkey"
		}),
]);

export const sectores = pgTable("sectores", {
	sectorId: integer("sector_id").primaryKey().generatedByDefaultAsIdentity({ name: "sectores_sector_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	nombre: varchar({ length: 80 }).notNull(),
	activo: boolean().default(true).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "sectores_junta_id_fkey"
		}),
	unique("uq_sectores_junta_nombre").on(table.juntaId, table.nombre),
	unique("uq_sectores_id_junta").on(table.juntaId, table.sectorId),
]);

export const calles = pgTable("calles", {
	calleId: integer("calle_id").primaryKey().generatedByDefaultAsIdentity({ name: "calles_calle_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	sectorId: integer("sector_id"),
	nombre: varchar({ length: 80 }).notNull(),
	activa: boolean().default(true).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "calles_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.sectorId, table.juntaId],
			foreignColumns: [sectores.sectorId, sectores.juntaId],
			name: "fk_calles_sector"
		}),
	unique("uq_calles_junta_nombre").on(table.juntaId, table.nombre),
	unique("uq_calles_id_junta").on(table.calleId, table.juntaId),
]);

export const tiposTarifa = pgTable("tipos_tarifa", {
	tipoTarifaId: integer("tipo_tarifa_id").primaryKey().generatedByDefaultAsIdentity({ name: "tipos_tarifa_tipo_tarifa_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	nombre: varchar({ length: 60 }).notNull(),
	descripcion: varchar({ length: 200 }),
	activo: boolean().default(true).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "tipos_tarifa_junta_id_fkey"
		}),
	unique("uq_tipos_tarifa_junta_nombre").on(table.juntaId, table.nombre),
	unique("uq_tipos_tarifa_id_junta").on(table.juntaId, table.tipoTarifaId),
]);

export const tarifas = pgTable("tarifas", {
	tarifaId: integer("tarifa_id").primaryKey().generatedByDefaultAsIdentity({ name: "tarifas_tarifa_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	tipoTarifaId: integer("tipo_tarifa_id").notNull(),
	montoMensual: numeric("monto_mensual", { precision: 12, scale:  2 }).notNull(),
	vigenteDesde: date("vigente_desde").notNull(),
	vigenteHasta: date("vigente_hasta"),
}, (table) => [
	index("ix_tarifas_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.tipoTarifaId, table.juntaId],
			foreignColumns: [tiposTarifa.tipoTarifaId, tiposTarifa.juntaId],
			name: "fk_tarifas_tipo"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "tarifas_junta_id_fkey"
		}),
	unique("uq_tarifas_tipo_desde").on(table.tipoTarifaId, table.vigenteDesde),
	check("ck_tarifas_vigencia", sql`(vigente_hasta IS NULL) OR (vigente_hasta >= vigente_desde)`),
	check("tarifas_monto_mensual_check", sql`monto_mensual >= (0)::numeric`),
]);

export const abonados = pgTable("abonados", {
	abonadoId: integer("abonado_id").primaryKey().generatedByDefaultAsIdentity({ name: "abonados_abonado_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	nombreCompleto: varchar("nombre_completo", { length: 150 }).notNull(),
	dni: varchar({ length: 15 }),
	telefono: varchar({ length: 20 }),
	correo: varchar({ length: 120 }),
	esTerceraEdad: boolean("es_tercera_edad").default(false).notNull(),
	activo: boolean().default(true).notNull(),
	fechaRegistro: timestamp("fecha_registro", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "abonados_junta_id_fkey"
		}),
	unique("uq_abonados_dni").on(table.dni, table.juntaId),
	unique("uq_abonados_id_junta").on(table.abonadoId, table.juntaId),
]);

export const conexiones = pgTable("conexiones", {
	conexionId: integer("conexion_id").primaryKey().generatedByDefaultAsIdentity({ name: "conexiones_conexion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	abonadoId: integer("abonado_id").notNull(),
	codigo: varchar({ length: 10 }).notNull(),
	calleId: integer("calle_id").notNull(),
	tipoTarifaId: integer("tipo_tarifa_id").notNull(),
	estado: varchar({ length: 15 }).default('ACTIVA').notNull(),
	fechaAlta: date("fecha_alta").default(sql`CURRENT_DATE`).notNull(),
	observaciones: varchar({ length: 300 }),
}, (table) => [
	index("ix_conexiones_abonado").using("btree", sql.raw("abonado_id")),
	index("ix_conexiones_calle").using("btree", sql.raw("calle_id")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "conexiones_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.abonadoId, table.juntaId],
			foreignColumns: [abonados.abonadoId, abonados.juntaId],
			name: "fk_conexiones_abonado"
		}),
	foreignKey({
			columns: [table.calleId, table.juntaId],
			foreignColumns: [calles.calleId, calles.juntaId],
			name: "fk_conexiones_calle"
		}),
	foreignKey({
			columns: [table.tipoTarifaId, table.juntaId],
			foreignColumns: [tiposTarifa.tipoTarifaId, tiposTarifa.juntaId],
			name: "fk_conexiones_tarifa"
		}),
	unique("uq_conexiones_junta_codigo").on(table.codigo, table.juntaId),
	unique("uq_conexiones_id_junta").on(table.conexionId, table.juntaId),
	check("conexiones_estado_check", sql`(estado)::text = ANY ((ARRAY['EN_TRAMITE'::character varying, 'ACTIVA'::character varying, 'SUSPENDIDA'::character varying, 'INACTIVA'::character varying])::text[])`),
]);

export const conexionEstadoHistorial = pgTable("conexion_estado_historial", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	historialId: bigint("historial_id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "conexion_estado_historial_historial_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	conexionId: integer("conexion_id").notNull(),
	estadoAnterior: varchar("estado_anterior", { length: 15 }),
	estadoNuevo: varchar("estado_nuevo", { length: 15 }).notNull(),
	motivo: varchar({ length: 200 }),
	fecha: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	usuarioId: integer("usuario_id"),
}, (table) => [
	index("ix_historial_conexion_fecha").using("btree", sql.raw("conexion_id"), sql.raw("fecha")),
	index("ix_historial_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "conexion_estado_historial_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "conexion_estado_historial_usuario_id_fkey"
		}),
	foreignKey({
			columns: [table.conexionId, table.juntaId],
			foreignColumns: [conexiones.conexionId, conexiones.juntaId],
			name: "fk_historial_conexion"
		}),
	check("conexion_estado_historial_estado_anterior_check", sql`(estado_anterior)::text = ANY ((ARRAY['EN_TRAMITE'::character varying, 'ACTIVA'::character varying, 'SUSPENDIDA'::character varying, 'INACTIVA'::character varying])::text[])`),
	check("conexion_estado_historial_estado_nuevo_check", sql`(estado_nuevo)::text = ANY ((ARRAY['EN_TRAMITE'::character varying, 'ACTIVA'::character varying, 'SUSPENDIDA'::character varying, 'INACTIVA'::character varying])::text[])`),
]);

export const talonarios = pgTable("talonarios", {
	talonarioId: integer("talonario_id").primaryKey().generatedByDefaultAsIdentity({ name: "talonarios_talonario_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	conexionId: integer("conexion_id").notNull(),
	anio: smallint().notNull(),
	fechaEntrega: date("fecha_entrega"),
	esReposicion: boolean("es_reposicion").default(false).notNull(),
	observaciones: varchar({ length: 200 }),
}, (table) => [
	index("ix_talonarios_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.conexionId, table.juntaId],
			foreignColumns: [conexiones.conexionId, conexiones.juntaId],
			name: "fk_talonarios_conexion"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "talonarios_junta_id_fkey"
		}),
	unique("uq_talonarios_id_junta").on(table.juntaId, table.talonarioId),
]);

export const asambleas = pgTable("asambleas", {
	asambleaId: integer("asamblea_id").primaryKey().generatedByDefaultAsIdentity({ name: "asambleas_asamblea_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	titulo: varchar({ length: 150 }).notNull(),
	tipo: varchar({ length: 15 }).default('ORDINARIA').notNull(),
	fechaHora: timestamp("fecha_hora", { withTimezone: true, mode: 'string' }).notNull(),
	lugar: varchar({ length: 150 }),
	montoMulta: numeric("monto_multa", { precision: 12, scale:  2 }).notNull(),
	qrToken: varchar("qr_token", { length: 64 }),
	estado: varchar({ length: 12 }).default('PROGRAMADA').notNull(),
	multasGeneradas: boolean("multas_generadas").default(false).notNull(),
	usuarioId: integer("usuario_id"),
}, (table) => [
	index("ix_asambleas_junta_fecha").using("btree", sql.raw("junta_id"), sql.raw("fecha_hora")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "asambleas_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "asambleas_usuario_id_fkey"
		}),
	unique("uq_asambleas_id_junta").on(table.asambleaId, table.juntaId),
	check("asambleas_estado_check", sql`(estado)::text = ANY ((ARRAY['PROGRAMADA'::character varying, 'EN_CURSO'::character varying, 'CERRADA'::character varying, 'CANCELADA'::character varying])::text[])`),
	check("asambleas_monto_multa_check", sql`monto_multa >= (0)::numeric`),
	check("asambleas_tipo_check", sql`(tipo)::text = ANY ((ARRAY['ORDINARIA'::character varying, 'EXTRAORDINARIA'::character varying])::text[])`),
	check("ck_asambleas_multas", sql`(NOT multas_generadas) OR ((estado)::text = 'CERRADA'::text)`),
]);

export const asistencias = pgTable("asistencias", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	asistenciaId: bigint("asistencia_id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "asistencias_asistencia_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	asambleaId: integer("asamblea_id").notNull(),
	conexionId: integer("conexion_id").notNull(),
	ordenLlegada: integer("orden_llegada"),
	asistenteNombre: varchar("asistente_nombre", { length: 150 }),
	metodo: varchar({ length: 10 }).default('MANUAL').notNull(),
	horaRegistro: timestamp("hora_registro", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	usuarioId: integer("usuario_id"),
}, (table) => [
	index("ix_asistencias_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "asistencias_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "asistencias_usuario_id_fkey"
		}),
	foreignKey({
			columns: [table.asambleaId, table.juntaId],
			foreignColumns: [asambleas.asambleaId, asambleas.juntaId],
			name: "fk_asistencias_asamblea"
		}),
	foreignKey({
			columns: [table.conexionId, table.juntaId],
			foreignColumns: [conexiones.conexionId, conexiones.juntaId],
			name: "fk_asistencias_conexion"
		}),
	unique("uq_asistencias_asamblea_conexion").on(table.asambleaId, table.conexionId),
	check("asistencias_metodo_check", sql`(metodo)::text = ANY ((ARRAY['MANUAL'::character varying, 'QR'::character varying])::text[])`),
]);

export const justificaciones = pgTable("justificaciones", {
	justificacionId: integer("justificacion_id").primaryKey().generatedByDefaultAsIdentity({ name: "justificaciones_justificacion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	asambleaId: integer("asamblea_id").notNull(),
	conexionId: integer("conexion_id").notNull(),
	motivo: varchar({ length: 250 }).notNull(),
	aprobada: boolean().default(false).notNull(),
	fecha: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	usuarioId: integer("usuario_id"),
}, (table) => [
	index("ix_justificaciones_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.asambleaId, table.juntaId],
			foreignColumns: [asambleas.asambleaId, asambleas.juntaId],
			name: "fk_justificaciones_asamblea"
		}),
	foreignKey({
			columns: [table.conexionId, table.juntaId],
			foreignColumns: [conexiones.conexionId, conexiones.juntaId],
			name: "fk_justificaciones_conexion"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "justificaciones_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "justificaciones_usuario_id_fkey"
		}),
	unique("uq_justificaciones_asamblea_conexion").on(table.asambleaId, table.conexionId),
]);

export const cargos = pgTable("cargos", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cargoId: bigint("cargo_id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "cargos_cargo_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	conexionId: integer("conexion_id").notNull(),
	tipo: varchar({ length: 25 }).notNull(),
	periodo: date(),
	descripcion: varchar({ length: 200 }),
	monto: numeric({ precision: 12, scale:  2 }).notNull(),
	saldo: numeric({ precision: 12, scale:  2 }).notNull(),
	fechaEmision: date("fecha_emision").default(sql`CURRENT_DATE`).notNull(),
	fechaVencimiento: date("fecha_vencimiento").notNull(),
	estado: varchar({ length: 10 }).default('PENDIENTE').notNull(),
	asambleaId: integer("asamblea_id"),
	usuarioId: integer("usuario_id"),
}, (table) => [
	index("ix_cargos_conexion_estado").using("btree", sql.raw("conexion_id"), sql.raw("estado")),
	index("ix_cargos_junta_vencimiento").using("btree", sql.raw("junta_id"), sql.raw("estado"), sql.raw("fecha_vencimiento")),
	uniqueIndex("uq_cargos_mensualidad").using("btree", sql.raw("conexion_id"), sql.raw("periodo")).where(sql.raw("(((tipo)::text = 'MENSUALIDAD'::text) AND ((estado)::text <> 'ANULADO'::text))")),
	uniqueIndex("uq_cargos_multa").using("btree", sql.raw("conexion_id"), sql.raw("asamblea_id")).where(sql.raw("(((tipo)::text = 'MULTA_ASAMBLEA'::text) AND ((estado)::text <> 'ANULADO'::text))")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "cargos_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "cargos_usuario_id_fkey"
		}),
	foreignKey({
			columns: [table.asambleaId, table.juntaId],
			foreignColumns: [asambleas.asambleaId, asambleas.juntaId],
			name: "fk_cargos_asamblea"
		}),
	foreignKey({
			columns: [table.conexionId, table.juntaId],
			foreignColumns: [conexiones.conexionId, conexiones.juntaId],
			name: "fk_cargos_conexion"
		}),
	unique("uq_cargos_id_junta").on(table.cargoId, table.juntaId),
	unique("uq_cargos_id_conexion_junta").on(table.cargoId, table.conexionId, table.juntaId),
	check("cargos_estado_check", sql`(estado)::text = ANY ((ARRAY['PENDIENTE'::character varying, 'PARCIAL'::character varying, 'PAGADO'::character varying, 'ANULADO'::character varying])::text[])`),
	check("cargos_monto_check", sql`monto >= (0)::numeric`),
	check("cargos_tipo_check", sql`(tipo)::text = ANY ((ARRAY['MENSUALIDAD'::character varying, 'MULTA_ASAMBLEA'::character varying, 'RECONEXION'::character varying, 'PEGUE'::character varying, 'REPOSICION_TALONARIO'::character varying, 'OTRO'::character varying])::text[])`),
	check("ck_cargos_asamblea", sql`((tipo)::text = 'MULTA_ASAMBLEA'::text) = (asamblea_id IS NOT NULL)`),
	check("ck_cargos_estado_saldo", sql`((estado)::text = 'ANULADO'::text) OR (((estado)::text = 'PAGADO'::text) AND (saldo = (0)::numeric)) OR (((estado)::text = 'PENDIENTE'::text) AND (saldo = monto)) OR (((estado)::text = 'PARCIAL'::text) AND (saldo > (0)::numeric) AND (saldo < monto))`),
	check("ck_cargos_periodo", sql`((tipo)::text <> 'MENSUALIDAD'::text) OR (periodo IS NOT NULL)`),
	check("ck_cargos_saldo", sql`(saldo >= (0)::numeric) AND (saldo <= monto)`),
]);

export const pagos = pgTable("pagos", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	pagoId: bigint("pago_id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "pagos_pago_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	conexionId: integer("conexion_id").notNull(),
	fechaPago: date("fecha_pago").notNull(),
	total: numeric({ precision: 12, scale:  2 }).notNull(),
	metodo: varchar({ length: 15 }).default('COOPERATIVA').notNull(),
	referenciaComprobante: varchar("referencia_comprobante", { length: 60 }),
	talonarioId: integer("talonario_id"),
	estado: varchar({ length: 10 }).default('VALIDO').notNull(),
	observaciones: varchar({ length: 200 }),
	usuarioId: integer("usuario_id"),
	fechaRegistro: timestamp("fecha_registro", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ix_pagos_conexion_fecha").using("btree", sql.raw("conexion_id"), sql.raw("fecha_pago")),
	index("ix_pagos_junta_fecha").using("btree", sql.raw("junta_id"), sql.raw("fecha_pago")),
	foreignKey({
			columns: [table.conexionId, table.juntaId],
			foreignColumns: [conexiones.conexionId, conexiones.juntaId],
			name: "fk_pagos_conexion"
		}),
	foreignKey({
			columns: [table.talonarioId, table.juntaId],
			foreignColumns: [talonarios.talonarioId, talonarios.juntaId],
			name: "fk_pagos_talonario"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "pagos_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "pagos_usuario_id_fkey"
		}),
	unique("uq_pagos_id_junta").on(table.juntaId, table.pagoId),
	unique("uq_pagos_id_conexion_junta").on(table.conexionId, table.juntaId, table.pagoId),
	check("pagos_estado_check", sql`(estado)::text = ANY ((ARRAY['VALIDO'::character varying, 'ANULADO'::character varying])::text[])`),
	check("pagos_metodo_check", sql`(metodo)::text = ANY ((ARRAY['COOPERATIVA'::character varying, 'EFECTIVO'::character varying, 'TRANSFERENCIA'::character varying, 'OTRO'::character varying])::text[])`),
	check("pagos_total_check", sql`total > (0)::numeric`),
]);

export const pagoDetalle = pgTable("pago_detalle", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	pagoDetalleId: bigint("pago_detalle_id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "pago_detalle_pago_detalle_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	pagoId: bigint("pago_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cargoId: bigint("cargo_id", { mode: "number" }).notNull(),
	conexionId: integer("conexion_id").notNull(),
	montoAplicado: numeric("monto_aplicado", { precision: 12, scale:  2 }).notNull(),
}, (table) => [
	index("ix_pago_detalle_cargo").using("btree", sql.raw("cargo_id")),
	index("ix_pago_detalle_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.cargoId, table.conexionId, table.juntaId],
			foreignColumns: [cargos.cargoId, cargos.conexionId, cargos.juntaId],
			name: "fk_pago_detalle_cargo"
		}),
	foreignKey({
			columns: [table.pagoId, table.conexionId, table.juntaId],
			foreignColumns: [pagos.pagoId, pagos.conexionId, pagos.juntaId],
			name: "fk_pago_detalle_pago"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "pago_detalle_junta_id_fkey"
		}),
	unique("uq_pago_detalle_pago_cargo").on(table.cargoId, table.pagoId),
	check("pago_detalle_monto_aplicado_check", sql`monto_aplicado > (0)::numeric`),
]);

export const suspensiones = pgTable("suspensiones", {
	suspensionId: integer("suspension_id").primaryKey().generatedByDefaultAsIdentity({ name: "suspensiones_suspension_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	conexionId: integer("conexion_id").notNull(),
	fechaSuspension: date("fecha_suspension").notNull(),
	motivo: varchar({ length: 200 }),
	mesesAdeudados: smallint("meses_adeudados"),
	usuarioId: integer("usuario_id"),
}, (table) => [
	index("ix_suspensiones_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.conexionId, table.juntaId],
			foreignColumns: [conexiones.conexionId, conexiones.juntaId],
			name: "fk_suspensiones_conexion"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "suspensiones_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "suspensiones_usuario_id_fkey"
		}),
	unique("uq_suspensiones_id_junta").on(table.juntaId, table.suspensionId),
]);

export const reconexiones = pgTable("reconexiones", {
	reconexionId: integer("reconexion_id").primaryKey().generatedByDefaultAsIdentity({ name: "reconexiones_reconexion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	suspensionId: integer("suspension_id").notNull(),
	fechaReconexion: date("fecha_reconexion").notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cargoId: bigint("cargo_id", { mode: "number" }),
	observaciones: varchar({ length: 200 }),
	usuarioId: integer("usuario_id"),
}, (table) => [
	index("ix_reconexiones_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.cargoId, table.juntaId],
			foreignColumns: [cargos.cargoId, cargos.juntaId],
			name: "fk_reconexiones_cargo"
		}),
	foreignKey({
			columns: [table.suspensionId, table.juntaId],
			foreignColumns: [suspensiones.suspensionId, suspensiones.juntaId],
			name: "fk_reconexiones_suspension"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "reconexiones_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "reconexiones_usuario_id_fkey"
		}),
	unique("reconexiones_suspension_id_key").on(table.suspensionId),
]);

export const pegueRequisitos = pgTable("pegue_requisitos", {
	pegueRequisitoId: integer("pegue_requisito_id").primaryKey().generatedByDefaultAsIdentity({ name: "pegue_requisitos_pegue_requisito_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	pegueId: integer("pegue_id").notNull(),
	tipo: varchar({ length: 20 }).notNull(),
	entregado: boolean().default(false).notNull(),
	fechaEntrega: date("fecha_entrega"),
	archivoUrl: varchar("archivo_url", { length: 300 }),
	observaciones: varchar({ length: 200 }),
}, (table) => [
	index("ix_pegue_requisitos_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.pegueId, table.juntaId],
			foreignColumns: [pegues.pegueId, pegues.juntaId],
			name: "fk_pegue_requisitos_pegue"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "pegue_requisitos_junta_id_fkey"
		}),
	unique("uq_pegue_requisitos_pegue_tipo").on(table.pegueId, table.tipo),
	check("pegue_requisitos_tipo_check", sql`(tipo)::text = ANY ((ARRAY['DEPOSITO_ORIGINAL'::character varying, 'ESCRITURA_TERRENO'::character varying, 'DNI_PROPIETARIO'::character varying, 'OTRO'::character varying])::text[])`),
]);

export const cuentasBancarias = pgTable("cuentas_bancarias", {
	cuentaId: integer("cuenta_id").primaryKey().generatedByDefaultAsIdentity({ name: "cuentas_bancarias_cuenta_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	banco: varchar({ length: 80 }).notNull(),
	numeroCuenta: varchar("numero_cuenta", { length: 30 }).notNull(),
	tipo: varchar({ length: 10 }).default('AHORRO').notNull(),
	alias: varchar({ length: 60 }),
	activa: boolean().default(true).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "cuentas_bancarias_junta_id_fkey"
		}),
	unique("uq_cuentas_junta_banco_numero").on(table.banco, table.juntaId, table.numeroCuenta),
	unique("uq_cuentas_id_junta").on(table.cuentaId, table.juntaId),
	check("cuentas_bancarias_tipo_check", sql`(tipo)::text = ANY ((ARRAY['AHORRO'::character varying, 'CHEQUES'::character varying, 'OTRA'::character varying])::text[])`),
]);

export const categoriasFinancieras = pgTable("categorias_financieras", {
	categoriaId: integer("categoria_id").primaryKey().generatedByDefaultAsIdentity({ name: "categorias_financieras_categoria_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	nombre: varchar({ length: 80 }).notNull(),
	tipo: varchar({ length: 7 }).notNull(),
	activa: boolean().default(true).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "categorias_financieras_junta_id_fkey"
		}),
	unique("uq_categorias_junta_tipo_nombre").on(table.juntaId, table.nombre, table.tipo),
	unique("uq_categorias_id_tipo_junta").on(table.categoriaId, table.juntaId, table.tipo),
	check("categorias_financieras_tipo_check", sql`(tipo)::text = ANY ((ARRAY['INGRESO'::character varying, 'GASTO'::character varying])::text[])`),
]);

export const movimientos = pgTable("movimientos", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	movimientoId: bigint("movimiento_id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity({ name: "movimientos_movimiento_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	tipo: varchar({ length: 7 }).notNull(),
	categoriaId: integer("categoria_id").notNull(),
	cuentaId: integer("cuenta_id"),
	fecha: date().notNull(),
	monto: numeric({ precision: 12, scale:  2 }).notNull(),
	descripcion: varchar({ length: 250 }),
	comprobanteRef: varchar("comprobante_ref", { length: 60 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	pagoId: bigint("pago_id", { mode: "number" }),
	estado: varchar({ length: 10 }).default('VALIDO').notNull(),
	usuarioId: integer("usuario_id"),
	fechaRegistro: timestamp("fecha_registro", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ix_movimientos_junta_fecha_tipo").using("btree", sql.raw("junta_id"), sql.raw("fecha"), sql.raw("tipo")),
	foreignKey({
			columns: [table.categoriaId, table.tipo, table.juntaId],
			foreignColumns: [categoriasFinancieras.categoriaId, categoriasFinancieras.tipo, categoriasFinancieras.juntaId],
			name: "fk_movimientos_categoria"
		}),
	foreignKey({
			columns: [table.cuentaId, table.juntaId],
			foreignColumns: [cuentasBancarias.cuentaId, cuentasBancarias.juntaId],
			name: "fk_movimientos_cuenta"
		}),
	foreignKey({
			columns: [table.pagoId, table.juntaId],
			foreignColumns: [pagos.pagoId, pagos.juntaId],
			name: "fk_movimientos_pago"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "movimientos_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "movimientos_usuario_id_fkey"
		}),
	unique("movimientos_pago_id_key").on(table.pagoId),
	unique("uq_movimientos_id_junta").on(table.juntaId, table.movimientoId),
	check("movimientos_estado_check", sql`(estado)::text = ANY ((ARRAY['VALIDO'::character varying, 'ANULADO'::character varying])::text[])`),
	check("movimientos_monto_check", sql`monto > (0)::numeric`),
	check("movimientos_tipo_check", sql`(tipo)::text = ANY ((ARRAY['INGRESO'::character varying, 'GASTO'::character varying])::text[])`),
]);

export const pegues = pgTable("pegues", {
	pegueId: integer("pegue_id").primaryKey().generatedByDefaultAsIdentity({ name: "pegues_pegue_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	abonadoId: integer("abonado_id").notNull(),
	calleId: integer("calle_id").notNull(),
	tipoTarifaId: integer("tipo_tarifa_id").notNull(),
	fechaSolicitud: date("fecha_solicitud").default(sql`CURRENT_DATE`).notNull(),
	estado: varchar({ length: 12 }).default('SOLICITADO').notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cargoId: bigint("cargo_id", { mode: "number" }),
	conexionId: integer("conexion_id"),
	fechaInstalacion: date("fecha_instalacion"),
	observaciones: varchar({ length: 300 }),
	usuarioId: integer("usuario_id"),
}, (table) => [
	index("ix_pegues_junta_estado").using("btree", sql.raw("junta_id"), sql.raw("estado")),
	foreignKey({
			columns: [table.abonadoId, table.juntaId],
			foreignColumns: [abonados.abonadoId, abonados.juntaId],
			name: "fk_pegues_abonado"
		}),
	foreignKey({
			columns: [table.calleId, table.juntaId],
			foreignColumns: [calles.calleId, calles.juntaId],
			name: "fk_pegues_calle"
		}),
	foreignKey({
			columns: [table.cargoId, table.juntaId],
			foreignColumns: [cargos.cargoId, cargos.juntaId],
			name: "fk_pegues_cargo"
		}),
	foreignKey({
			columns: [table.conexionId, table.juntaId],
			foreignColumns: [conexiones.conexionId, conexiones.juntaId],
			name: "fk_pegues_conexion"
		}),
	foreignKey({
			columns: [table.tipoTarifaId, table.juntaId],
			foreignColumns: [tiposTarifa.tipoTarifaId, tiposTarifa.juntaId],
			name: "fk_pegues_tarifa"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "pegues_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "pegues_usuario_id_fkey"
		}),
	unique("pegues_conexion_id_key").on(table.conexionId),
	unique("uq_pegues_id_junta").on(table.juntaId, table.pegueId),
	check("ck_pegues_instalado", sql`((estado)::text <> 'INSTALADO'::text) OR ((conexion_id IS NOT NULL) AND (fecha_instalacion IS NOT NULL))`),
	check("pegues_estado_check", sql`(estado)::text = ANY ((ARRAY['SOLICITADO'::character varying, 'APROBADO'::character varying, 'PAGADO'::character varying, 'INSTALADO'::character varying, 'RECHAZADO'::character varying])::text[])`),
]);

export const saldosBancarios = pgTable("saldos_bancarios", {
	saldoId: integer("saldo_id").primaryKey().generatedByDefaultAsIdentity({ name: "saldos_bancarios_saldo_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	cuentaId: integer("cuenta_id").notNull(),
	fechaCorte: date("fecha_corte").notNull(),
	saldo: numeric({ precision: 14, scale:  2 }).notNull(),
	usuarioId: integer("usuario_id"),
}, (table) => [
	index("ix_saldos_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.cuentaId, table.juntaId],
			foreignColumns: [cuentasBancarias.cuentaId, cuentasBancarias.juntaId],
			name: "fk_saldos_cuenta"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "saldos_bancarios_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "saldos_bancarios_usuario_id_fkey"
		}),
	unique("uq_saldos_cuenta_fecha").on(table.cuentaId, table.fechaCorte),
]);

export const informesTrimestrales = pgTable("informes_trimestrales", {
	informeId: integer("informe_id").primaryKey().generatedByDefaultAsIdentity({ name: "informes_trimestrales_informe_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	anio: smallint().notNull(),
	trimestre: smallint().notNull(),
	totalIngresos: numeric("total_ingresos", { precision: 14, scale:  2 }).notNull(),
	totalOtrosIngresos: numeric("total_otros_ingresos", { precision: 14, scale:  2 }).default('0').notNull(),
	totalGastos: numeric("total_gastos", { precision: 14, scale:  2 }).notNull(),
	saldoCalculado: numeric("saldo_calculado", { precision: 14, scale:  2 }).notNull(),
	saldoBancario: numeric("saldo_bancario", { precision: 14, scale:  2 }),
	diferencia: numeric({ precision: 14, scale:  2 }).generatedAlwaysAs(sql`(saldo_bancario - saldo_calculado)`),
	observaciones: varchar({ length: 400 }),
	generadoPor: integer("generado_por"),
	fechaGeneracion: timestamp("fecha_generacion", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.generadoPor],
			foreignColumns: [usuarios.usuarioId],
			name: "informes_trimestrales_generado_por_fkey"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "informes_trimestrales_junta_id_fkey"
		}),
	unique("uq_informes_junta_anio_trimestre").on(table.anio, table.juntaId, table.trimestre),
	check("informes_trimestrales_trimestre_check", sql`(trimestre >= 1) AND (trimestre <= 4)`),
]);

export const calendarioDistribucion = pgTable("calendario_distribucion", {
	calendarioId: integer("calendario_id").primaryKey().generatedByDefaultAsIdentity({ name: "calendario_distribucion_calendario_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	sectorId: integer("sector_id").notNull(),
	diaSemana: smallint("dia_semana").notNull(),
	horaInicio: time("hora_inicio").notNull(),
	horaFin: time("hora_fin").notNull(),
	activo: boolean().default(true).notNull(),
}, (table) => [
	index("ix_calendario_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "calendario_distribucion_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.sectorId, table.juntaId],
			foreignColumns: [sectores.sectorId, sectores.juntaId],
			name: "fk_calendario_sector"
		}),
	check("calendario_distribucion_dia_semana_check", sql`(dia_semana >= 1) AND (dia_semana <= 7)`),
	check("ck_calendario_horas", sql`hora_fin > hora_inicio`),
]);

export const interrupciones = pgTable("interrupciones", {
	interrupcionId: integer("interrupcion_id").primaryKey().generatedByDefaultAsIdentity({ name: "interrupciones_interrupcion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	sectorId: integer("sector_id"),
	motivo: varchar({ length: 250 }).notNull(),
	programada: boolean().default(false).notNull(),
	fechaInicio: timestamp("fecha_inicio", { withTimezone: true, mode: 'string' }).notNull(),
	fechaFin: timestamp("fecha_fin", { withTimezone: true, mode: 'string' }),
	notificada: boolean().default(false).notNull(),
	medioNotificacion: varchar("medio_notificacion", { length: 80 }),
	usuarioId: integer("usuario_id"),
}, (table) => [
	index("ix_interrupciones_junta").using("btree", sql.raw("junta_id"), sql.raw("fecha_inicio")),
	foreignKey({
			columns: [table.sectorId, table.juntaId],
			foreignColumns: [sectores.sectorId, sectores.juntaId],
			name: "fk_interrupciones_sector"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "interrupciones_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "interrupciones_usuario_id_fkey"
		}),
]);

export const fotosIncidencia = pgTable("fotos_incidencia", {
	fotoId: integer("foto_id").primaryKey().generatedByDefaultAsIdentity({ name: "fotos_incidencia_foto_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	reclamoId: integer("reclamo_id"),
	mantenimientoId: integer("mantenimiento_id"),
	archivoUrl: varchar("archivo_url", { length: 300 }).notNull(),
	descripcion: varchar({ length: 200 }),
	fecha: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ix_fotos_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.mantenimientoId, table.juntaId],
			foreignColumns: [mantenimientos.mantenimientoId, mantenimientos.juntaId],
			name: "fk_fotos_mantenimiento"
		}),
	foreignKey({
			columns: [table.reclamoId, table.juntaId],
			foreignColumns: [reclamos.reclamoId, reclamos.juntaId],
			name: "fk_fotos_reclamo"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "fotos_incidencia_junta_id_fkey"
		}),
	check("ck_fi_origen", sql`num_nonnulls(reclamo_id, mantenimiento_id) = 1`),
]);

export const reclamos = pgTable("reclamos", {
	reclamoId: integer("reclamo_id").primaryKey().generatedByDefaultAsIdentity({ name: "reclamos_reclamo_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	conexionId: integer("conexion_id"),
	tipo: varchar({ length: 10 }).default('RECLAMO').notNull(),
	descripcion: varchar({ length: 500 }).notNull(),
	estado: varchar({ length: 12 }).default('ABIERTO').notNull(),
	fecha: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	respuesta: varchar({ length: 500 }),
	fechaRespuesta: timestamp("fecha_respuesta", { withTimezone: true, mode: 'string' }),
	usuarioId: integer("usuario_id"),
}, (table) => [
	index("ix_reclamos_junta_estado").using("btree", sql.raw("junta_id"), sql.raw("estado")),
	foreignKey({
			columns: [table.conexionId, table.juntaId],
			foreignColumns: [conexiones.conexionId, conexiones.juntaId],
			name: "fk_reclamos_conexion"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "reclamos_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "reclamos_usuario_id_fkey"
		}),
	unique("uq_reclamos_id_junta").on(table.juntaId, table.reclamoId),
	check("reclamos_estado_check", sql`(estado)::text = ANY ((ARRAY['ABIERTO'::character varying, 'EN_PROCESO'::character varying, 'RESUELTO'::character varying, 'CERRADO'::character varying])::text[])`),
	check("reclamos_tipo_check", sql`(tipo)::text = ANY ((ARRAY['RECLAMO'::character varying, 'SOLICITUD'::character varying, 'CONSULTA'::character varying])::text[])`),
]);

export const respaldoSaldosBancariosPreconciliacion = pgTable("respaldo_saldos_bancarios_preconciliacion", {
	respaldadoEn: timestamp("respaldado_en", { withTimezone: true, mode: 'string' }),
	saldoId: integer("saldo_id"),
	juntaId: integer("junta_id"),
	cuentaId: integer("cuenta_id"),
	fechaCorte: date("fecha_corte"),
	saldo: numeric({ precision: 14, scale:  2 }),
	usuarioId: integer("usuario_id"),
});

export const mantenimientos = pgTable("mantenimientos", {
	mantenimientoId: integer("mantenimiento_id").primaryKey().generatedByDefaultAsIdentity({ name: "mantenimientos_mantenimiento_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	titulo: varchar({ length: 150 }).notNull(),
	descripcion: varchar({ length: 500 }),
	tipo: varchar({ length: 10 }).default('CORRECTIVO').notNull(),
	fechaReporte: date("fecha_reporte").default(sql`CURRENT_DATE`).notNull(),
	fechaResolucion: date("fecha_resolucion"),
	estado: varchar({ length: 12 }).default('ABIERTO').notNull(),
	costo: numeric({ precision: 12, scale:  2 }),
	responsable: varchar({ length: 100 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	movimientoId: bigint("movimiento_id", { mode: "number" }),
	usuarioId: integer("usuario_id"),
}, (table) => [
	index("ix_mantenimientos_junta").using("btree", sql.raw("junta_id"), sql.raw("estado")),
	foreignKey({
			columns: [table.movimientoId, table.juntaId],
			foreignColumns: [movimientos.movimientoId, movimientos.juntaId],
			name: "fk_mantenimientos_movimiento"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "mantenimientos_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "mantenimientos_usuario_id_fkey"
		}),
	unique("mantenimientos_movimiento_id_key").on(table.movimientoId),
	unique("uq_mantenimientos_id_junta").on(table.juntaId, table.mantenimientoId),
	check("ck_mant_resuelto", sql`((estado)::text <> 'RESUELTO'::text) OR (fecha_resolucion IS NOT NULL)`),
	check("mantenimientos_costo_check", sql`costo >= (0)::numeric`),
	check("mantenimientos_estado_check", sql`(estado)::text = ANY ((ARRAY['ABIERTO'::character varying, 'EN_PROCESO'::character varying, 'RESUELTO'::character varying, 'CANCELADO'::character varying])::text[])`),
	check("mantenimientos_tipo_check", sql`(tipo)::text = ANY ((ARRAY['PREVENTIVO'::character varying, 'CORRECTIVO'::character varying])::text[])`),
]);

export const rolPermiso = pgTable("rol_permiso", {
	rolId: integer("rol_id").notNull(),
	permisoId: integer("permiso_id").notNull(),
}, (table) => [
	foreignKey({
			columns: [table.permisoId],
			foreignColumns: [permisos.permisoId],
			name: "rol_permiso_permiso_id_fkey"
		}),
	foreignKey({
			columns: [table.rolId],
			foreignColumns: [roles.rolId],
			name: "rol_permiso_rol_id_fkey"
		}),
	primaryKey({ columns: [table.permisoId, table.rolId], name: "rol_permiso_pkey"}),
]);

export const usuarioJuntaRol = pgTable("usuario_junta_rol", {
	usuarioId: integer("usuario_id").notNull(),
	juntaId: integer("junta_id").notNull(),
	rolId: integer("rol_id").notNull(),
	activo: boolean().default(true).notNull(),
}, (table) => [
	index("ix_usuario_junta_rol_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "usuario_junta_rol_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.rolId],
			foreignColumns: [roles.rolId],
			name: "usuario_junta_rol_rol_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "usuario_junta_rol_usuario_id_fkey"
		}),
	primaryKey({ columns: [table.juntaId, table.rolId, table.usuarioId], name: "usuario_junta_rol_pkey"}),
]);
