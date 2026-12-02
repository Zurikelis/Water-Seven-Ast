import { pgTable, customType, index, foreignKey, unique, check, bigint, uuid, varchar, timestamp, uniqueIndex, integer, numeric, date, boolean, jsonb, smallint, text, time, inet, char, primaryKey, pgView } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });



export const authRefreshTokens = pgTable("auth_refresh_tokens", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	refreshId: bigint("refresh_id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "auth_refresh_tokens_refresh_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	sesionId: uuid("sesion_id").notNull(),
	tokenHash: varchar("token_hash", { length: 64 }).notNull(),
	creadoEn: timestamp("creado_en", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	expiraEn: timestamp("expira_en", { withTimezone: true, mode: 'string' }).notNull(),
	consumidoEn: timestamp("consumido_en", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("ix_auth_refresh_expira").using("btree", sql.raw("expira_en")),
	index("ix_auth_refresh_sesion").using("btree", sql.raw("sesion_id")),
	foreignKey({
			columns: [table.sesionId],
			foreignColumns: [authSesiones.sesionId],
			name: "auth_refresh_tokens_sesion_id_fkey"
		}).onDelete("cascade"),
	unique("auth_refresh_tokens_token_hash_key").on(table.tokenHash),
	check("ck_auth_refresh_vigencia", sql`expira_en > creado_en`),
]);

export const cuentasBancarias = pgTable("cuentas_bancarias", {
	cuentaId: integer("cuenta_id").primaryKey().generatedAlwaysAsIdentity({ name: "cuentas_bancarias_cuenta_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	banco: varchar({ length: 80 }),
	numeroCuenta: varchar("numero_cuenta", { length: 30 }),
	tipo: varchar({ length: 10 }).notNull(),
	alias: varchar({ length: 60 }),
	estado: varchar({ length: 10 }).default('activo').notNull(),
	saldoInicial: numeric("saldo_inicial", { precision: 14, scale:  2 }).default('0').notNull(),
	fechaApertura: date("fecha_apertura"),
	fechaCierre: date("fecha_cierre"),
}, (table) => [
	uniqueIndex("ux_cuenta_junta_banco_numero").using("btree", sql.raw("junta_id"), sql.raw("banco"), sql.raw("numero_cuenta")).where(sql.raw("((banco IS NOT NULL) AND (numero_cuenta IS NOT NULL))")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "cuentas_bancarias_junta_id_fkey"
		}),
	unique("uq_cuentas_id_junta").on(table.cuentaId, table.juntaId),
	check("ck_cuentas_bancarias_fechas", sql`(fecha_cierre IS NULL) OR (fecha_apertura IS NULL) OR (fecha_cierre >= fecha_apertura)`),
	check("cuentas_bancarias_check", sql`((tipo)::text = 'caja'::text) OR ((banco IS NOT NULL) AND (numero_cuenta IS NOT NULL))`),
	check("cuentas_bancarias_estado_check", sql`(estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])`),
	check("cuentas_bancarias_tipo_check", sql`(tipo)::text = ANY ((ARRAY['ahorro'::character varying, 'corriente'::character varying, 'caja'::character varying])::text[])`),
]);

export const tiposTarifa = pgTable("tipos_tarifa", {
	tipoTarifaId: integer("tipo_tarifa_id").primaryKey().generatedAlwaysAsIdentity({ name: "tipos_tarifa_tipo_tarifa_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	codigo: varchar({ length: 30 }).notNull(),
	nombre: varchar({ length: 60 }).notNull(),
	descripcion: varchar({ length: 200 }),
	estado: varchar({ length: 10 }).default('activo').notNull(),
	requiereTerceraEdad: boolean("requiere_tercera_edad").default(false).notNull(),
	requiereCisterna: boolean("requiere_cisterna").default(false).notNull(),
}, (table) => [
	uniqueIndex("ux_tipos_tarifa_combinacion").using("btree", sql.raw("junta_id"), sql.raw("requiere_tercera_edad"), sql.raw("requiere_cisterna")).where(sql.raw("((estado)::text = 'activo'::text)")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "tipos_tarifa_junta_id_fkey"
		}),
	unique("uq_tipos_tarifa_junta_codigo").on(table.codigo, table.juntaId),
	unique("uq_tipos_tarifa_junta_nombre").on(table.juntaId, table.nombre),
	unique("uq_tipos_tarifa_id_junta").on(table.juntaId, table.tipoTarifaId),
	check("tipos_tarifa_estado_check", sql`(estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])`),
]);

export const abonados = pgTable("abonados", {
	abonadoId: integer("abonado_id").primaryKey().generatedAlwaysAsIdentity({ name: "abonados_abonado_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	tipoTarifaId: integer("tipo_tarifa_id").notNull(),
	primerNombre: varchar("primer_nombre", { length: 150 }).notNull(),
	segundoNombre: varchar("segundo_nombre", { length: 150 }),
	primerApellido: varchar("primer_apellido", { length: 150 }).notNull(),
	segundoApellido: varchar("segundo_apellido", { length: 150 }),
	dni: varchar({ length: 15 }).notNull(),
	telefono: varchar({ length: 20 }),
	correo: varchar({ length: 120 }).notNull(),
	estado: varchar({ length: 10 }).default('activo').notNull(),
	fechaRegistro: timestamp("fecha_registro", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	fechaNacimiento: date("fecha_nacimiento"),
}, (table) => [
	index("ix_abonados_tarifa").using("btree", sql.raw("tipo_tarifa_id")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "abonados_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.tipoTarifaId, table.juntaId],
			foreignColumns: [tiposTarifa.tipoTarifaId, tiposTarifa.juntaId],
			name: "fk_abonados_tipo_tarifa"
		}),
	unique("uq_abonados_junta_dni").on(table.dni, table.juntaId),
	unique("uq_abonados_id_junta").on(table.abonadoId, table.juntaId),
	check("abonados_estado_check", sql`(estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])`),
	check("ck_abonados_dni_formato", sql`(dni IS NULL) OR ((dni)::text ~ '^[0-9]{13}$'::text)`),
]);

export const conexiones = pgTable("conexiones", {
	conexionId: integer("conexion_id").primaryKey().generatedAlwaysAsIdentity({ name: "conexiones_conexion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	sectorId: integer("sector_id").notNull(),
	calleId: integer("calle_id"),
	abonadoId: integer("abonado_id").notNull(),
	codigo: varchar({ length: 10 }).notNull(),
	direccion: varchar({ length: 200 }).notNull(),
	estado: varchar({ length: 15 }).default('solicitada').notNull(),
	fechaSolicitud: date("fecha_solicitud").default(sql`CURRENT_DATE`).notNull(),
	fechaAlta: date("fecha_alta"),
	requisitosCompletos: boolean("requisitos_completos").default(false).notNull(),
	observaciones: varchar({ length: 300 }),
	tieneCisterna: boolean("tiene_cisterna").default(false).notNull(),
	tipoTarifaId: integer("tipo_tarifa_id"),
	bloque: varchar({ length: 30 }),
	numeroCasa: varchar("numero_casa", { length: 20 }),
}, (table) => [
	index("ix_conexiones_abonado").using("btree", sql.raw("abonado_id")),
	index("ix_conexiones_calle").using("btree", sql.raw("calle_id")),
	index("ix_conexiones_junta_estado").using("btree", sql.raw("junta_id"), sql.raw("estado")),
	index("ix_conexiones_sector").using("btree", sql.raw("sector_id")),
	index("ix_conexiones_tarifa").using("btree", sql.raw("tipo_tarifa_id")).where(sql.raw("(tipo_tarifa_id IS NOT NULL)")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "conexiones_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.abonadoId, table.juntaId],
			foreignColumns: [abonados.abonadoId, abonados.juntaId],
			name: "fk_conexiones_abonados"
		}),
	foreignKey({
			columns: [table.calleId, table.sectorId],
			foreignColumns: [calles.calleId, calles.sectorId],
			name: "fk_conexiones_calles"
		}),
	foreignKey({
			columns: [table.sectorId, table.juntaId],
			foreignColumns: [sectores.sectorId, sectores.juntaId],
			name: "fk_conexiones_sectores"
		}),
	foreignKey({
			columns: [table.tipoTarifaId, table.juntaId],
			foreignColumns: [tiposTarifa.tipoTarifaId, tiposTarifa.juntaId],
			name: "fk_conexiones_tipo_tarifa"
		}),
	unique("uq_conexiones_junta_codigo").on(table.codigo, table.juntaId),
	unique("uq_conexiones_id_junta").on(table.conexionId, table.juntaId),
	check("ck_conexiones_alta_requerida", sql`((estado)::text <> ALL ((ARRAY['activa'::character varying, 'suspendida'::character varying])::text[])) OR (fecha_alta IS NOT NULL)`),
	check("ck_conexiones_fechas", sql`(fecha_alta IS NULL) OR (fecha_alta >= fecha_solicitud)`),
	check("conexiones_estado_check", sql`(estado)::text = ANY ((ARRAY['solicitada'::character varying, 'activa'::character varying, 'suspendida'::character varying, 'cancelada'::character varying])::text[])`),
]);

export const interrupciones = pgTable("interrupciones", {
	interrupcionId: integer("interrupcion_id").primaryKey().generatedAlwaysAsIdentity({ name: "interrupciones_interrupcion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	calleId: integer("calle_id").notNull(),
	motivo: varchar({ length: 250 }).notNull(),
	programada: boolean().default(true).notNull(),
	fechaInicio: timestamp("fecha_inicio", { withTimezone: true, mode: 'string' }).notNull(),
	fechaFin: timestamp("fecha_fin", { withTimezone: true, mode: 'string' }),
	notificada: boolean().default(false).notNull(),
	medioNotificacion: varchar("medio_notificacion", { length: 80 }),
	usuarioId: integer("usuario_id").notNull(),
}, (table) => [
	index("ix_interrupciones_calle").using("btree", sql.raw("calle_id")),
	index("ix_interrupciones_usuario_id").using("btree", sql.raw("usuario_id")),
	foreignKey({
			columns: [table.calleId],
			foreignColumns: [calles.calleId],
			name: "interrupciones_calle_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "interrupciones_usuario_id_fkey"
		}),
	check("ck_interrupciones_fechas", sql`(fecha_fin IS NULL) OR (fecha_fin > fecha_inicio)`),
]);

export const reclamos = pgTable("reclamos", {
	reclamoId: integer("reclamo_id").primaryKey().generatedAlwaysAsIdentity({ name: "reclamos_reclamo_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	conexionId: integer("conexion_id"),
	tipo: varchar({ length: 500 }).notNull(),
	descripcion: varchar({ length: 500 }).notNull(),
	estado: varchar({ length: 12 }).default('abierto').notNull(),
	fecha: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	respuesta: varchar({ length: 500 }),
	fechaRespuesta: timestamp("fecha_respuesta", { withTimezone: true, mode: 'string' }),
	foto: bytea("foto"),
	usuarioId: integer("usuario_id").notNull(),
	respondidoPor: integer("respondido_por"),
	juntaId: integer("junta_id").notNull(),
	categoria: varchar({ length: 10 }).default('reclamo').notNull(),
	datosFormulario: jsonb("datos_formulario").default({}).notNull(),
}, (table) => [
	index("ix_reclamos_conexion_estado").using("btree", sql.raw("conexion_id"), sql.raw("estado")),
	index("ix_reclamos_junta_estado").using("btree", sql.raw("junta_id"), sql.raw("estado")),
	index("ix_reclamos_respondido_por").using("btree", sql.raw("respondido_por")),
	index("ix_reclamos_usuario_id").using("btree", sql.raw("usuario_id")),
	foreignKey({
			columns: [table.conexionId, table.juntaId],
			foreignColumns: [conexiones.conexionId, conexiones.juntaId],
			name: "fk_reclamos_conexion_junta"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "fk_reclamos_junta"
		}),
	foreignKey({
			columns: [table.respondidoPor],
			foreignColumns: [usuarios.usuarioId],
			name: "reclamos_respondido_por_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "reclamos_usuario_id_fkey"
		}),
	check("ck_reclamos_categoria", sql`(categoria)::text = ANY ((ARRAY['reclamo'::character varying, 'solicitud'::character varying, 'consulta'::character varying])::text[])`),
	check("ck_reclamos_resuelto_con_respuesta", sql`((estado)::text <> 'resuelto'::text) OR (respuesta IS NOT NULL) OR (fecha_respuesta IS NOT NULL)`),
	check("reclamos_check", sql`(fecha_respuesta IS NULL) OR (fecha_respuesta >= fecha)`),
	check("reclamos_estado_check", sql`(estado)::text = ANY ((ARRAY['abierto'::character varying, 'en_proceso'::character varying, 'resuelto'::character varying, 'rechazado'::character varying])::text[])`),
	check("reclamos_tipo_check", sql`(tipo)::text = ANY (ARRAY[('fuga'::character varying)::text, ('sin_agua'::character varying)::text, ('calidad'::character varying)::text, ('cobro'::character varying)::text, ('derrame'::character varying)::text, ('valvula'::character varying)::text, ('distribucion'::character varying)::text, ('otro'::character varying)::text])`),
]);

export const importacionAbonados = pgTable("importacion_abonados", {
	importacionId: integer("importacion_id").primaryKey().generatedAlwaysAsIdentity({ name: "importacion_abonados_importacion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	lote: varchar({ length: 40 }).notNull(),
	juntaId: integer("junta_id").notNull(),
	fila: integer().notNull(),
	codigo: varchar({ length: 10 }),
	nombreCompleto: varchar("nombre_completo", { length: 200 }),
	dni: varchar({ length: 20 }),
	telefono: varchar({ length: 20 }),
	correo: varchar({ length: 120 }),
	calle: varchar({ length: 80 }),
	mesesAdeudados: smallint("meses_adeudados").default(0).notNull(),
	estado: varchar({ length: 10 }).default('pendiente').notNull(),
	errores: text(),
	revisarNombre: boolean("revisar_nombre").default(false).notNull(),
	abonadoId: integer("abonado_id"),
	conexionId: integer("conexion_id"),
	creadoEn: timestamp("creado_en", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ix_importacion_abonados_junta_id").using("btree", sql.raw("junta_id")),
	index("ix_importacion_lote").using("btree", sql.raw("lote"), sql.raw("junta_id"), sql.raw("estado")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "importacion_abonados_junta_id_fkey"
		}),
	unique("uq_importacion_lote_fila").on(table.fila, table.juntaId, table.lote),
	check("importacion_abonados_estado_check", sql`(estado)::text = ANY ((ARRAY['pendiente'::character varying, 'validada'::character varying, 'rechazada'::character varying, 'importada'::character varying])::text[])`),
]);

export const conciliaciones = pgTable("conciliaciones", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	conciliacionId: bigint("conciliacion_id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "conciliaciones_conciliacion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	cuentaId: integer("cuenta_id"),
	banco: varchar({ length: 80 }),
	cuenta: varchar({ length: 60 }),
	fechaDesde: date("fecha_desde").notNull(),
	fechaHasta: date("fecha_hasta").notNull(),
	saldoInicial: numeric("saldo_inicial", { precision: 14, scale:  2 }).default('0').notNull(),
	totalDebe: numeric("total_debe", { precision: 14, scale:  2 }).default('0').notNull(),
	totalHaber: numeric("total_haber", { precision: 14, scale:  2 }).default('0').notNull(),
	saldoFinal: numeric("saldo_final", { precision: 14, scale:  2 }).default('0').notNull(),
	generadoPor: integer("generado_por").notNull(),
	generadoEn: timestamp("generado_en", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ix_conciliaciones_junta_periodo").using("btree", sql.raw("junta_id"), sql.raw("fecha_desde"), sql.raw("fecha_hasta")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "conciliaciones_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.cuentaId, table.juntaId],
			foreignColumns: [cuentasBancarias.cuentaId, cuentasBancarias.juntaId],
			name: "fk_conciliaciones_cuenta"
		}),
	foreignKey({
			columns: [table.generadoPor, table.juntaId],
			foreignColumns: [usuarios.usuarioId, usuarios.juntaId],
			name: "fk_conciliaciones_generado_por"
		}),
	unique("uq_conciliaciones_id_junta").on(table.conciliacionId, table.juntaId),
	check("ck_conciliaciones_fechas", sql`fecha_hasta >= fecha_desde`),
	check("ck_conciliaciones_totales", sql`(total_debe >= (0)::numeric) AND (total_haber >= (0)::numeric) AND (saldo_final = (total_debe - total_haber))`),
]);

export const conciliacionesDetalle = pgTable("conciliaciones_detalle", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	detalleId: bigint("detalle_id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "conciliaciones_detalle_detalle_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	conciliacionId: bigint("conciliacion_id", { mode: "number" }).notNull(),
	juntaId: integer("junta_id").notNull(),
	linea: integer().notNull(),
	tipoLinea: varchar("tipo_linea", { length: 15 }).notNull(),
	cuentaId: integer("cuenta_id").notNull(),
	banco: varchar({ length: 80 }).notNull(),
	cuenta: varchar({ length: 60 }).notNull(),
	fecha: date().notNull(),
	concepto: varchar({ length: 250 }).notNull(),
	debe: numeric({ precision: 14, scale:  2 }).default('0').notNull(),
	haber: numeric({ precision: 14, scale:  2 }).default('0').notNull(),
	saldo: numeric({ precision: 14, scale:  2 }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	movimientoId: bigint("movimiento_id", { mode: "number" }),
	categoriaId: integer("categoria_id"),
}, (table) => [
	index("ix_conciliaciones_detalle_cuenta_inicial").using("btree", sql.raw("cuenta_id"), sql.raw("conciliacion_id")).where(sql.raw("((tipo_linea)::text = 'saldo_inicial'::text)")),
	index("ix_conciliaciones_detalle_movimiento").using("btree", sql.raw("conciliacion_id"), sql.raw("movimiento_id")),
	foreignKey({
			columns: [table.conciliacionId, table.juntaId],
			foreignColumns: [conciliaciones.conciliacionId, conciliaciones.juntaId],
			name: "fk_conciliaciones_detalle_cabecera"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.categoriaId],
			foreignColumns: [categoriasFinancieras.categoriaId],
			name: "fk_conciliaciones_detalle_categoria"
		}),
	foreignKey({
			columns: [table.cuentaId, table.juntaId],
			foreignColumns: [cuentasBancarias.cuentaId, cuentasBancarias.juntaId],
			name: "fk_conciliaciones_detalle_cuenta"
		}),
	foreignKey({
			columns: [table.movimientoId],
			foreignColumns: [movimientos.movimientoId],
			name: "fk_conciliaciones_detalle_movimiento"
		}),
	unique("uq_conciliaciones_detalle_linea").on(table.conciliacionId, table.linea),
	check("ck_conciliaciones_detalle_linea", sql`(((tipo_linea)::text = 'saldo_inicial'::text) AND (movimiento_id IS NULL) AND (categoria_id IS NULL) AND ((debe - haber) = saldo) AND ((debe = (0)::numeric) OR (haber = (0)::numeric))) OR (((tipo_linea)::text = 'movimiento'::text) AND (movimiento_id IS NOT NULL) AND (categoria_id IS NOT NULL) AND (((debe > (0)::numeric) AND (haber = (0)::numeric)) OR ((debe = (0)::numeric) AND (haber > (0)::numeric))))`),
	check("ck_conciliaciones_detalle_montos", sql`(debe >= (0)::numeric) AND (haber >= (0)::numeric)`),
	check("ck_conciliaciones_detalle_tipo", sql`(tipo_linea)::text = ANY (ARRAY[('saldo_inicial'::character varying)::text, ('movimiento'::character varying)::text])`),
]);

export const sectores = pgTable("sectores", {
	sectorId: integer("sector_id").primaryKey().generatedAlwaysAsIdentity({ name: "sectores_sector_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	nombre: varchar({ length: 80 }).notNull(),
	estado: varchar({ length: 10 }).default('activo').notNull(),
}, (table) => [
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "sectores_junta_id_fkey"
		}),
	unique("uq_sectores_junta_nombre").on(table.juntaId, table.nombre),
	unique("uq_sectores_id_junta").on(table.juntaId, table.sectorId),
	check("sectores_estado_check", sql`(estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])`),
]);

export const roles = pgTable("roles", {
	rolId: integer("rol_id").primaryKey().generatedAlwaysAsIdentity({ name: "roles_rol_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	codigo: varchar({ length: 30 }).notNull(),
	nombre: varchar({ length: 60 }).notNull(),
	descripcion: varchar({ length: 200 }),
	estado: varchar({ length: 10 }).default('activo').notNull(),
}, (table) => [
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "roles_junta_id_fkey"
		}),
	unique("uq_roles_id_junta").on(table.juntaId, table.rolId),
	unique("uq_roles_junta_codigo").on(table.codigo, table.juntaId),
	check("roles_estado_check", sql`(estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])`),
]);

export const calles = pgTable("calles", {
	calleId: integer("calle_id").primaryKey().generatedAlwaysAsIdentity({ name: "calles_calle_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	sectorId: integer("sector_id").notNull(),
	nombre: varchar({ length: 80 }).notNull(),
	estado: varchar({ length: 10 }).default('activo').notNull(),
}, (table) => [
	index("ix_calles_sector").using("btree", sql.raw("sector_id")),
	foreignKey({
			columns: [table.sectorId],
			foreignColumns: [sectores.sectorId],
			name: "calles_sector_id_fkey"
		}),
	unique("uq_calles_sector_nombre").on(table.nombre, table.sectorId),
	unique("uq_calles_id_sector").on(table.calleId, table.sectorId),
	check("calles_estado_check", sql`(estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])`),
]);

export const usuariosRoles = pgTable("usuarios_roles", {
	usuarioRolId: integer("usuario_rol_id").primaryKey().generatedAlwaysAsIdentity({ name: "usuarios_roles_usuario_rol_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	usuarioId: integer("usuario_id").notNull(),
	rolId: integer("rol_id").notNull(),
	juntaId: integer("junta_id").notNull(),
}, (table) => [
	index("ix_usuarios_roles_rol").using("btree", sql.raw("rol_id")),
	foreignKey({
			columns: [table.rolId, table.juntaId],
			foreignColumns: [roles.rolId, roles.juntaId],
			name: "fk_usuarios_roles_rol_junta"
		}),
	foreignKey({
			columns: [table.usuarioId, table.juntaId],
			foreignColumns: [usuarios.usuarioId, usuarios.juntaId],
			name: "fk_usuarios_roles_usuario_junta"
		}),
	unique("uq_usuarios_roles").on(table.rolId, table.usuarioId),
]);

export const suspensiones = pgTable("suspensiones", {
	suspensionId: integer("suspension_id").primaryKey().generatedAlwaysAsIdentity({ name: "suspensiones_suspension_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	conexionId: integer("conexion_id").notNull(),
	fechaSuspension: date("fecha_suspension").default(sql`CURRENT_DATE`).notNull(),
	motivo: varchar({ length: 200 }).notNull(),
	mesesAdeudados: smallint("meses_adeudados"),
	fechaReconexion: date("fecha_reconexion"),
	usuarioId: integer("usuario_id").notNull(),
	usuarioReconexionId: integer("usuario_reconexion_id"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cargoReconexionId: bigint("cargo_reconexion_id", { mode: "number" }),
}, (table) => [
	index("ix_suspensiones_cargo_reconexion_id").using("btree", sql.raw("cargo_reconexion_id")),
	index("ix_suspensiones_conexion").using("btree", sql.raw("conexion_id")),
	index("ix_suspensiones_usuario_id").using("btree", sql.raw("usuario_id")),
	index("ix_suspensiones_usuario_reconexion_id").using("btree", sql.raw("usuario_reconexion_id")),
	uniqueIndex("ux_suspension_abierta").using("btree", sql.raw("conexion_id")).where(sql.raw("(fecha_reconexion IS NULL)")),
	foreignKey({
			columns: [table.cargoReconexionId, table.conexionId],
			foreignColumns: [cargos.cargoId, cargos.conexionId],
			name: "fk_suspensiones_cargo_reconexion"
		}),
	foreignKey({
			columns: [table.conexionId],
			foreignColumns: [conexiones.conexionId],
			name: "suspensiones_conexion_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "suspensiones_usuario_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioReconexionId],
			foreignColumns: [usuarios.usuarioId],
			name: "suspensiones_usuario_reconexion_id_fkey"
		}),
	check("ck_suspensiones_fechas", sql`(fecha_reconexion IS NULL) OR (fecha_reconexion >= fecha_suspension)`),
	check("suspensiones_meses_adeudados_check", sql`(meses_adeudados IS NULL) OR (meses_adeudados >= 0)`),
]);

export const saldosBancarios = pgTable("saldos_bancarios", {
	saldoId: integer("saldo_id").primaryKey().generatedAlwaysAsIdentity({ name: "saldos_bancarios_saldo_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	cuentaId: integer("cuenta_id").notNull(),
	fechaCorte: date("fecha_corte").notNull(),
	saldo: numeric({ precision: 14, scale:  2 }).notNull(),
	usuarioId: integer("usuario_id").notNull(),
}, (table) => [
	index("ix_saldos_bancarios_usuario_id").using("btree", sql.raw("usuario_id")),
	index("ix_saldos_cuenta_fecha").using("btree", sql.raw("cuenta_id"), sql.raw("fecha_corte")),
	foreignKey({
			columns: [table.cuentaId],
			foreignColumns: [cuentasBancarias.cuentaId],
			name: "saldos_bancarios_cuenta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "saldos_bancarios_usuario_id_fkey"
		}),
	unique("saldos_bancarios_cuenta_id_fecha_corte_key").on(table.cuentaId, table.fechaCorte),
]);

export const cargos = pgTable("cargos", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cargoId: bigint("cargo_id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "cargos_cargo_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	conexionId: integer("conexion_id").notNull(),
	tipo: varchar({ length: 25 }).notNull(),
	periodo: date(),
	descripcion: varchar({ length: 200 }),
	monto: numeric({ precision: 12, scale:  2 }).notNull(),
	fechaEmision: date("fecha_emision").default(sql`CURRENT_DATE`).notNull(),
	fechaVencimiento: date("fecha_vencimiento").notNull(),
	estado: varchar({ length: 10 }).default('pendiente').notNull(),
	usuarioId: integer("usuario_id").notNull(),
	tarifaId: integer("tarifa_id"),
	anuladoPor: integer("anulado_por"),
	anuladoEn: timestamp("anulado_en", { withTimezone: true, mode: 'string' }),
	motivoAnulacion: varchar("motivo_anulacion", { length: 200 }),
}, (table) => [
	index("ix_cargos_anulado_por").using("btree", sql.raw("anulado_por")),
	index("ix_cargos_conexion_estado_venc").using("btree", sql.raw("conexion_id"), sql.raw("estado"), sql.raw("fecha_vencimiento")),
	index("ix_cargos_junta_vencimiento").using("btree", sql.raw("junta_id"), sql.raw("fecha_vencimiento")),
	index("ix_cargos_tarifa").using("btree", sql.raw("tarifa_id")),
	index("ix_cargos_usuario_id").using("btree", sql.raw("usuario_id")),
	uniqueIndex("ux_cargo_mensualidad").using("btree", sql.raw("conexion_id"), sql.raw("periodo")).where(sql.raw("(((tipo)::text = 'mensualidad'::text) AND ((estado)::text <> 'anulado'::text))")),
	uniqueIndex("ux_cargo_pegue").using("btree", sql.raw("conexion_id")).where(sql.raw("(((tipo)::text = 'pegue'::text) AND ((estado)::text <> 'anulado'::text))")),
	foreignKey({
			columns: [table.anuladoPor],
			foreignColumns: [usuarios.usuarioId],
			name: "cargos_anulado_por_fkey"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "cargos_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.tarifaId],
			foreignColumns: [tarifas.tarifaId],
			name: "cargos_tarifa_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "cargos_usuario_id_fkey"
		}),
	foreignKey({
			columns: [table.conexionId, table.juntaId],
			foreignColumns: [conexiones.conexionId, conexiones.juntaId],
			name: "fk_cargo_conexion"
		}),
	unique("cargos_cargo_id_conexion_id_key").on(table.cargoId, table.conexionId),
	check("cargos_check", sql`fecha_vencimiento >= fecha_emision`),
	check("cargos_check1", sql`((tipo)::text <> 'mensualidad'::text) OR (periodo IS NOT NULL)`),
	check("cargos_estado_check", sql`(estado)::text = ANY ((ARRAY['pendiente'::character varying, 'parcial'::character varying, 'pagado'::character varying, 'anulado'::character varying])::text[])`),
	check("cargos_monto_check", sql`monto > (0)::numeric`),
	check("cargos_tipo_check", sql`(tipo)::text = ANY ((ARRAY['mensualidad'::character varying, 'reconexion'::character varying, 'pegue'::character varying, 'multa'::character varying])::text[])`),
	check("ck_cargos_periodo_dia1", sql`(periodo IS NULL) OR (EXTRACT(day FROM periodo) = (1)::numeric)`),
	check("ck_cargos_periodo_solo_mensual", sql`((tipo)::text = 'mensualidad'::text) OR (periodo IS NULL)`),
]);

export const usuarios = pgTable("usuarios", {
	usuarioId: integer("usuario_id").primaryKey().generatedAlwaysAsIdentity({ name: "usuarios_usuario_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	usuario: varchar({ length: 50 }).notNull(),
	juntaId: integer("junta_id").notNull(),
	correo: varchar({ length: 120 }).notNull(),
	contrasenaHash: varchar("contrasena_hash", { length: 255 }).notNull(),
	primerNombre: varchar("primer_nombre", { length: 150 }).notNull(),
	segundoNombre: varchar("segundo_nombre", { length: 150 }),
	primerApellido: varchar("primer_apellido", { length: 150 }).notNull(),
	segundoApellido: varchar("segundo_apellido", { length: 150 }),
	estado: varchar({ length: 10 }).default('activo').notNull(),
	debeCambiarPassword: boolean("debe_cambiar_password").default(true).notNull(),
	ultimoAcceso: timestamp("ultimo_acceso", { withTimezone: true, mode: 'string' }),
	fechaCreacion: timestamp("fecha_creacion", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	authVersion: integer("auth_version").default(1).notNull(),
	dni: varchar({ length: 13 }).notNull(),
}, (table) => [
	index("ix_usuarios_junta").using("btree", sql.raw("junta_id")),
	uniqueIndex("ux_usuarios_correo_norm").using("btree", sql.raw("lower(btrim((correo)::text))")),
	uniqueIndex("ux_usuarios_dni").using("btree", sql.raw("dni")),
	uniqueIndex("ux_usuarios_usuario_norm").using("btree", sql.raw("lower(btrim((usuario)::text))")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "usuarios_junta_id_fkey"
		}),
	unique("usuarios_usuario_key").on(table.usuario),
	unique("usuarios_correo_key").on(table.correo),
	unique("uq_usuarios_id_junta").on(table.juntaId, table.usuarioId),
	check("ck_usuarios_dni_formato", sql`(dni)::text ~ '^[0-9]{13}$'::text`),
	check("usuarios_estado_check", sql`(estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])`),
]);

export const pagoDetalle = pgTable("pago_detalle", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	pagoDetalleId: bigint("pago_detalle_id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "pago_detalle_pago_detalle_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	pagoId: bigint("pago_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cargoId: bigint("cargo_id", { mode: "number" }).notNull(),
	conexionId: integer("conexion_id").notNull(),
	montoAplicado: numeric("monto_aplicado", { precision: 12, scale:  2 }).notNull(),
}, (table) => [
	index("ix_pago_detalle_cargo").using("btree", sql.raw("cargo_id")),
	foreignKey({
			columns: [table.cargoId, table.conexionId],
			foreignColumns: [cargos.cargoId, cargos.conexionId],
			name: "fk_detalle_cargo"
		}),
	foreignKey({
			columns: [table.pagoId, table.conexionId],
			foreignColumns: [pagos.pagoId, pagos.conexionId],
			name: "fk_detalle_pago"
		}),
	unique("pago_detalle_pago_id_cargo_id_key").on(table.cargoId, table.pagoId),
	check("pago_detalle_monto_aplicado_check", sql`monto_aplicado > (0)::numeric`),
]);

export const categoriasFinancieras = pgTable("categorias_financieras", {
	categoriaId: integer("categoria_id").primaryKey().generatedAlwaysAsIdentity({ name: "categorias_financieras_categoria_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	nombre: varchar({ length: 80 }).notNull(),
	tipo: varchar({ length: 7 }).notNull(),
	estado: varchar({ length: 10 }).default('activo').notNull(),
}, (table) => [
	unique("categorias_financieras_nombre_tipo_key").on(table.nombre, table.tipo),
	check("categorias_financieras_estado_check", sql`(estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])`),
	check("categorias_financieras_tipo_check", sql`(tipo)::text = ANY ((ARRAY['ingreso'::character varying, 'egreso'::character varying])::text[])`),
]);

export const mantenimientos = pgTable("mantenimientos", {
	mantenimientoId: integer("mantenimiento_id").primaryKey().generatedAlwaysAsIdentity({ name: "mantenimientos_mantenimiento_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	sectorId: integer("sector_id"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	movimientoId: bigint("movimiento_id", { mode: "number" }),
	titulo: varchar({ length: 150 }).notNull(),
	descripcion: varchar({ length: 500 }),
	tipo: varchar({ length: 10 }).notNull(),
	fechaReporte: date("fecha_reporte").default(sql`CURRENT_DATE`).notNull(),
	fechaResolucion: date("fecha_resolucion"),
	estado: varchar({ length: 12 }).default('pendiente').notNull(),
	costo: numeric({ precision: 12, scale:  2 }).default('0').notNull(),
	responsable: varchar({ length: 100 }),
	foto: bytea("foto"),
	usuarioId: integer("usuario_id").notNull(),
}, (table) => [
	index("ix_mantenimientos_junta").using("btree", sql.raw("junta_id"), sql.raw("estado")),
	index("ix_mantenimientos_movimiento").using("btree", sql.raw("movimiento_id")),
	index("ix_mantenimientos_sector_id").using("btree", sql.raw("sector_id")),
	index("ix_mantenimientos_usuario_id").using("btree", sql.raw("usuario_id")),
	foreignKey({
			columns: [table.sectorId, table.juntaId],
			foreignColumns: [sectores.sectorId, sectores.juntaId],
			name: "fk_mantenimiento_sector"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "mantenimientos_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.movimientoId],
			foreignColumns: [movimientos.movimientoId],
			name: "mantenimientos_movimiento_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "mantenimientos_usuario_id_fkey"
		}),
	check("mantenimientos_check", sql`(fecha_resolucion IS NULL) OR (fecha_resolucion >= fecha_reporte)`),
	check("mantenimientos_costo_check", sql`costo >= (0)::numeric`),
	check("mantenimientos_estado_check", sql`(estado)::text = ANY ((ARRAY['pendiente'::character varying, 'en_proceso'::character varying, 'resuelto'::character varying, 'cancelado'::character varying])::text[])`),
	check("mantenimientos_tipo_check", sql`(tipo)::text = ANY ((ARRAY['preventivo'::character varying, 'correctivo'::character varying])::text[])`),
]);

export const authRecuperaciones = pgTable("auth_recuperaciones", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	recuperacionId: bigint("recuperacion_id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "auth_recuperaciones_recuperacion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	usuarioId: integer("usuario_id").notNull(),
	authVersion: integer("auth_version").notNull(),
	tokenHash: varchar("token_hash", { length: 64 }).notNull(),
	creadoEn: timestamp("creado_en", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	expiraEn: timestamp("expira_en", { withTimezone: true, mode: 'string' }).notNull(),
	usadoEn: timestamp("usado_en", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("ix_auth_recuperaciones_expira").using("btree", sql.raw("expira_en")),
	index("ix_auth_recuperaciones_usuario").using("btree", sql.raw("usuario_id")),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "auth_recuperaciones_usuario_id_fkey"
		}),
	unique("auth_recuperaciones_token_hash_key").on(table.tokenHash),
	check("ck_auth_recuperaciones_vigencia", sql`expira_en > creado_en`),
]);

export const authSesiones = pgTable("auth_sesiones", {
	sesionId: uuid("sesion_id").defaultRandom().primaryKey().notNull(),
	usuarioId: integer("usuario_id").notNull(),
	authVersion: integer("auth_version").notNull(),
	creadaEn: timestamp("creada_en", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	ultimoUso: timestamp("ultimo_uso", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	expiraEn: timestamp("expira_en", { withTimezone: true, mode: 'string' }).notNull(),
	revocadaEn: timestamp("revocada_en", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("ix_auth_sesiones_activas").using("btree", sql.raw("usuario_id")).where(sql.raw("(revocada_en IS NULL)")),
	index("ix_auth_sesiones_expira").using("btree", sql.raw("expira_en")),
	index("ix_auth_sesiones_usuario").using("btree", sql.raw("usuario_id")),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "auth_sesiones_usuario_id_fkey"
		}),
	check("ck_auth_sesiones_vigencia", sql`expira_en > creada_en`),
]);

export const iaConversaciones = pgTable("ia_conversaciones", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	conversacionId: bigint("conversacion_id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "ia_conversaciones_conversacion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	usuarioId: integer("usuario_id").notNull(),
	titulo: varchar({ length: 80 }).notNull(),
	creadaEn: timestamp("creada_en", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	actualizadaEn: timestamp("actualizada_en", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ix_ia_conversaciones_actualizada").using("btree", sql.raw("actualizada_en")),
	index("ix_ia_conversaciones_usuario").using("btree", sql.raw("usuario_id"), sql.raw("junta_id"), sql.raw("actualizada_en")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "ia_conversaciones_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "ia_conversaciones_usuario_id_fkey"
		}),
	check("ck_ia_conversaciones_titulo", sql`btrim((titulo)::text) <> ''::text`),
]);

export const iaMensajes = pgTable("ia_mensajes", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	mensajeId: bigint("mensaje_id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "ia_mensajes_mensaje_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	conversacionId: bigint("conversacion_id", { mode: "number" }).notNull(),
	rol: varchar({ length: 10 }).notNull(),
	texto: varchar({ length: 2000 }).notNull(),
	respuesta: jsonb(),
	creadoEn: timestamp("creado_en", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ix_ia_mensajes_conversacion").using("btree", sql.raw("conversacion_id"), sql.raw("mensaje_id")),
	foreignKey({
			columns: [table.conversacionId],
			foreignColumns: [iaConversaciones.conversacionId],
			name: "ia_mensajes_conversacion_id_fkey"
		}).onDelete("cascade"),
	check("ck_ia_mensajes_respuesta", sql`((rol)::text = 'usuario'::text) = (respuesta IS NULL)`),
	check("ck_ia_mensajes_rol", sql`(rol)::text = ANY ((ARRAY['usuario'::character varying, 'asistente'::character varying])::text[])`),
]);

export const bitacora = pgTable("bitacora", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	bitacoraId: bigint("bitacora_id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "bitacora_bitacora_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	juntaId: integer("junta_id"),
	usuarioId: integer("usuario_id"),
	accion: varchar({ length: 40 }).notNull(),
	tabla: varchar({ length: 60 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	registroId: bigint("registro_id", { mode: "number" }),
	detalle: jsonb(),
	ipOrigen: varchar("ip_origen", { length: 45 }),
	fecha: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ix_bitacora_junta_fecha").using("btree", sql.raw("junta_id"), sql.raw("fecha")),
	index("ix_bitacora_usuario_id").using("btree", sql.raw("usuario_id")),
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

export const mapeoCargoCategoria = pgTable("mapeo_cargo_categoria", {
	tipoCargo: varchar("tipo_cargo", { length: 25 }).primaryKey().notNull(),
	categoriaId: integer("categoria_id").notNull(),
}, (table) => [
	index("ix_mapeo_cargo_categoria_categoria_id").using("btree", sql.raw("categoria_id")),
	foreignKey({
			columns: [table.categoriaId],
			foreignColumns: [categoriasFinancieras.categoriaId],
			name: "mapeo_cargo_categoria_categoria_id_fkey"
		}),
	check("mapeo_cargo_categoria_tipo_cargo_check", sql`(tipo_cargo)::text = ANY ((ARRAY['mensualidad'::character varying, 'reconexion'::character varying, 'pegue'::character varying, 'multa'::character varying])::text[])`),
]);

export const distribucionProgramada = pgTable("distribucion_programada", {
	distribucionId: integer("distribucion_id").primaryKey().generatedAlwaysAsIdentity({ name: "distribucion_programada_distribucion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	sectorId: integer("sector_id").notNull(),
	fecha: date().notNull(),
	horaInicio: time("hora_inicio").notNull(),
	horaFin: time("hora_fin").notNull(),
	estado: varchar({ length: 12 }).default('programada').notNull(),
	inicioReal: timestamp("inicio_real", { withTimezone: true, mode: 'string' }),
	finReal: timestamp("fin_real", { withTimezone: true, mode: 'string' }),
	inicioMarcadoPor: integer("inicio_marcado_por"),
	finMarcadoPor: integer("fin_marcado_por"),
	observaciones: varchar({ length: 200 }),
}, (table) => [
	index("ix_distribucion_junta_fecha").using("btree", sql.raw("junta_id"), sql.raw("fecha")),
	index("ix_distribucion_programada_fin_marcado_por").using("btree", sql.raw("fin_marcado_por")),
	index("ix_distribucion_programada_inicio_marcado_por").using("btree", sql.raw("inicio_marcado_por")),
	index("ix_distribucion_sector_fecha").using("btree", sql.raw("sector_id"), sql.raw("fecha")),
	foreignKey({
			columns: [table.finMarcadoPor],
			foreignColumns: [usuarios.usuarioId],
			name: "distribucion_programada_fin_marcado_por_fkey"
		}),
	foreignKey({
			columns: [table.inicioMarcadoPor],
			foreignColumns: [usuarios.usuarioId],
			name: "distribucion_programada_inicio_marcado_por_fkey"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "distribucion_programada_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.sectorId, table.juntaId],
			foreignColumns: [sectores.sectorId, sectores.juntaId],
			name: "fk_distribucion_sector"
		}),
	unique("uq_distribucion_turno").on(table.fecha, table.horaInicio, table.sectorId),
	check("ck_distribucion_horas", sql`hora_fin > hora_inicio`),
	check("ck_distribucion_real", sql`(fin_real IS NULL) OR ((inicio_real IS NOT NULL) AND (fin_real >= inicio_real))`),
	check("distribucion_programada_estado_check", sql`(estado)::text = ANY ((ARRAY['programada'::character varying, 'en_curso'::character varying, 'completada'::character varying, 'cancelada'::character varying])::text[])`),
]);

export const pagos = pgTable("pagos", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	pagoId: bigint("pago_id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "pagos_pago_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	conexionId: integer("conexion_id").notNull(),
	numeroRecibo: varchar("numero_recibo", { length: 30 }).notNull(),
	fechaPago: date("fecha_pago").default(sql`CURRENT_DATE`).notNull(),
	total: numeric({ precision: 12, scale:  2 }).notNull(),
	metodo: varchar({ length: 15 }).notNull(),
	referenciaComprobante: varchar("referencia_comprobante", { length: 60 }),
	estado: varchar({ length: 10 }).default('registrado').notNull(),
	descripcion: varchar({ length: 200 }),
	usuarioId: integer("usuario_id").notNull(),
	fechaRegistro: timestamp("fecha_registro", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	juntaId: integer("junta_id").notNull(),
	serie: varchar({ length: 10 }).default('SIS').notNull(),
	cuentaId: integer("cuenta_id"),
	estadoVerificacion: varchar("estado_verificacion", { length: 12 }).default('no_requerida').notNull(),
	verificadoPor: integer("verificado_por"),
	verificadoEn: timestamp("verificado_en", { withTimezone: true, mode: 'string' }),
	anuladoPor: integer("anulado_por"),
	anuladoEn: timestamp("anulado_en", { withTimezone: true, mode: 'string' }),
	motivoAnulacion: varchar("motivo_anulacion", { length: 200 }),
	claveIdempotencia: uuid("clave_idempotencia"),
}, (table) => [
	index("ix_pagos_anulado_por").using("btree", sql.raw("anulado_por")),
	index("ix_pagos_conexion_fecha").using("btree", sql.raw("conexion_id"), sql.raw("fecha_pago")),
	index("ix_pagos_cuenta_id").using("btree", sql.raw("cuenta_id")),
	index("ix_pagos_usuario_id").using("btree", sql.raw("usuario_id")),
	index("ix_pagos_verificado_por").using("btree", sql.raw("verificado_por")),
	uniqueIndex("ux_pagos_junta_clave_idempotencia").using("btree", sql.raw("junta_id"), sql.raw("clave_idempotencia")).where(sql.raw("(clave_idempotencia IS NOT NULL)")),
	uniqueIndex("ux_pagos_recibo").using("btree", sql.raw("junta_id"), sql.raw("serie"), sql.raw("numero_recibo")),
	foreignKey({
			columns: [table.conexionId, table.juntaId],
			foreignColumns: [conexiones.conexionId, conexiones.juntaId],
			name: "fk_pagos_conexion_junta"
		}),
	foreignKey({
			columns: [table.cuentaId, table.juntaId],
			foreignColumns: [cuentasBancarias.cuentaId, cuentasBancarias.juntaId],
			name: "fk_pagos_cuenta_junta"
		}),
	foreignKey({
			columns: [table.anuladoPor],
			foreignColumns: [usuarios.usuarioId],
			name: "pagos_anulado_por_fkey"
		}),
	foreignKey({
			columns: [table.conexionId],
			foreignColumns: [conexiones.conexionId],
			name: "pagos_conexion_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "pagos_usuario_id_fkey"
		}),
	foreignKey({
			columns: [table.verificadoPor],
			foreignColumns: [usuarios.usuarioId],
			name: "pagos_verificado_por_fkey"
		}),
	unique("pagos_pago_id_conexion_id_key").on(table.conexionId, table.pagoId),
	check("ck_pagos_anulacion", sql`((estado)::text <> 'anulado'::text) OR ((anulado_en IS NOT NULL) AND (motivo_anulacion IS NOT NULL))`),
	check("ck_pagos_verificacion", sql`((estado_verificacion)::text = ANY ((ARRAY['no_requerida'::character varying, 'pendiente'::character varying, 'verificado'::character varying, 'rechazado'::character varying])::text[])) AND (((estado_verificacion)::text <> 'verificado'::text) OR ((verificado_por IS NOT NULL) AND (verificado_en IS NOT NULL)))`),
	check("pagos_check", sql`((metodo)::text = 'efectivo'::text) OR (referencia_comprobante IS NOT NULL)`),
	check("pagos_estado_check", sql`(estado)::text = ANY ((ARRAY['registrado'::character varying, 'anulado'::character varying])::text[])`),
	check("pagos_metodo_check", sql`(metodo)::text = ANY ((ARRAY['efectivo'::character varying, 'transferencia'::character varying, 'deposito'::character varying, 'cheque'::character varying])::text[])`),
	check("pagos_total_check", sql`total > (0)::numeric`),
]);

export const movimientos = pgTable("movimientos", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	movimientoId: bigint("movimiento_id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "movimientos_movimiento_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	categoriaId: integer("categoria_id").notNull(),
	cuentaId: integer("cuenta_id").notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	pagoId: bigint("pago_id", { mode: "number" }),
	fecha: date().default(sql`CURRENT_DATE`).notNull(),
	monto: numeric({ precision: 12, scale:  2 }).notNull(),
	descripcion: varchar({ length: 250 }).notNull(),
	comprobanteRef: varchar("comprobante_ref", { length: 60 }),
	estado: varchar({ length: 10 }).default('registrado').notNull(),
	usuarioId: integer("usuario_id").notNull(),
	fechaRegistro: timestamp("fecha_registro", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	anuladoPor: integer("anulado_por"),
	anuladoEn: timestamp("anulado_en", { withTimezone: true, mode: 'string' }),
	motivoAnulacion: varchar("motivo_anulacion", { length: 200 }),
	actualizadoEn: timestamp("actualizado_en", { withTimezone: true, mode: 'string' }),
}, (table) => [
	index("ix_movimientos_anulado_por").using("btree", sql.raw("anulado_por")),
	index("ix_movimientos_categoria").using("btree", sql.raw("categoria_id")),
	index("ix_movimientos_cuenta_fecha").using("btree", sql.raw("cuenta_id"), sql.raw("fecha")),
	index("ix_movimientos_usuario_id").using("btree", sql.raw("usuario_id")),
	uniqueIndex("ux_movimiento_pago_categoria").using("btree", sql.raw("pago_id"), sql.raw("categoria_id")).where(sql.raw("((pago_id IS NOT NULL) AND ((estado)::text = 'registrado'::text))")),
	foreignKey({
			columns: [table.anuladoPor],
			foreignColumns: [usuarios.usuarioId],
			name: "movimientos_anulado_por_fkey"
		}),
	foreignKey({
			columns: [table.categoriaId],
			foreignColumns: [categoriasFinancieras.categoriaId],
			name: "movimientos_categoria_id_fkey"
		}),
	foreignKey({
			columns: [table.cuentaId],
			foreignColumns: [cuentasBancarias.cuentaId],
			name: "movimientos_cuenta_id_fkey"
		}),
	foreignKey({
			columns: [table.pagoId],
			foreignColumns: [pagos.pagoId],
			name: "movimientos_pago_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "movimientos_usuario_id_fkey"
		}),
	check("movimientos_estado_check", sql`(estado)::text = ANY ((ARRAY['registrado'::character varying, 'anulado'::character varying])::text[])`),
	check("movimientos_monto_check", sql`monto > (0)::numeric`),
]);

export const juntas = pgTable("juntas", {
	juntaId: integer("junta_id").primaryKey().generatedAlwaysAsIdentity({ name: "juntas_junta_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	nombre: varchar({ length: 150 }).notNull(),
	direccion: varchar({ length: 250 }),
	personeriaJuridica: varchar("personeria_juridica", { length: 100 }),
	telefono: varchar({ length: 20 }),
	correo: varchar({ length: 120 }),
	logo: bytea("logo"),
	estado: varchar({ length: 10 }).default('activo').notNull(),
	fechaCreacion: timestamp("fecha_creacion", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	mesesSuspension: smallint("meses_suspension").default(3).notNull(),
	costoReconexion: numeric("costo_reconexion", { precision: 12, scale:  2 }).default('0').notNull(),
	costoPegue: numeric("costo_pegue", { precision: 12, scale:  2 }).default('0').notNull(),
	diaVencimientoMes: smallint("dia_vencimiento_mes").default(15).notNull(),
	etiquetaUbicacion: varchar("etiqueta_ubicacion", { length: 10 }).default('calle').notNull(),
	distribucionCicloDias: smallint("distribucion_ciclo_dias"),
	distribucionHorasTurno: numeric("distribucion_horas_turno", { precision: 4, scale:  2 }),
	distribucionFechaBase: date("distribucion_fecha_base"),
	distribucionHoraInicio: time("distribucion_hora_inicio").default('06:00:00').notNull(),
	edadTerceraEdad: smallint("edad_tercera_edad").default(60).notNull(),
}, (table) => [
	uniqueIndex("ux_juntas_nombre").using("btree", sql.raw("lower(regexp_replace(btrim((nombre)::text), '\\s+'::text, ' '::text, 'g'::text))")),
	check("ck_juntas_distribucion", sql`((distribucion_ciclo_dias IS NULL) OR ((distribucion_ciclo_dias >= 1) AND (distribucion_ciclo_dias <= 30))) AND ((distribucion_horas_turno IS NULL) OR ((distribucion_horas_turno > (0)::numeric) AND (distribucion_horas_turno <= (24)::numeric)))`),
	check("ck_juntas_edad_tercera_edad", sql`(edad_tercera_edad >= 50) AND (edad_tercera_edad <= 90)`),
	check("ck_juntas_etiqueta_ubicacion", sql`(etiqueta_ubicacion)::text = ANY ((ARRAY['calle'::character varying, 'bloque'::character varying])::text[])`),
	check("juntas_costo_pegue_check", sql`costo_pegue >= (0)::numeric`),
	check("juntas_costo_reconexion_check", sql`costo_reconexion >= (0)::numeric`),
	check("juntas_dia_vencimiento_mes_check", sql`(dia_vencimiento_mes >= 1) AND (dia_vencimiento_mes <= 28)`),
	check("juntas_estado_check", sql`(estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])`),
	check("juntas_meses_suspension_check", sql`meses_suspension > 0`),
]);

export const solicitudesRegistroJunta = pgTable("solicitudes_registro_junta", {
	solicitudId: integer("solicitud_id").primaryKey().generatedAlwaysAsIdentity({ name: "solicitudes_registro_junta_solicitud_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaNombre: varchar("junta_nombre", { length: 150 }).notNull(),
	juntaDireccion: varchar("junta_direccion", { length: 250 }),
	juntaTelefono: varchar("junta_telefono", { length: 20 }),
	juntaCorreo: varchar("junta_correo", { length: 120 }),
	primerNombre: varchar("primer_nombre", { length: 150 }).notNull(),
	segundoNombre: varchar("segundo_nombre", { length: 150 }),
	primerApellido: varchar("primer_apellido", { length: 150 }).notNull(),
	segundoApellido: varchar("segundo_apellido", { length: 150 }),
	correo: varchar({ length: 120 }).notNull(),
	estado: varchar({ length: 10 }).default('pendiente').notNull(),
	fechaSolicitud: timestamp("fecha_solicitud", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	ipSolicitud: inet("ip_solicitud"),
	resueltoPor: integer("resuelto_por"),
	resueltoEn: timestamp("resuelto_en", { withTimezone: true, mode: 'string' }),
	motivoRechazo: varchar("motivo_rechazo", { length: 200 }),
	juntaId: integer("junta_id"),
}, (table) => [
	index("ix_solicitud_registro_estado_fecha").using("btree", sql.raw("estado"), sql.raw("fecha_solicitud")),
	uniqueIndex("ux_solicitud_registro_correo_pendiente").using("btree", sql.raw("lower((correo)::text)")).where(sql.raw("((estado)::text = 'pendiente'::text)")),
	uniqueIndex("ux_solicitud_registro_junta").using("btree", sql.raw("junta_id")).where(sql.raw("(junta_id IS NOT NULL)")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "solicitudes_registro_junta_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.resueltoPor],
			foreignColumns: [usuarios.usuarioId],
			name: "solicitudes_registro_junta_resuelto_por_fkey"
		}),
	check("ck_solicitud_aprobada", sql`((estado)::text <> 'aprobada'::text) OR ((junta_id IS NOT NULL) AND (resuelto_por IS NOT NULL) AND (resuelto_en IS NOT NULL))`),
	check("ck_solicitud_correo_sin_espacios", sql`(correo)::text = btrim((correo)::text)`),
	check("ck_solicitud_rechazada", sql`((estado)::text <> 'rechazada'::text) OR ((motivo_rechazo IS NOT NULL) AND (length(btrim((motivo_rechazo)::text)) > 0))`),
	check("ck_solicitud_resolucion", sql`(((estado)::text = 'pendiente'::text) AND (resuelto_por IS NULL) AND (resuelto_en IS NULL)) OR (((estado)::text <> 'pendiente'::text) AND (resuelto_por IS NOT NULL) AND (resuelto_en IS NOT NULL))`),
	check("solicitudes_registro_junta_correo_check", sql`length(btrim((correo)::text)) > 0`),
	check("solicitudes_registro_junta_estado_check", sql`(estado)::text = ANY ((ARRAY['pendiente'::character varying, 'aprobada'::character varying, 'rechazada'::character varying])::text[])`),
	check("solicitudes_registro_junta_junta_nombre_check", sql`length(btrim((junta_nombre)::text)) > 0`),
	check("solicitudes_registro_junta_primer_apellido_check", sql`length(btrim((primer_apellido)::text)) > 0`),
	check("solicitudes_registro_junta_primer_nombre_check", sql`length(btrim((primer_nombre)::text)) > 0`),
]);

export const permisos = pgTable("permisos", {
	permisoId: integer("permiso_id").primaryKey().generatedAlwaysAsIdentity({ name: "permisos_permiso_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	codigo: varchar({ length: 60 }).notNull(),
	descripcion: varchar({ length: 200 }),
}, (table) => [
	unique("permisos_codigo_key").on(table.codigo),
	check("ck_permisos_codigo", sql`(codigo)::text ~ '^[a-z]+\.[a-z_]+$'::text`),
]);

export const tiposInfraccion = pgTable("tipos_infraccion", {
	tipoInfraccionId: integer("tipo_infraccion_id").primaryKey().generatedAlwaysAsIdentity({ name: "tipos_infraccion_tipo_infraccion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	codigo: varchar({ length: 30 }).notNull(),
	nombre: varchar({ length: 80 }).notNull(),
	montoSugerido: numeric("monto_sugerido", { precision: 12, scale:  2 }),
	estado: varchar({ length: 10 }).default('activo').notNull(),
}, (table) => [
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "tipos_infraccion_junta_id_fkey"
		}),
	unique("uq_tipos_infraccion_id_junta").on(table.juntaId, table.tipoInfraccionId),
	unique("uq_tipos_infraccion_junta_codigo").on(table.codigo, table.juntaId),
	check("tipos_infraccion_estado_check", sql`(estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])`),
	check("tipos_infraccion_monto_sugerido_check", sql`(monto_sugerido IS NULL) OR (monto_sugerido > (0)::numeric)`),
]);

export const infracciones = pgTable("infracciones", {
	infraccionId: integer("infraccion_id").primaryKey().generatedAlwaysAsIdentity({ name: "infracciones_infraccion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	conexionId: integer("conexion_id").notNull(),
	tipoInfraccionId: integer("tipo_infraccion_id").notNull(),
	fecha: date().default(sql`CURRENT_DATE`).notNull(),
	descripcion: varchar({ length: 300 }),
	evidenciaUrl: varchar("evidencia_url", { length: 300 }),
	monto: numeric({ precision: 12, scale:  2 }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cargoId: bigint("cargo_id", { mode: "number" }),
	estado: varchar({ length: 10 }).default('cobrada').notNull(),
	usuarioId: integer("usuario_id").notNull(),
	fechaRegistro: timestamp("fecha_registro", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ix_infracciones_conexion").using("btree", sql.raw("conexion_id"), sql.raw("fecha")),
	index("ix_infracciones_junta").using("btree", sql.raw("junta_id"), sql.raw("fecha")),
	index("ix_infracciones_tipo_infraccion_id").using("btree", sql.raw("tipo_infraccion_id")),
	index("ix_infracciones_usuario_id").using("btree", sql.raw("usuario_id")),
	foreignKey({
			columns: [table.cargoId, table.conexionId],
			foreignColumns: [cargos.cargoId, cargos.conexionId],
			name: "fk_infracciones_cargo"
		}),
	foreignKey({
			columns: [table.conexionId, table.juntaId],
			foreignColumns: [conexiones.conexionId, conexiones.juntaId],
			name: "fk_infracciones_conexion"
		}),
	foreignKey({
			columns: [table.tipoInfraccionId, table.juntaId],
			foreignColumns: [tiposInfraccion.tipoInfraccionId, tiposInfraccion.juntaId],
			name: "fk_infracciones_tipo"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "infracciones_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "infracciones_usuario_id_fkey"
		}),
	unique("uq_infracciones_cargo").on(table.cargoId),
	check("infracciones_estado_check", sql`(estado)::text = ANY ((ARRAY['registrada'::character varying, 'cobrada'::character varying, 'anulada'::character varying])::text[])`),
	check("infracciones_monto_check", sql`monto > (0)::numeric`),
]);

export const usuariosFotos = pgTable("usuarios_fotos", {
	usuarioId: integer("usuario_id").primaryKey().notNull(),
	bucket: varchar({ length: 63 }).default('fotos-perfil').notNull(),
	clave: varchar({ length: 255 }).notNull(),
	tipo: varchar({ length: 10 }).notNull(),
	tamanoBytes: integer("tamano_bytes").notNull(),
	actualizadaEn: timestamp("actualizada_en", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "usuarios_fotos_usuario_id_fkey"
		}).onDelete("cascade"),
	unique("ux_usuarios_fotos_objeto").on(table.bucket, table.clave),
	check("ck_usuarios_fotos_tamano", sql`(tamano_bytes >= 1) AND (tamano_bytes <= 2097152)`),
	check("ck_usuarios_fotos_tipo", sql`(tipo)::text = ANY ((ARRAY['image/jpeg'::character varying, 'image/png'::character varying, 'image/webp'::character varying])::text[])`),
]);

export const tarifas = pgTable("tarifas", {
	tarifaId: integer("tarifa_id").primaryKey().generatedAlwaysAsIdentity({ name: "tarifas_tarifa_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	tipoTarifaId: integer("tipo_tarifa_id").notNull(),
	montoMensual: numeric("monto_mensual", { precision: 12, scale:  2 }).notNull(),
	vigenteDesde: date("vigente_desde").notNull(),
	vigenteHasta: date("vigente_hasta"),
	estado: varchar({ length: 10 }).default('activa').notNull(),
	canceladaPor: integer("cancelada_por"),
	canceladaEn: timestamp("cancelada_en", { withTimezone: true, mode: 'string' }),
	motivoCancelacion: varchar("motivo_cancelacion", { length: 200 }),
}, (table) => [
	foreignKey({
			columns: [table.canceladaPor],
			foreignColumns: [usuarios.usuarioId],
			name: "tarifas_cancelada_por_fkey"
		}),
	foreignKey({
			columns: [table.tipoTarifaId],
			foreignColumns: [tiposTarifa.tipoTarifaId],
			name: "tarifas_tipo_tarifa_id_fkey"
		}),
	check("ck_tarifas_cancelacion", sql`(((estado)::text = 'activa'::text) AND (cancelada_por IS NULL) AND (cancelada_en IS NULL) AND (motivo_cancelacion IS NULL)) OR (((estado)::text = 'cancelada'::text) AND (cancelada_por IS NOT NULL) AND (cancelada_en IS NOT NULL) AND (motivo_cancelacion IS NOT NULL) AND (btrim((motivo_cancelacion)::text) <> ''::text))`),
	check("ck_tarifas_estado", sql`(estado)::text = ANY ((ARRAY['activa'::character varying, 'cancelada'::character varying])::text[])`),
	check("ck_tarifas_vigencia", sql`(vigente_hasta IS NULL) OR (vigente_hasta >= vigente_desde)`),
	check("tarifas_monto_mensual_check", sql`monto_mensual > (0)::numeric`),
]);

export const invitaciones = pgTable("invitaciones", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	invitacionId: bigint("invitacion_id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "invitaciones_invitacion_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	juntaId: integer("junta_id").notNull(),
	correo: varchar({ length: 120 }).notNull(),
	tokenHash: varchar("token_hash", { length: 64 }).notNull(),
	estado: varchar({ length: 10 }).default('pendiente').notNull(),
	mensaje: varchar({ length: 300 }),
	creadaPor: integer("creada_por").notNull(),
	creadaEn: timestamp("creada_en", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	expiraEn: timestamp("expira_en", { withTimezone: true, mode: 'string' }).notNull(),
	envios: integer().default(1).notNull(),
	ultimoEnvioEn: timestamp("ultimo_envio_en", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	aceptadaEn: timestamp("aceptada_en", { withTimezone: true, mode: 'string' }),
	usuarioId: integer("usuario_id"),
	revocadaEn: timestamp("revocada_en", { withTimezone: true, mode: 'string' }),
	revocadaPor: integer("revocada_por"),
}, (table) => [
	index("ix_invitaciones_creada_por").using("btree", sql.raw("creada_por")),
	index("ix_invitaciones_expira_pendientes").using("btree", sql.raw("expira_en")).where(sql.raw("((estado)::text = 'pendiente'::text)")),
	index("ix_invitaciones_junta_estado").using("btree", sql.raw("junta_id"), sql.raw("estado")),
	index("ix_invitaciones_usuario_id").using("btree", sql.raw("usuario_id")).where(sql.raw("(usuario_id IS NOT NULL)")),
	uniqueIndex("uq_invitaciones_pendiente_junta_correo").using("btree", sql.raw("junta_id"), sql.raw("correo")).where(sql.raw("((estado)::text = 'pendiente'::text)")),
	foreignKey({
			columns: [table.creadaPor],
			foreignColumns: [usuarios.usuarioId],
			name: "invitaciones_creada_por_fkey"
		}),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "invitaciones_junta_id_fkey"
		}),
	foreignKey({
			columns: [table.revocadaPor],
			foreignColumns: [usuarios.usuarioId],
			name: "invitaciones_revocada_por_fkey"
		}),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "invitaciones_usuario_id_fkey"
		}),
	unique("uq_invitaciones_id_junta").on(table.invitacionId, table.juntaId),
	unique("uq_invitaciones_token_hash").on(table.tokenHash),
	check("ck_invitaciones_coherencia_estado", sql`(((estado)::text = 'pendiente'::text) AND (aceptada_en IS NULL) AND (usuario_id IS NULL) AND (revocada_en IS NULL) AND (revocada_por IS NULL)) OR (((estado)::text = 'aceptada'::text) AND (aceptada_en IS NOT NULL) AND (usuario_id IS NOT NULL) AND (revocada_en IS NULL) AND (revocada_por IS NULL)) OR (((estado)::text = 'revocada'::text) AND (revocada_en IS NOT NULL) AND (revocada_por IS NOT NULL) AND (aceptada_en IS NULL) AND (usuario_id IS NULL))`),
	check("ck_invitaciones_correo_formato", sql`(correo)::text ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'::text`),
	check("ck_invitaciones_correo_normalizado", sql`(correo)::text = lower(btrim((correo)::text))`),
	check("ck_invitaciones_envios", sql`(envios >= 1) AND (envios <= 6)`),
	check("ck_invitaciones_estado", sql`(estado)::text = ANY ((ARRAY['pendiente'::character varying, 'aceptada'::character varying, 'revocada'::character varying])::text[])`),
	check("ck_invitaciones_expira", sql`expira_en > creada_en`),
	check("ck_invitaciones_mensaje", sql`(mensaje IS NULL) OR (char_length((mensaje)::text) <= 300)`),
	check("ck_invitaciones_token_hash_formato", sql`(token_hash)::text ~ '^[0-9a-f]{64}$'::text`),
]);

export const juntasSellos = pgTable("juntas_sellos", {
	juntaId: integer("junta_id").primaryKey().notNull(),
	bucket: varchar({ length: 63 }).default('sellos-juntas').notNull(),
	clave: varchar({ length: 255 }).notNull(),
	tipo: varchar({ length: 20 }).default('image/png').notNull(),
	tamanoBytes: integer("tamano_bytes").notNull(),
	ancho: smallint().notNull(),
	alto: smallint().notNull(),
	sha256: char({ length: 64 }).notNull(),
	usuarioId: integer("usuario_id").notNull(),
	actualizadaEn: timestamp("actualizada_en", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ix_juntas_sellos_usuario").using("btree", sql.raw("usuario_id")),
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "juntas_sellos_junta_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.usuarioId],
			foreignColumns: [usuarios.usuarioId],
			name: "juntas_sellos_usuario_id_fkey"
		}),
	unique("ux_juntas_sellos_objeto").on(table.bucket, table.clave),
	check("ck_juntas_sellos_clave", sql`btrim((clave)::text) <> ''::text`),
	check("ck_juntas_sellos_lado", sql`((ancho >= 1) AND (ancho <= 2000)) AND ((alto >= 1) AND (alto <= 2000))`),
	check("ck_juntas_sellos_sha256", sql`sha256 ~ '^[0-9a-f]{64}$'::text`),
	check("ck_juntas_sellos_tamano", sql`(tamano_bytes >= 1) AND (tamano_bytes <= 1048576)`),
	check("ck_juntas_sellos_tipo", sql`(tipo)::text = 'image/png'::text`),
]);

export const rolesPermisos = pgTable("roles_permisos", {
	rolId: integer("rol_id").notNull(),
	permisoId: integer("permiso_id").notNull(),
}, (table) => [
	index("ix_roles_permisos_permiso").using("btree", sql.raw("permiso_id")),
	foreignKey({
			columns: [table.permisoId],
			foreignColumns: [permisos.permisoId],
			name: "roles_permisos_permiso_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.rolId],
			foreignColumns: [roles.rolId],
			name: "roles_permisos_rol_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.permisoId, table.rolId], name: "roles_permisos_pkey"}),
]);

export const contadoresRecibo = pgTable("contadores_recibo", {
	juntaId: integer("junta_id").notNull(),
	serie: varchar({ length: 10 }).notNull(),
	ultimo: integer().default(0).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.juntaId],
			foreignColumns: [juntas.juntaId],
			name: "contadores_recibo_junta_id_fkey"
		}),
	primaryKey({ columns: [table.juntaId, table.serie], name: "contadores_recibo_pkey"}),
	check("contadores_recibo_ultimo_check", sql`ultimo >= 0`),
]);

export const invitacionesRoles = pgTable("invitaciones_roles", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	invitacionId: bigint("invitacion_id", { mode: "number" }).notNull(),
	juntaId: integer("junta_id").notNull(),
	rolId: integer("rol_id").notNull(),
}, (table) => [
	index("ix_invitaciones_roles_rol").using("btree", sql.raw("rol_id"), sql.raw("junta_id")),
	foreignKey({
			columns: [table.invitacionId, table.juntaId],
			foreignColumns: [invitaciones.invitacionId, invitaciones.juntaId],
			name: "fk_invitaciones_roles_invitacion"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.rolId, table.juntaId],
			foreignColumns: [roles.rolId, roles.juntaId],
			name: "fk_invitaciones_roles_rol"
		}),
	primaryKey({ columns: [table.invitacionId, table.rolId], name: "pk_invitaciones_roles"}),
]);

export const conciliacionesIdempotencia = pgTable("conciliaciones_idempotencia", {
	juntaId: integer("junta_id").notNull(),
	clave: uuid().notNull(),
	usuarioId: integer("usuario_id").notNull(),
	huella: char({ length: 64 }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	conciliacionId: bigint("conciliacion_id", { mode: "number" }).notNull(),
	creadoEn: timestamp("creado_en", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.conciliacionId, table.juntaId],
			foreignColumns: [conciliaciones.conciliacionId, conciliaciones.juntaId],
			name: "fk_conciliaciones_idempotencia_conciliacion"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.usuarioId, table.juntaId],
			foreignColumns: [usuarios.usuarioId, usuarios.juntaId],
			name: "fk_conciliaciones_idempotencia_usuario"
		}),
	primaryKey({ columns: [table.clave, table.juntaId], name: "pk_conciliaciones_idempotencia"}),
	unique("uq_conciliaciones_idempotencia_conciliacion").on(table.conciliacionId),
	check("ck_conciliaciones_idempotencia_huella", sql`huella ~ '^[0-9a-f]{64}$'::text`),
]);

export const conciliacionesSaldosReales = pgTable("conciliaciones_saldos_reales", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	conciliacionId: bigint("conciliacion_id", { mode: "number" }).notNull(),
	juntaId: integer("junta_id").notNull(),
	cuentaId: integer("cuenta_id").notNull(),
	saldoLibro: numeric("saldo_libro", { precision: 14, scale:  2 }).notNull(),
	saldoReal: numeric("saldo_real", { precision: 14, scale:  2 }).notNull(),
	diferencia: numeric({ precision: 14, scale:  2 }).generatedAlwaysAs(sql`(saldo_real - saldo_libro)`),
	nota: varchar({ length: 200 }),
}, (table) => [
	index("ix_conciliaciones_saldos_reales_junta").using("btree", sql.raw("junta_id")),
	foreignKey({
			columns: [table.conciliacionId, table.juntaId],
			foreignColumns: [conciliaciones.conciliacionId, conciliaciones.juntaId],
			name: "fk_conciliaciones_saldos_reales_cabecera"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.cuentaId, table.juntaId],
			foreignColumns: [cuentasBancarias.cuentaId, cuentasBancarias.juntaId],
			name: "fk_conciliaciones_saldos_reales_cuenta"
		}),
	primaryKey({ columns: [table.conciliacionId, table.cuentaId], name: "pk_conciliaciones_saldos_reales"}),
	check("ck_conciliaciones_saldos_reales_nota", sql`(nota IS NULL) OR ((length(btrim((nota)::text)) >= 1) AND (length(btrim((nota)::text)) <= 200))`),
]);
export const vwAbonadosMorosos = pgView("vw_abonados_morosos", {	juntaId: integer("junta_id"),
	abonadoId: integer("abonado_id"),
	dni: varchar({ length: 15 }),
	nombreCompleto: text("nombre_completo"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cargosVencidos: bigint("cargos_vencidos", { mode: "number" }),
	deudaTotal: numeric("deuda_total"),
	vencimientoMasAntiguo: date("vencimiento_mas_antiguo"),
}).as(sql`WITH pagos_validos AS ( SELECT pd.cargo_id, sum(pd.monto_aplicado) AS pagado FROM pago_detalle pd JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado::text = 'registrado'::text AND p.estado_verificacion::text <> 'rechazado'::text GROUP BY pd.cargo_id ), vencidos AS ( SELECT c.conexion_id, c.fecha_vencimiento, c.monto - COALESCE(pv.pagado, 0::numeric) AS saldo FROM cargos c LEFT JOIN pagos_validos pv ON pv.cargo_id = c.cargo_id WHERE c.estado::text <> 'anulado'::text AND c.fecha_vencimiento < fn_hoy() AND (c.monto - COALESCE(pv.pagado, 0::numeric)) > 0::numeric ) SELECT a.junta_id, a.abonado_id, a.dni, concat_ws(' '::text, a.primer_nombre, a.segundo_nombre, a.primer_apellido, a.segundo_apellido) AS nombre_completo, count(*) AS cargos_vencidos, sum(v.saldo) AS deuda_total, min(v.fecha_vencimiento) AS vencimiento_mas_antiguo FROM abonados a JOIN conexiones co ON co.abonado_id = a.abonado_id AND co.junta_id = a.junta_id JOIN vencidos v ON v.conexion_id = co.conexion_id GROUP BY a.junta_id, a.abonado_id, a.dni, a.primer_nombre, a.segundo_nombre, a.primer_apellido, a.segundo_apellido`);

export const vwReporteMorosos = pgView("vw_reporte_morosos", {	juntaId: integer("junta_id"),
	conexionId: integer("conexion_id"),
	codigo: varchar({ length: 10 }),
	abonadoId: integer("abonado_id"),
	dni: varchar({ length: 15 }),
	nombreCompleto: text("nombre_completo"),
	sector: varchar({ length: 80 }),
	calle: varchar({ length: 80 }),
	bloque: varchar({ length: 30 }),
	numeroCasa: varchar("numero_casa", { length: 20 }),
	estadoConexion: varchar("estado_conexion", { length: 15 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	mesesAdeudados: bigint("meses_adeudados", { mode: "number" }),
	deudaMensualidades: numeric("deuda_mensualidades"),
	deudaOtros: numeric("deuda_otros"),
	deudaTotal: numeric("deuda_total"),
	desdePeriodo: date("desde_periodo"),
	hastaPeriodo: date("hasta_periodo"),
	umbralMeses: smallint("umbral_meses"),
	candidataSuspension: boolean("candidata_suspension"),
}).as(sql`WITH aplicado AS ( SELECT pd.cargo_id, sum(pd.monto_aplicado) AS pagado FROM pago_detalle pd JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado::text = 'registrado'::text AND p.estado_verificacion::text <> 'rechazado'::text GROUP BY pd.cargo_id ), pend AS ( SELECT c.conexion_id, c.tipo, c.periodo, c.monto - COALESCE(a_1.pagado, 0::numeric) AS saldo FROM cargos c LEFT JOIN aplicado a_1 ON a_1.cargo_id = c.cargo_id WHERE c.estado::text <> 'anulado'::text AND c.fecha_vencimiento < fn_hoy() AND (c.monto - COALESCE(a_1.pagado, 0::numeric)) > 0::numeric ), res AS ( SELECT pend.conexion_id, count(DISTINCT pend.periodo) FILTER (WHERE pend.tipo::text = 'mensualidad'::text) AS meses_adeudados, COALESCE(sum(pend.saldo) FILTER (WHERE pend.tipo::text = 'mensualidad'::text), 0::numeric) AS deuda_mensualidades, COALESCE(sum(pend.saldo) FILTER (WHERE pend.tipo::text <> 'mensualidad'::text), 0::numeric) AS deuda_otros, sum(pend.saldo) AS deuda_total, min(pend.periodo) FILTER (WHERE pend.tipo::text = 'mensualidad'::text) AS desde_periodo, max(pend.periodo) FILTER (WHERE pend.tipo::text = 'mensualidad'::text) AS hasta_periodo FROM pend GROUP BY pend.conexion_id ) SELECT co.junta_id, co.conexion_id, co.codigo, co.abonado_id, a.dni, concat_ws(' '::text, a.primer_nombre, a.segundo_nombre, a.primer_apellido, a.segundo_apellido) AS nombre_completo, se.nombre AS sector, ca.nombre AS calle, co.bloque, co.numero_casa, co.estado AS estado_conexion, r.meses_adeudados, r.deuda_mensualidades, r.deuda_otros, r.deuda_total, r.desde_periodo, r.hasta_periodo, j.meses_suspension AS umbral_meses, co.estado::text = 'activa'::text AND r.meses_adeudados >= j.meses_suspension AS candidata_suspension FROM res r JOIN conexiones co ON co.conexion_id = r.conexion_id JOIN juntas j ON j.junta_id = co.junta_id JOIN abonados a ON a.abonado_id = co.abonado_id AND a.junta_id = co.junta_id JOIN sectores se ON se.sector_id = co.sector_id LEFT JOIN calles ca ON ca.calle_id = co.calle_id`);

export const vwResumenTrimestral = pgView("vw_resumen_trimestral", {	juntaId: integer("junta_id"),
	anio: integer(),
	trimestre: integer(),
	inicio: date(),
	fin: date(),
	saldoInicial: numeric("saldo_inicial"),
	ingresosMensualidades: numeric("ingresos_mensualidades"),
	otrosIngresos: numeric("otros_ingresos"),
	gastos: numeric(),
	saldoCalculado: numeric("saldo_calculado"),
	saldoRegistrado: numeric("saldo_registrado"),
	diferencia: numeric(),
}).as(sql`WITH mov AS ( SELECT cu.junta_id, m.cuenta_id, m.fecha, m.monto, cf.tipo, m.categoria_id FROM movimientos m JOIN cuentas_bancarias cu ON cu.cuenta_id = m.cuenta_id JOIN categorias_financieras cf ON cf.categoria_id = m.categoria_id WHERE m.estado::text = 'registrado'::text ), rango AS ( SELECT mov.junta_id, min(mov.fecha) AS primera, GREATEST(max(mov.fecha), fn_hoy()) AS ultima FROM mov GROUP BY mov.junta_id ), "trim" AS ( SELECT r.junta_id, EXTRACT(year FROM d.d)::integer AS anio, EXTRACT(quarter FROM d.d)::integer AS trimestre FROM rango r CROSS JOIN LATERAL generate_series(date_trunc('quarter'::text, r.primera::timestamp without time zone), date_trunc('quarter'::text, r.ultima::timestamp without time zone), '3 mons'::interval) d(d) ), per AS ( SELECT t.junta_id, t.anio, t.trimestre, make_date(t.anio, (t.trimestre - 1) * 3 + 1, 1) AS inicio, (make_date(t.anio, (t.trimestre - 1) * 3 + 1, 1) + '3 mons'::interval - '1 day'::interval)::date AS fin FROM "trim" t ), calc AS ( SELECT p.junta_id, p.anio, p.trimestre, p.inicio, p.fin, (( SELECT COALESCE(sum(c.saldo_inicial), 0::numeric) AS "coalesce" FROM cuentas_bancarias c WHERE c.junta_id = p.junta_id)) + COALESCE(( SELECT sum( CASE WHEN mov.tipo::text = 'ingreso'::text THEN mov.monto ELSE - mov.monto END) AS sum FROM mov WHERE mov.junta_id = p.junta_id AND mov.fecha < p.inicio), 0::numeric) AS saldo_inicial, COALESCE(( SELECT sum(mov.monto) AS sum FROM mov WHERE mov.junta_id = p.junta_id AND mov.tipo::text = 'ingreso'::text AND mov.fecha >= p.inicio AND mov.fecha <= p.fin AND mov.categoria_id = (( SELECT mapeo_cargo_categoria.categoria_id FROM mapeo_cargo_categoria WHERE mapeo_cargo_categoria.tipo_cargo::text = 'mensualidad'::text))), 0::numeric) AS ingresos_mensualidades, COALESCE(( SELECT sum(mov.monto) AS sum FROM mov WHERE mov.junta_id = p.junta_id AND mov.tipo::text = 'ingreso'::text AND mov.fecha >= p.inicio AND mov.fecha <= p.fin), 0::numeric) AS ingresos_totales, COALESCE(( SELECT sum(mov.monto) AS sum FROM mov WHERE mov.junta_id = p.junta_id AND mov.tipo::text = 'egreso'::text AND mov.fecha >= p.inicio AND mov.fecha <= p.fin), 0::numeric) AS gastos, CASE WHEN (EXISTS ( SELECT 1 FROM cuentas_bancarias c WHERE c.junta_id = p.junta_id AND c.estado::text = 'activo'::text)) AND NOT (EXISTS ( SELECT 1 FROM cuentas_bancarias c WHERE c.junta_id = p.junta_id AND c.estado::text = 'activo'::text AND NOT (EXISTS ( SELECT 1 FROM saldos_bancarios sb WHERE sb.cuenta_id = c.cuenta_id AND sb.fecha_corte <= (make_date(p.anio, (p.trimestre - 1) * 3 + 1, 1) + '3 mons'::interval - '1 day'::interval)::date)))) THEN ( SELECT sum(x.saldo) AS sum FROM ( SELECT DISTINCT ON (sb.cuenta_id) sb.saldo FROM saldos_bancarios sb JOIN cuentas_bancarias c ON c.cuenta_id = sb.cuenta_id WHERE c.junta_id = p.junta_id AND sb.fecha_corte <= (make_date(p.anio, (p.trimestre - 1) * 3 + 1, 1) + '3 mons'::interval - '1 day'::interval)::date ORDER BY sb.cuenta_id, sb.fecha_corte DESC) x) ELSE NULL::numeric END AS saldo_registrado FROM per p ) SELECT junta_id, anio, trimestre, inicio, fin, saldo_inicial, ingresos_mensualidades, ingresos_totales - ingresos_mensualidades AS otros_ingresos, gastos, saldo_inicial + ingresos_mensualidades + (ingresos_totales - ingresos_mensualidades) - gastos AS saldo_calculado, saldo_registrado, saldo_registrado - (saldo_inicial + ingresos_mensualidades + (ingresos_totales - ingresos_mensualidades) - gastos) AS diferencia FROM calc`);

export const vwCandidatasSuspensionPorMeses = pgView("vw_candidatas_suspension_por_meses", {	juntaId: integer("junta_id"),
	conexionId: integer("conexion_id"),
	codigo: varchar({ length: 10 }),
	abonadoId: integer("abonado_id"),
	nombreCompleto: text("nombre_completo"),
	calle: varchar({ length: 80 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	mesesAdeudados: bigint("meses_adeudados", { mode: "number" }),
	umbralMeses: smallint("umbral_meses"),
	deudaMensualidades: numeric("deuda_mensualidades"),
}).as(sql`SELECT junta_id, conexion_id, codigo, abonado_id, nombre_completo, calle, meses_adeudados, umbral_meses, deuda_mensualidades FROM vw_reporte_morosos WHERE candidata_suspension`);

export const vwPagosSinVerificar = pgView("vw_pagos_sin_verificar", {	juntaId: integer("junta_id"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	pagoId: bigint("pago_id", { mode: "number" }),
	numeroRecibo: varchar("numero_recibo", { length: 30 }),
	fechaPago: date("fecha_pago"),
	metodo: varchar({ length: 15 }),
	referenciaComprobante: varchar("referencia_comprobante", { length: 60 }),
	total: numeric({ precision: 12, scale:  2 }),
	conexion: varchar({ length: 10 }),
	diasPendiente: integer("dias_pendiente"),
}).as(sql`SELECT p.junta_id, p.pago_id, p.numero_recibo, p.fecha_pago, p.metodo, p.referencia_comprobante, p.total, co.codigo AS conexion, fn_hoy() - p.fecha_pago AS dias_pendiente FROM pagos p JOIN conexiones co ON co.conexion_id = p.conexion_id WHERE p.estado::text = 'registrado'::text AND p.estado_verificacion::text = 'pendiente'::text`);

export const vwUsuariosRoles = pgView("vw_usuarios_roles", {	juntaId: integer("junta_id"),
	juntaNombre: varchar("junta_nombre", { length: 150 }),
	usuarioId: integer("usuario_id"),
	usuario: varchar({ length: 50 }),
	nombreCompleto: text("nombre_completo"),
	estadoUsuario: varchar("estado_usuario", { length: 10 }),
	rolId: integer("rol_id"),
	codigoRol: varchar("codigo_rol", { length: 30 }),
	rolNombre: varchar("rol_nombre", { length: 60 }),
	estadoRol: varchar("estado_rol", { length: 10 }),
}).as(sql`SELECT u.junta_id, j.nombre AS junta_nombre, u.usuario_id, u.usuario, concat_ws(' '::text, u.primer_nombre, u.segundo_nombre, u.primer_apellido, u.segundo_apellido) AS nombre_completo, u.estado AS estado_usuario, r.rol_id, r.codigo AS codigo_rol, r.nombre AS rol_nombre, r.estado AS estado_rol FROM usuarios u JOIN juntas j ON j.junta_id = u.junta_id LEFT JOIN usuarios_roles ur ON ur.usuario_id = u.usuario_id LEFT JOIN roles r ON r.rol_id = ur.rol_id AND r.junta_id = u.junta_id`);

export const vwConexionesCandidatasSuspension = pgView("vw_conexiones_candidatas_suspension", {	juntaId: integer("junta_id"),
	conexionId: integer("conexion_id"),
	codigo: varchar({ length: 10 }),
	abonadoId: integer("abonado_id"),
	umbralMeses: smallint("umbral_meses"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	mesesConsecutivos: bigint("meses_consecutivos", { mode: "number" }),
	desdePeriodo: date("desde_periodo"),
	hastaPeriodo: date("hasta_periodo"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	mensualidadesVencidas: bigint("mensualidades_vencidas", { mode: "number" }),
	deudaMensualidades: numeric("deuda_mensualidades"),
}).as(sql`WITH pagos_validos AS ( SELECT pd.cargo_id, sum(pd.monto_aplicado) AS pagado FROM pago_detalle pd JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado::text = 'registrado'::text AND p.estado_verificacion::text <> 'rechazado'::text GROUP BY pd.cargo_id ), pendientes AS ( SELECT c.junta_id, c.conexion_id, date_trunc('month'::text, c.periodo::timestamp with time zone)::date AS periodo, c.monto - COALESCE(pv.pagado, 0::numeric) AS saldo FROM cargos c LEFT JOIN pagos_validos pv ON pv.cargo_id = c.cargo_id WHERE c.tipo::text = 'mensualidad'::text AND c.estado::text <> 'anulado'::text AND c.periodo IS NOT NULL AND c.fecha_vencimiento < fn_hoy() AND (c.monto - COALESCE(pv.pagado, 0::numeric)) > 0::numeric ), numerados AS ( SELECT pendientes.junta_id, pendientes.conexion_id, pendientes.periodo, pendientes.saldo, row_number() OVER (PARTITION BY pendientes.conexion_id ORDER BY pendientes.periodo) AS rn FROM pendientes ), grupos AS ( SELECT numerados.junta_id, numerados.conexion_id, numerados.periodo, numerados.saldo, (numerados.periodo - numerados.rn::double precision * '1 mon'::interval)::date AS grupo FROM numerados ), rachas AS ( SELECT grupos.junta_id, grupos.conexion_id, grupos.grupo, count(*) AS meses_consecutivos, min(grupos.periodo) AS desde_periodo, max(grupos.periodo) AS hasta_periodo FROM grupos GROUP BY grupos.junta_id, grupos.conexion_id, grupos.grupo ), mejor_racha AS ( SELECT rachas.junta_id, rachas.conexion_id, rachas.meses_consecutivos, rachas.desde_periodo, rachas.hasta_periodo, row_number() OVER (PARTITION BY rachas.conexion_id ORDER BY rachas.meses_consecutivos DESC, rachas.hasta_periodo DESC) AS orden FROM rachas ), totales AS ( SELECT pendientes.junta_id, pendientes.conexion_id, count(*) AS mensualidades_vencidas, count(DISTINCT pendientes.periodo) AS meses_adeudados, sum(pendientes.saldo) AS deuda_mensualidades FROM pendientes GROUP BY pendientes.junta_id, pendientes.conexion_id ) SELECT co.junta_id, co.conexion_id, co.codigo, co.abonado_id, j.meses_suspension AS umbral_meses, b.meses_consecutivos, b.desde_periodo, b.hasta_periodo, t.mensualidades_vencidas, t.deuda_mensualidades FROM conexiones co JOIN juntas j ON j.junta_id = co.junta_id JOIN mejor_racha b ON b.conexion_id = co.conexion_id AND b.junta_id = co.junta_id AND b.orden = 1 JOIN totales t ON t.conexion_id = co.conexion_id AND t.junta_id = co.junta_id WHERE co.estado::text = 'activa'::text AND t.meses_adeudados >= j.meses_suspension`);

export const vwRecaudacionPorConcepto = pgView("vw_recaudacion_por_concepto", {	juntaId: integer("junta_id"),
	fechaPago: date("fecha_pago"),
	concepto: varchar({ length: 25 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	aplicaciones: bigint({ mode: "number" }),
	montoRecaudado: numeric("monto_recaudado"),
}).as(sql`SELECT c.junta_id, p.fecha_pago, c.tipo AS concepto, count(*) AS aplicaciones, sum(pd.monto_aplicado) AS monto_recaudado FROM pago_detalle pd JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado::text = 'registrado'::text JOIN cargos c ON c.cargo_id = pd.cargo_id AND c.conexion_id = pd.conexion_id WHERE c.estado::text <> 'anulado'::text GROUP BY c.junta_id, p.fecha_pago, c.tipo`);

export const vwMovimientosFinancieros = pgView("vw_movimientos_financieros", {	juntaId: integer("junta_id"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	movimientoId: bigint("movimiento_id", { mode: "number" }),
	fecha: date(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	pagoId: bigint("pago_id", { mode: "number" }),
	categoriaId: integer("categoria_id"),
	categoria: varchar({ length: 80 }),
	tipoMovimiento: varchar("tipo_movimiento", { length: 7 }),
	cuentaId: integer("cuenta_id"),
	cuentaAlias: varchar("cuenta_alias", { length: 60 }),
	banco: varchar({ length: 80 }),
	tipoCuenta: varchar("tipo_cuenta", { length: 10 }),
	monto: numeric({ precision: 12, scale:  2 }),
	descripcion: varchar({ length: 250 }),
	comprobanteRef: varchar("comprobante_ref", { length: 60 }),
	usuarioId: integer("usuario_id"),
}).as(sql`SELECT cb.junta_id, m.movimiento_id, m.fecha, m.pago_id, cf.categoria_id, cf.nombre AS categoria, cf.tipo AS tipo_movimiento, cb.cuenta_id, cb.alias AS cuenta_alias, cb.banco, cb.tipo AS tipo_cuenta, m.monto, m.descripcion, m.comprobante_ref, m.usuario_id FROM movimientos m JOIN categorias_financieras cf ON cf.categoria_id = m.categoria_id JOIN cuentas_bancarias cb ON cb.cuenta_id = m.cuenta_id WHERE m.estado::text = 'registrado'::text`);

export const vwGastosPorMesCategoria = pgView("vw_gastos_por_mes_categoria", {	juntaId: integer("junta_id"),
	mes: date(),
	categoriaId: integer("categoria_id"),
	categoria: varchar({ length: 80 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cantidadMovimientos: bigint("cantidad_movimientos", { mode: "number" }),
	totalEgresos: numeric("total_egresos"),
}).as(sql`SELECT junta_id, date_trunc('month'::text, fecha::timestamp with time zone)::date AS mes, categoria_id, categoria, count(*) AS cantidad_movimientos, sum(monto) AS total_egresos FROM vw_movimientos_financieros WHERE tipo_movimiento::text = 'egreso'::text GROUP BY junta_id, (date_trunc('month'::text, fecha::timestamp with time zone)::date), categoria_id, categoria`);

export const vwResumenFinancieroMensual = pgView("vw_resumen_financiero_mensual", {	juntaId: integer("junta_id"),
	mes: date(),
	ingresos: numeric(),
	egresos: numeric(),
	resultadoNeto: numeric("resultado_neto"),
}).as(sql`SELECT junta_id, date_trunc('month'::text, fecha::timestamp with time zone)::date AS mes, sum( CASE WHEN tipo_movimiento::text = 'ingreso'::text THEN monto ELSE 0::numeric END) AS ingresos, sum( CASE WHEN tipo_movimiento::text = 'egreso'::text THEN monto ELSE 0::numeric END) AS egresos, sum( CASE WHEN tipo_movimiento::text = 'ingreso'::text THEN monto ELSE - monto END) AS resultado_neto FROM vw_movimientos_financieros GROUP BY junta_id, (date_trunc('month'::text, fecha::timestamp with time zone)::date)`);

export const vwImportacionRechazos = pgView("vw_importacion_rechazos", {	lote: varchar({ length: 40 }),
	juntaId: integer("junta_id"),
	fila: integer(),
	codigo: varchar({ length: 10 }),
	nombreCompleto: varchar("nombre_completo", { length: 200 }),
	dni: varchar({ length: 20 }),
	calle: varchar({ length: 80 }),
	mesesAdeudados: smallint("meses_adeudados"),
	errores: text(),
}).as(sql`SELECT lote, junta_id, fila, codigo, nombre_completo, dni, calle, meses_adeudados, errores FROM importacion_abonados WHERE estado::text = 'rechazada'::text ORDER BY lote, junta_id, fila`);

export const vwConciliacionesPorCuenta = pgView("vw_conciliaciones_por_cuenta", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	conciliacionId: bigint("conciliacion_id", { mode: "number" }),
	juntaId: integer("junta_id"),
	cuentaId: integer("cuenta_id"),
	saldoInicial: numeric("saldo_inicial"),
	totalDebe: numeric("total_debe"),
	totalHaber: numeric("total_haber"),
	saldoFinal: numeric("saldo_final"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	numMovimientos: bigint("num_movimientos", { mode: "number" }),
	saldoReal: numeric("saldo_real", { precision: 14, scale:  2 }),
	diferencia: numeric({ precision: 14, scale:  2 }),
	nota: varchar({ length: 200 }),
}).as(sql`SELECT t.conciliacion_id, t.junta_id, t.cuenta_id, t.saldo_inicial, t.total_debe, t.total_haber, t.saldo_final, t.num_movimientos, sr.saldo_real, sr.diferencia, sr.nota FROM ( SELECT d.conciliacion_id, d.junta_id, d.cuenta_id, max(d.saldo) FILTER (WHERE d.tipo_linea::text = 'saldo_inicial'::text) AS saldo_inicial, sum(d.debe) AS total_debe, sum(d.haber) AS total_haber, (array_agg(d.saldo ORDER BY d.linea DESC))[1] AS saldo_final, count(*) FILTER (WHERE d.tipo_linea::text = 'movimiento'::text) AS num_movimientos FROM conciliaciones_detalle d GROUP BY d.conciliacion_id, d.junta_id, d.cuenta_id) t LEFT JOIN conciliaciones_saldos_reales sr ON sr.conciliacion_id = t.conciliacion_id AND sr.cuenta_id = t.cuenta_id`);

export const vwConciliacionesVigencia = pgView("vw_conciliaciones_vigencia", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	conciliacionId: bigint("conciliacion_id", { mode: "number" }),
	juntaId: integer("junta_id"),
	origen: text(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	reemplazadaPor: bigint("reemplazada_por", { mode: "number" }),
}).as(sql`SELECT conciliacion_id, junta_id, CASE WHEN cuenta_id IS NOT NULL THEN 'cuenta:'::text || cuenta_id ELSE 'banco:'::text || banco::text END AS origen, ( SELECT min(n.conciliacion_id) AS min FROM conciliaciones n WHERE n.junta_id = c.junta_id AND n.fecha_desde = c.fecha_desde AND n.conciliacion_id > c.conciliacion_id AND NOT n.cuenta_id IS DISTINCT FROM c.cuenta_id AND (c.cuenta_id IS NOT NULL OR n.banco::text = c.banco::text)) AS reemplazada_por FROM conciliaciones c`);

export const vwConciliaciones = pgView("vw_conciliaciones", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	conciliacionId: bigint("conciliacion_id", { mode: "number" }),
	juntaId: integer("junta_id"),
	origen: text(),
	cuentaId: integer("cuenta_id"),
	banco: varchar({ length: 80 }),
	cuenta: varchar({ length: 60 }),
	fechaDesde: date("fecha_desde"),
	fechaHasta: date("fecha_hasta"),
	saldoInicial: numeric("saldo_inicial", { precision: 14, scale:  2 }),
	totalDebe: numeric("total_debe", { precision: 14, scale:  2 }),
	totalHaber: numeric("total_haber", { precision: 14, scale:  2 }),
	saldoFinal: numeric("saldo_final", { precision: 14, scale:  2 }),
	generadoPor: integer("generado_por"),
	generadoEn: timestamp("generado_en", { withTimezone: true, mode: 'string' }),
	cuentaIds: integer("cuenta_ids"),
	numMovimientos: integer("num_movimientos"),
	diferenciaTotal: numeric("diferencia_total"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	reemplazadaPor: bigint("reemplazada_por", { mode: "number" }),
	cambiosCantidad: integer("cambios_cantidad"),
	cambiosUltimoEn: timestamp("cambios_ultimo_en", { withTimezone: true, mode: 'string' }),
	arrastreRoto: boolean("arrastre_roto"),
	estado: text(),
}).as(sql`SELECT c.conciliacion_id, c.junta_id, v.origen, c.cuenta_id, c.banco, c.cuenta, c.fecha_desde, c.fecha_hasta, c.saldo_inicial, c.total_debe, c.total_haber, c.saldo_final, c.generado_por, c.generado_en, pc.cuenta_ids, pc.num_movimientos, pc.diferencia_total, v.reemplazada_por, COALESCE(ch.cantidad, 0::bigint)::integer AS cambios_cantidad, ch.ultimo_en AS cambios_ultimo_en, COALESCE(ar.roto, false) AS arrastre_roto, CASE WHEN v.reemplazada_por IS NOT NULL THEN 'reemplazada'::text WHEN COALESCE(ch.cantidad, 0::bigint) > 0 OR COALESCE(ar.roto, false) THEN 'desactualizada'::text ELSE 'vigente'::text END AS estado FROM conciliaciones c JOIN vw_conciliaciones_vigencia v ON v.conciliacion_id = c.conciliacion_id LEFT JOIN LATERAL ( SELECT array_agg(p.cuenta_id ORDER BY p.cuenta_id) AS cuenta_ids, sum(p.num_movimientos)::integer AS num_movimientos, sum(p.diferencia) AS diferencia_total FROM vw_conciliaciones_por_cuenta p WHERE p.conciliacion_id = c.conciliacion_id) pc ON true LEFT JOIN LATERAL ( SELECT bool_or(p.saldo_inicial IS DISTINCT FROM COALESCE(( SELECT a.saldo_final FROM vw_conciliaciones_por_cuenta a JOIN conciliaciones ca ON ca.conciliacion_id = a.conciliacion_id JOIN vw_conciliaciones_vigencia va ON va.conciliacion_id = ca.conciliacion_id WHERE a.cuenta_id = p.cuenta_id AND ca.fecha_hasta = (c.fecha_desde - 1) AND va.reemplazada_por IS NULL LIMIT 1), ( SELECT cb.saldo_inicial FROM cuentas_bancarias cb WHERE cb.cuenta_id = p.cuenta_id))) AS roto FROM vw_conciliaciones_por_cuenta p WHERE p.conciliacion_id = c.conciliacion_id AND v.reemplazada_por IS NULL) ar ON true LEFT JOIN LATERAL ( SELECT count(*) AS cantidad, max(z.cuando) AS ultimo_en FROM ( SELECT GREATEST(m.fecha_registro, m.actualizado_en) AS cuando FROM movimientos m LEFT JOIN pagos pg ON pg.pago_id = m.pago_id WHERE m.estado::text = 'registrado'::text AND COALESCE(pg.estado_verificacion, ''::character varying)::text <> 'rechazado'::text AND m.fecha >= c.fecha_desde AND m.fecha <= c.fecha_hasta AND ((m.cuenta_id = ANY (pc.cuenta_ids)) OR c.cuenta_id IS NULL AND (m.cuenta_id IN ( SELECT cb.cuenta_id FROM cuentas_bancarias cb WHERE cb.junta_id = c.junta_id AND cb.banco::text = c.banco::text AND cb.tipo::text <> 'caja'::text))) AND NOT (EXISTS ( SELECT 1 FROM conciliaciones_detalle d WHERE d.conciliacion_id = c.conciliacion_id AND d.movimiento_id = m.movimiento_id)) UNION ALL SELECT GREATEST(m.anulado_en, m.actualizado_en) AS "greatest" FROM conciliaciones_detalle d JOIN movimientos m ON m.movimiento_id = d.movimiento_id WHERE d.conciliacion_id = c.conciliacion_id AND d.tipo_linea::text = 'movimiento'::text AND (m.estado::text <> 'registrado'::text OR m.cuenta_id <> d.cuenta_id OR m.fecha < c.fecha_desde OR m.fecha > c.fecha_hasta OR m.monto <> (d.debe + d.haber) OR m.categoria_id <> d.categoria_id)) z) ch ON true`);

export const vwRecaudacionMensual = pgView("vw_recaudacion_mensual", {	juntaId: integer("junta_id"),
	mes: date(),
	emitido: numeric(),
	cobrado: numeric(),
	pendienteVerificar: numeric("pendiente_verificar"),
	porCobrarAlCierre: numeric("por_cobrar_al_cierre"),
	porCobrarCausa: varchar("por_cobrar_causa"),
}).as(sql`WITH meses AS ( SELECT j.junta_id, gs.gs::date AS mes FROM juntas j CROSS JOIN LATERAL ( SELECT LEAST(( SELECT min(c.fecha_emision) AS min FROM cargos c WHERE c.junta_id = j.junta_id), ( SELECT min(p.fecha_pago) AS min FROM pagos p WHERE p.junta_id = j.junta_id)) AS inicio) i CROSS JOIN LATERAL generate_series(date_trunc('month'::text, i.inicio::timestamp with time zone), date_trunc('month'::text, fn_hoy()::timestamp with time zone), '1 mon'::interval) gs(gs) WHERE i.inicio IS NOT NULL ), b AS ( SELECT meses.junta_id, meses.mes, (meses.mes + '1 mon -1 days'::interval)::date AS fin_mes, ((meses.mes + '1 mon'::interval) AT TIME ZONE 'America/Tegucigalpa'::text) AS corte FROM meses ) SELECT b.junta_id, b.mes, ( SELECT COALESCE(sum(c.monto), 0::numeric) AS "coalesce" FROM cargos c WHERE c.junta_id = b.junta_id AND c.estado::text <> 'anulado'::text AND c.fecha_emision >= b.mes AND c.fecha_emision <= b.fin_mes) AS emitido, ( SELECT COALESCE(sum(p.total), 0::numeric) AS "coalesce" FROM pagos p WHERE p.junta_id = b.junta_id AND p.estado::text = 'registrado'::text AND (p.estado_verificacion::text = ANY (ARRAY['verificado'::character varying, 'no_requerida'::character varying]::text[])) AND p.fecha_pago >= b.mes AND p.fecha_pago <= b.fin_mes) AS cobrado, ( SELECT COALESCE(sum(p.total), 0::numeric) AS "coalesce" FROM pagos p WHERE p.junta_id = b.junta_id AND p.estado::text = 'registrado'::text AND p.estado_verificacion::text = 'pendiente'::text AND p.fecha_pago >= b.mes AND p.fecha_pago <= b.fin_mes) AS pendiente_verificar, CASE WHEN f.sin_fecha THEN NULL::numeric ELSE ( SELECT COALESCE(sum(GREATEST(c.monto - COALESCE(ap.aplicado, 0::numeric), 0::numeric)), 0::numeric) AS "coalesce" FROM cargos c LEFT JOIN LATERAL ( SELECT sum(pd.monto_aplicado) AS aplicado FROM pago_detalle pd JOIN pagos p ON p.pago_id = pd.pago_id WHERE pd.cargo_id = c.cargo_id AND p.fecha_pago <= b.fin_mes AND (p.estado::text = 'registrado'::text OR p.anulado_en >= b.corte) AND (p.estado_verificacion::text = 'no_requerida'::text OR p.estado_verificacion::text = 'verificado'::text AND p.verificado_en < b.corte)) ap ON true WHERE c.junta_id = b.junta_id AND c.fecha_emision <= b.fin_mes AND (c.estado::text <> 'anulado'::text OR c.anulado_en >= b.corte)) END AS por_cobrar_al_cierre, CASE WHEN f.sin_fecha THEN 'cargos_anulados_sin_fecha'::text ELSE NULL::text END::character varying AS por_cobrar_causa FROM b CROSS JOIN LATERAL ( SELECT (EXISTS ( SELECT 1 FROM cargos c WHERE c.junta_id = b.junta_id AND c.estado::text = 'anulado'::text AND c.anulado_en IS NULL AND c.fecha_emision <= b.fin_mes)) AS sin_fecha) f`);

export const vwRecaudacionMensualCuenta = pgView("vw_recaudacion_mensual_cuenta", {	juntaId: integer("junta_id"),
	mes: date(),
	cuentaId: integer("cuenta_id"),
	banco: varchar({ length: 80 }),
	cuenta: varchar(),
	cobrado: numeric(),
	pendienteVerificar: numeric("pendiente_verificar"),
}).as(sql`SELECT p.junta_id, date_trunc('month'::text, p.fecha_pago::timestamp with time zone)::date AS mes, p.cuenta_id, cb.banco, COALESCE(cb.numero_cuenta, cb.alias) AS cuenta, COALESCE(sum(p.total) FILTER (WHERE p.estado_verificacion::text = ANY (ARRAY['verificado'::character varying, 'no_requerida'::character varying]::text[])), 0::numeric) AS cobrado, COALESCE(sum(p.total) FILTER (WHERE p.estado_verificacion::text = 'pendiente'::text), 0::numeric) AS pendiente_verificar FROM pagos p LEFT JOIN cuentas_bancarias cb ON cb.cuenta_id = p.cuenta_id WHERE p.estado::text = 'registrado'::text GROUP BY p.junta_id, (date_trunc('month'::text, p.fecha_pago::timestamp with time zone)), p.cuenta_id, cb.banco, cb.numero_cuenta, cb.alias`);

export const vwConexionesTarifa = pgView("vw_conexiones_tarifa", {	juntaId: integer("junta_id"),
	conexionId: integer("conexion_id"),
	codigo: varchar({ length: 10 }),
	abonadoId: integer("abonado_id"),
	abonado: text(),
	fechaNacimiento: date("fecha_nacimiento"),
	edad: integer(),
	esTerceraEdad: boolean("es_tercera_edad"),
	tieneCisterna: boolean("tiene_cisterna"),
	tieneExcepcion: boolean("tiene_excepcion"),
	tipoTarifaId: integer("tipo_tarifa_id"),
	tarifa: varchar({ length: 30 }),
	montoVigente: numeric("monto_vigente", { precision: 12, scale:  2 }),
}).as(sql`SELECT co.junta_id, co.conexion_id, co.codigo, co.abonado_id, concat_ws(' '::text, a.primer_nombre, a.segundo_nombre, a.primer_apellido, a.segundo_apellido) AS abonado, a.fecha_nacimiento, CASE WHEN a.fecha_nacimiento IS NOT NULL THEN fn_edad(a.fecha_nacimiento) ELSE NULL::integer END AS edad, COALESCE(fn_abonado_es_tercera_edad(a.abonado_id), false) AS es_tercera_edad, co.tiene_cisterna, co.tipo_tarifa_id IS NOT NULL AS tiene_excepcion, t.tipo_tarifa_id, t.codigo AS tarifa, tf.monto_mensual AS monto_vigente FROM conexiones co JOIN abonados a ON a.abonado_id = co.abonado_id LEFT JOIN tipos_tarifa t ON t.tipo_tarifa_id = fn_tarifa_conexion(co.conexion_id) LEFT JOIN tarifas tf ON tf.tipo_tarifa_id = t.tipo_tarifa_id AND tf.estado::text = 'activa'::text AND fn_hoy() >= tf.vigente_desde AND (tf.vigente_hasta IS NULL OR fn_hoy() <= tf.vigente_hasta)`);

export const vwAbonadosTerceraEdadSinFecha = pgView("vw_abonados_tercera_edad_sin_fecha", {	juntaId: integer("junta_id"),
	abonadoId: integer("abonado_id"),
	dni: varchar({ length: 15 }),
	abonado: text(),
	tarifa: varchar({ length: 30 }),
}).as(sql`SELECT a.junta_id, a.abonado_id, a.dni, concat_ws(' '::text, a.primer_nombre, a.segundo_nombre, a.primer_apellido, a.segundo_apellido) AS abonado, t.codigo AS tarifa FROM abonados a JOIN tipos_tarifa t ON t.tipo_tarifa_id = a.tipo_tarifa_id WHERE a.fecha_nacimiento IS NULL AND t.requiere_tercera_edad`);

export const vwInvitaciones = pgView("vw_invitaciones", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	invitacionId: bigint("invitacion_id", { mode: "number" }),
	juntaId: integer("junta_id"),
	correo: varchar({ length: 120 }),
	estado: varchar(),
	mensaje: varchar({ length: 300 }),
	creadaPor: integer("creada_por"),
	creadaEn: timestamp("creada_en", { withTimezone: true, mode: 'string' }),
	expiraEn: timestamp("expira_en", { withTimezone: true, mode: 'string' }),
	envios: integer(),
	ultimoEnvioEn: timestamp("ultimo_envio_en", { withTimezone: true, mode: 'string' }),
	aceptadaEn: timestamp("aceptada_en", { withTimezone: true, mode: 'string' }),
	usuarioId: integer("usuario_id"),
	revocadaEn: timestamp("revocada_en", { withTimezone: true, mode: 'string' }),
	revocadaPor: integer("revocada_por"),
	rolesIds: integer("roles_ids"),
}).as(sql`SELECT invitacion_id, junta_id, correo, CASE WHEN estado::text = 'pendiente'::text AND expira_en <= now() THEN 'vencida'::character varying ELSE estado END AS estado, mensaje, creada_por, creada_en, expira_en, envios, ultimo_envio_en, aceptada_en, usuario_id, revocada_en, revocada_por, COALESCE(( SELECT array_agg(ir.rol_id ORDER BY ir.rol_id) AS array_agg FROM invitaciones_roles ir WHERE ir.invitacion_id = i.invitacion_id), ARRAY[]::integer[]) AS roles_ids FROM invitaciones i`);