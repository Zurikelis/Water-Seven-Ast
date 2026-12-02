-- Current sql file was generated after introspecting the database
-- If you want to run this migration please uncomment this code before executing migrations
/*
CREATE TABLE "importacion_abonados" (
	"importacion_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "importacion_abonados_importacion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"lote" varchar(40) NOT NULL,
	"junta_id" integer NOT NULL,
	"fila" integer NOT NULL,
	"codigo" varchar(10),
	"nombre_completo" varchar(200),
	"dni" varchar(20),
	"telefono" varchar(20),
	"correo" varchar(120),
	"calle" varchar(80),
	"meses_adeudados" smallint DEFAULT 0 NOT NULL,
	"estado" varchar(10) DEFAULT 'pendiente' NOT NULL,
	"errores" text,
	"revisar_nombre" boolean DEFAULT false NOT NULL,
	"abonado_id" integer,
	"conexion_id" integer,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_importacion_lote_fila" UNIQUE("fila","junta_id","lote"),
	CONSTRAINT "importacion_abonados_estado_check" CHECK ((estado)::text = ANY ((ARRAY['pendiente'::character varying, 'validada'::character varying, 'rechazada'::character varying, 'importada'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "tarifas" (
	"tarifa_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "tarifas_tarifa_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"tipo_tarifa_id" integer NOT NULL,
	"monto_mensual" numeric(12, 2) NOT NULL,
	"vigente_desde" date NOT NULL,
	"vigente_hasta" date,
	CONSTRAINT "ck_tarifas_vigencia" CHECK ((vigente_hasta IS NULL) OR (vigente_hasta >= vigente_desde)),
	CONSTRAINT "tarifas_monto_mensual_check" CHECK (monto_mensual > (0)::numeric)
);
--> statement-breakpoint
CREATE TABLE "tipos_tarifa" (
	"tipo_tarifa_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "tipos_tarifa_tipo_tarifa_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"junta_id" integer NOT NULL,
	"codigo" varchar(30) NOT NULL,
	"nombre" varchar(60) NOT NULL,
	"descripcion" varchar(200),
	"estado" varchar(10) DEFAULT 'activo' NOT NULL,
	"requiere_tercera_edad" boolean DEFAULT false NOT NULL,
	"requiere_cisterna" boolean DEFAULT false NOT NULL,
	CONSTRAINT "uq_tipos_tarifa_junta_codigo" UNIQUE("codigo","junta_id"),
	CONSTRAINT "uq_tipos_tarifa_junta_nombre" UNIQUE("junta_id","nombre"),
	CONSTRAINT "uq_tipos_tarifa_id_junta" UNIQUE("junta_id","tipo_tarifa_id"),
	CONSTRAINT "tipos_tarifa_estado_check" CHECK ((estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "abonados" (
	"abonado_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "abonados_abonado_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"junta_id" integer NOT NULL,
	"tipo_tarifa_id" integer NOT NULL,
	"dni" varchar(15) NOT NULL,
	"telefono" varchar(20),
	"correo" varchar(120) NOT NULL,
	"estado" varchar(10) DEFAULT 'activo' NOT NULL,
	"fecha_registro" timestamp with time zone DEFAULT now() NOT NULL,
	"primer_nombre" varchar(150) NOT NULL,
	"segundo_nombre" varchar(150),
	"primer_apellido" varchar(150) NOT NULL,
	"segundo_apellido" varchar(150),
	"fecha_nacimiento" date,
	CONSTRAINT "uq_abonados_junta_dni" UNIQUE("dni","junta_id"),
	CONSTRAINT "uq_abonados_id_junta" UNIQUE("abonado_id","junta_id"),
	CONSTRAINT "abonados_estado_check" CHECK ((estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])),
	CONSTRAINT "ck_abonados_dni_formato" CHECK ((dni IS NULL) OR ((dni)::text ~ '^[0-9]{13}$'::text))
);
--> statement-breakpoint
CREATE TABLE "conexiones" (
	"conexion_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "conexiones_conexion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"junta_id" integer NOT NULL,
	"sector_id" integer NOT NULL,
	"calle_id" integer,
	"abonado_id" integer NOT NULL,
	"codigo" varchar(10) NOT NULL,
	"direccion" varchar(200) NOT NULL,
	"estado" varchar(15) DEFAULT 'solicitada' NOT NULL,
	"fecha_solicitud" date DEFAULT CURRENT_DATE NOT NULL,
	"fecha_alta" date,
	"requisitos_completos" boolean DEFAULT false NOT NULL,
	"observaciones" varchar(300),
	"tiene_cisterna" boolean DEFAULT false NOT NULL,
	"tipo_tarifa_id" integer,
	"bloque" varchar(30),
	"numero_casa" varchar(20),
	CONSTRAINT "uq_conexiones_junta_codigo" UNIQUE("codigo","junta_id"),
	CONSTRAINT "uq_conexiones_id_junta" UNIQUE("conexion_id","junta_id"),
	CONSTRAINT "ck_conexiones_alta_requerida" CHECK (((estado)::text <> ALL ((ARRAY['activa'::character varying, 'suspendida'::character varying])::text[])) OR (fecha_alta IS NOT NULL)),
	CONSTRAINT "ck_conexiones_fechas" CHECK ((fecha_alta IS NULL) OR (fecha_alta >= fecha_solicitud)),
	CONSTRAINT "conexiones_estado_check" CHECK ((estado)::text = ANY ((ARRAY['solicitada'::character varying, 'activa'::character varying, 'suspendida'::character varying, 'cancelada'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "interrupciones" (
	"interrupcion_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "interrupciones_interrupcion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"calle_id" integer NOT NULL,
	"motivo" varchar(250) NOT NULL,
	"programada" boolean DEFAULT true NOT NULL,
	"fecha_inicio" timestamp with time zone NOT NULL,
	"fecha_fin" timestamp with time zone,
	"notificada" boolean DEFAULT false NOT NULL,
	"medio_notificacion" varchar(80),
	"usuario_id" integer NOT NULL,
	CONSTRAINT "ck_interrupciones_fechas" CHECK ((fecha_fin IS NULL) OR (fecha_fin > fecha_inicio))
);
--> statement-breakpoint
CREATE TABLE "reclamos" (
	"reclamo_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "reclamos_reclamo_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"conexion_id" integer,
	"tipo" varchar(500) NOT NULL,
	"descripcion" varchar(500) NOT NULL,
	"estado" varchar(12) DEFAULT 'abierto' NOT NULL,
	"fecha" timestamp with time zone DEFAULT now() NOT NULL,
	"respuesta" varchar(500),
	"fecha_respuesta" timestamp with time zone,
	"foto" "bytea",
	"usuario_id" integer NOT NULL,
	"respondido_por" integer,
	"junta_id" integer NOT NULL,
	"categoria" varchar(10) DEFAULT 'reclamo' NOT NULL,
	"datos_formulario" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "ck_reclamos_categoria" CHECK ((categoria)::text = ANY ((ARRAY['reclamo'::character varying, 'solicitud'::character varying, 'consulta'::character varying])::text[])),
	CONSTRAINT "ck_reclamos_resuelto_con_respuesta" CHECK (((estado)::text <> 'resuelto'::text) OR (respuesta IS NOT NULL) OR (fecha_respuesta IS NOT NULL)),
	CONSTRAINT "reclamos_check" CHECK ((fecha_respuesta IS NULL) OR (fecha_respuesta >= fecha)),
	CONSTRAINT "reclamos_estado_check" CHECK ((estado)::text = ANY ((ARRAY['abierto'::character varying, 'en_proceso'::character varying, 'resuelto'::character varying, 'rechazado'::character varying])::text[])),
	CONSTRAINT "reclamos_tipo_check" CHECK ((tipo)::text = ANY (ARRAY[('fuga'::character varying)::text, ('sin_agua'::character varying)::text, ('calidad'::character varying)::text, ('cobro'::character varying)::text, ('derrame'::character varying)::text, ('valvula'::character varying)::text, ('distribucion'::character varying)::text, ('otro'::character varying)::text]))
);
--> statement-breakpoint
CREATE TABLE "cargos" (
	"cargo_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "cargos_cargo_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"junta_id" integer NOT NULL,
	"conexion_id" integer NOT NULL,
	"tipo" varchar(25) NOT NULL,
	"periodo" date,
	"descripcion" varchar(200),
	"monto" numeric(12, 2) NOT NULL,
	"fecha_emision" date DEFAULT CURRENT_DATE NOT NULL,
	"fecha_vencimiento" date NOT NULL,
	"estado" varchar(10) DEFAULT 'pendiente' NOT NULL,
	"usuario_id" integer NOT NULL,
	"tarifa_id" integer,
	"anulado_por" integer,
	"anulado_en" timestamp with time zone,
	"motivo_anulacion" varchar(200),
	CONSTRAINT "cargos_cargo_id_conexion_id_key" UNIQUE("cargo_id","conexion_id"),
	CONSTRAINT "cargos_check" CHECK (fecha_vencimiento >= fecha_emision),
	CONSTRAINT "cargos_check1" CHECK (((tipo)::text <> 'mensualidad'::text) OR (periodo IS NOT NULL)),
	CONSTRAINT "cargos_estado_check" CHECK ((estado)::text = ANY ((ARRAY['pendiente'::character varying, 'parcial'::character varying, 'pagado'::character varying, 'anulado'::character varying])::text[])),
	CONSTRAINT "cargos_monto_check" CHECK (monto > (0)::numeric),
	CONSTRAINT "cargos_tipo_check" CHECK ((tipo)::text = ANY ((ARRAY['mensualidad'::character varying, 'reconexion'::character varying, 'pegue'::character varying, 'multa'::character varying])::text[])),
	CONSTRAINT "ck_cargos_periodo_dia1" CHECK ((periodo IS NULL) OR (EXTRACT(day FROM periodo) = (1)::numeric)),
	CONSTRAINT "ck_cargos_periodo_solo_mensual" CHECK (((tipo)::text = 'mensualidad'::text) OR (periodo IS NULL))
);
--> statement-breakpoint
CREATE TABLE "sectores" (
	"sector_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sectores_sector_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"junta_id" integer NOT NULL,
	"nombre" varchar(80) NOT NULL,
	"estado" varchar(10) DEFAULT 'activo' NOT NULL,
	CONSTRAINT "uq_sectores_junta_nombre" UNIQUE("junta_id","nombre"),
	CONSTRAINT "uq_sectores_id_junta" UNIQUE("junta_id","sector_id"),
	CONSTRAINT "sectores_estado_check" CHECK ((estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"rol_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "roles_rol_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"junta_id" integer NOT NULL,
	"codigo" varchar(30) NOT NULL,
	"nombre" varchar(60) NOT NULL,
	"descripcion" varchar(200),
	"estado" varchar(10) DEFAULT 'activo' NOT NULL,
	CONSTRAINT "uq_roles_id_junta" UNIQUE("junta_id","rol_id"),
	CONSTRAINT "uq_roles_junta_codigo" UNIQUE("codigo","junta_id"),
	CONSTRAINT "roles_estado_check" CHECK ((estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "calles" (
	"calle_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "calles_calle_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"sector_id" integer NOT NULL,
	"nombre" varchar(80) NOT NULL,
	"estado" varchar(10) DEFAULT 'activo' NOT NULL,
	CONSTRAINT "uq_calles_sector_nombre" UNIQUE("nombre","sector_id"),
	CONSTRAINT "uq_calles_id_sector" UNIQUE("calle_id","sector_id"),
	CONSTRAINT "calles_estado_check" CHECK ((estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "usuarios_roles" (
	"usuario_rol_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "usuarios_roles_usuario_rol_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"usuario_id" integer NOT NULL,
	"rol_id" integer NOT NULL,
	"junta_id" integer NOT NULL,
	CONSTRAINT "uq_usuarios_roles" UNIQUE("rol_id","usuario_id")
);
--> statement-breakpoint
CREATE TABLE "suspensiones" (
	"suspension_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "suspensiones_suspension_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"conexion_id" integer NOT NULL,
	"fecha_suspension" date DEFAULT CURRENT_DATE NOT NULL,
	"motivo" varchar(200) NOT NULL,
	"meses_adeudados" smallint,
	"fecha_reconexion" date,
	"usuario_id" integer NOT NULL,
	"usuario_reconexion_id" integer,
	"cargo_reconexion_id" bigint,
	CONSTRAINT "ck_suspensiones_fechas" CHECK ((fecha_reconexion IS NULL) OR (fecha_reconexion >= fecha_suspension)),
	CONSTRAINT "suspensiones_meses_adeudados_check" CHECK ((meses_adeudados IS NULL) OR (meses_adeudados >= 0))
);
--> statement-breakpoint
CREATE TABLE "saldos_bancarios" (
	"saldo_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "saldos_bancarios_saldo_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"cuenta_id" integer NOT NULL,
	"fecha_corte" date NOT NULL,
	"saldo" numeric(14, 2) NOT NULL,
	"usuario_id" integer NOT NULL,
	CONSTRAINT "saldos_bancarios_cuenta_id_fecha_corte_key" UNIQUE("cuenta_id","fecha_corte")
);
--> statement-breakpoint
CREATE TABLE "juntas" (
	"junta_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "juntas_junta_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nombre" varchar(150) NOT NULL,
	"direccion" varchar(250),
	"personeria_juridica" varchar(100),
	"telefono" varchar(20),
	"correo" varchar(120),
	"logo" "bytea",
	"estado" varchar(10) DEFAULT 'activo' NOT NULL,
	"fecha_creacion" timestamp with time zone DEFAULT now() NOT NULL,
	"meses_suspension" smallint DEFAULT 3 NOT NULL,
	"costo_reconexion" numeric(12, 2) DEFAULT '0' NOT NULL,
	"costo_pegue" numeric(12, 2) DEFAULT '0' NOT NULL,
	"dia_vencimiento_mes" smallint DEFAULT 15 NOT NULL,
	"etiqueta_ubicacion" varchar(10) DEFAULT 'calle' NOT NULL,
	"distribucion_ciclo_dias" smallint,
	"distribucion_horas_turno" numeric(4, 2),
	"distribucion_fecha_base" date,
	"distribucion_hora_inicio" time DEFAULT '06:00:00' NOT NULL,
	"edad_tercera_edad" smallint DEFAULT 60 NOT NULL,
	CONSTRAINT "ck_juntas_distribucion" CHECK (((distribucion_ciclo_dias IS NULL) OR ((distribucion_ciclo_dias >= 1) AND (distribucion_ciclo_dias <= 30))) AND ((distribucion_horas_turno IS NULL) OR ((distribucion_horas_turno > (0)::numeric) AND (distribucion_horas_turno <= (24)::numeric)))),
	CONSTRAINT "ck_juntas_edad_tercera_edad" CHECK ((edad_tercera_edad >= 50) AND (edad_tercera_edad <= 90)),
	CONSTRAINT "ck_juntas_etiqueta_ubicacion" CHECK ((etiqueta_ubicacion)::text = ANY ((ARRAY['calle'::character varying, 'bloque'::character varying])::text[])),
	CONSTRAINT "juntas_costo_pegue_check" CHECK (costo_pegue >= (0)::numeric),
	CONSTRAINT "juntas_costo_reconexion_check" CHECK (costo_reconexion >= (0)::numeric),
	CONSTRAINT "juntas_dia_vencimiento_mes_check" CHECK ((dia_vencimiento_mes >= 1) AND (dia_vencimiento_mes <= 28)),
	CONSTRAINT "juntas_estado_check" CHECK ((estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])),
	CONSTRAINT "juntas_meses_suspension_check" CHECK (meses_suspension > 0)
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"usuario_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "usuarios_usuario_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"usuario" varchar(50) NOT NULL,
	"junta_id" integer NOT NULL,
	"correo" varchar(120) NOT NULL,
	"contrasena_hash" varchar(255) NOT NULL,
	"primer_nombre" varchar(150) NOT NULL,
	"segundo_nombre" varchar(150),
	"primer_apellido" varchar(150) NOT NULL,
	"segundo_apellido" varchar(150),
	"estado" varchar(10) DEFAULT 'activo' NOT NULL,
	"debe_cambiar_password" boolean DEFAULT true NOT NULL,
	"ultimo_acceso" timestamp with time zone,
	"fecha_creacion" timestamp with time zone DEFAULT now() NOT NULL,
	"auth_version" integer DEFAULT 1 NOT NULL,
	"dni" varchar(13) NOT NULL,
	CONSTRAINT "usuarios_usuario_key" UNIQUE("usuario"),
	CONSTRAINT "usuarios_correo_key" UNIQUE("correo"),
	CONSTRAINT "uq_usuarios_id_junta" UNIQUE("junta_id","usuario_id"),
	CONSTRAINT "ck_usuarios_dni_formato" CHECK ((dni)::text ~ '^[0-9]{13}$'::text),
	CONSTRAINT "usuarios_estado_check" CHECK ((estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "pago_detalle" (
	"pago_detalle_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "pago_detalle_pago_detalle_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"pago_id" bigint NOT NULL,
	"cargo_id" bigint NOT NULL,
	"conexion_id" integer NOT NULL,
	"monto_aplicado" numeric(12, 2) NOT NULL,
	CONSTRAINT "pago_detalle_pago_id_cargo_id_key" UNIQUE("cargo_id","pago_id"),
	CONSTRAINT "pago_detalle_monto_aplicado_check" CHECK (monto_aplicado > (0)::numeric)
);
--> statement-breakpoint
CREATE TABLE "categorias_financieras" (
	"categoria_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "categorias_financieras_categoria_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nombre" varchar(80) NOT NULL,
	"tipo" varchar(7) NOT NULL,
	"estado" varchar(10) DEFAULT 'activo' NOT NULL,
	CONSTRAINT "categorias_financieras_nombre_tipo_key" UNIQUE("nombre","tipo"),
	CONSTRAINT "categorias_financieras_estado_check" CHECK ((estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])),
	CONSTRAINT "categorias_financieras_tipo_check" CHECK ((tipo)::text = ANY ((ARRAY['ingreso'::character varying, 'egreso'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "mantenimientos" (
	"mantenimiento_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "mantenimientos_mantenimiento_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"junta_id" integer NOT NULL,
	"sector_id" integer,
	"movimiento_id" bigint,
	"titulo" varchar(150) NOT NULL,
	"descripcion" varchar(500),
	"tipo" varchar(10) NOT NULL,
	"fecha_reporte" date DEFAULT CURRENT_DATE NOT NULL,
	"fecha_resolucion" date,
	"estado" varchar(12) DEFAULT 'pendiente' NOT NULL,
	"costo" numeric(12, 2) DEFAULT '0' NOT NULL,
	"responsable" varchar(100),
	"foto" "bytea",
	"usuario_id" integer NOT NULL,
	CONSTRAINT "mantenimientos_check" CHECK ((fecha_resolucion IS NULL) OR (fecha_resolucion >= fecha_reporte)),
	CONSTRAINT "mantenimientos_costo_check" CHECK (costo >= (0)::numeric),
	CONSTRAINT "mantenimientos_estado_check" CHECK ((estado)::text = ANY ((ARRAY['pendiente'::character varying, 'en_proceso'::character varying, 'resuelto'::character varying, 'cancelado'::character varying])::text[])),
	CONSTRAINT "mantenimientos_tipo_check" CHECK ((tipo)::text = ANY ((ARRAY['preventivo'::character varying, 'correctivo'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "auth_recuperaciones" (
	"recuperacion_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "auth_recuperaciones_recuperacion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"usuario_id" integer NOT NULL,
	"auth_version" integer NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_en" timestamp with time zone NOT NULL,
	"usado_en" timestamp with time zone,
	CONSTRAINT "auth_recuperaciones_token_hash_key" UNIQUE("token_hash"),
	CONSTRAINT "ck_auth_recuperaciones_vigencia" CHECK (expira_en > creado_en)
);
--> statement-breakpoint
CREATE TABLE "auth_sesiones" (
	"sesion_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" integer NOT NULL,
	"auth_version" integer NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_uso" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_en" timestamp with time zone NOT NULL,
	"revocada_en" timestamp with time zone,
	CONSTRAINT "ck_auth_sesiones_vigencia" CHECK (expira_en > creada_en)
);
--> statement-breakpoint
CREATE TABLE "solicitudes_registro_junta" (
	"solicitud_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "solicitudes_registro_junta_solicitud_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"junta_nombre" varchar(150) NOT NULL,
	"junta_direccion" varchar(250),
	"junta_telefono" varchar(20),
	"junta_correo" varchar(120),
	"primer_nombre" varchar(150) NOT NULL,
	"segundo_nombre" varchar(150),
	"primer_apellido" varchar(150) NOT NULL,
	"segundo_apellido" varchar(150),
	"correo" varchar(120) NOT NULL,
	"estado" varchar(10) DEFAULT 'pendiente' NOT NULL,
	"fecha_solicitud" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_solicitud" "inet",
	"resuelto_por" integer,
	"resuelto_en" timestamp with time zone,
	"motivo_rechazo" varchar(200),
	"junta_id" integer,
	CONSTRAINT "ck_solicitud_aprobada" CHECK (((estado)::text <> 'aprobada'::text) OR ((junta_id IS NOT NULL) AND (resuelto_por IS NOT NULL) AND (resuelto_en IS NOT NULL))),
	CONSTRAINT "ck_solicitud_correo_sin_espacios" CHECK ((correo)::text = btrim((correo)::text)),
	CONSTRAINT "ck_solicitud_rechazada" CHECK (((estado)::text <> 'rechazada'::text) OR ((motivo_rechazo IS NOT NULL) AND (length(btrim((motivo_rechazo)::text)) > 0))),
	CONSTRAINT "ck_solicitud_resolucion" CHECK ((((estado)::text = 'pendiente'::text) AND (resuelto_por IS NULL) AND (resuelto_en IS NULL)) OR (((estado)::text <> 'pendiente'::text) AND (resuelto_por IS NOT NULL) AND (resuelto_en IS NOT NULL))),
	CONSTRAINT "solicitudes_registro_junta_correo_check" CHECK (length(btrim((correo)::text)) > 0),
	CONSTRAINT "solicitudes_registro_junta_estado_check" CHECK ((estado)::text = ANY ((ARRAY['pendiente'::character varying, 'aprobada'::character varying, 'rechazada'::character varying])::text[])),
	CONSTRAINT "solicitudes_registro_junta_junta_nombre_check" CHECK (length(btrim((junta_nombre)::text)) > 0),
	CONSTRAINT "solicitudes_registro_junta_primer_apellido_check" CHECK (length(btrim((primer_apellido)::text)) > 0),
	CONSTRAINT "solicitudes_registro_junta_primer_nombre_check" CHECK (length(btrim((primer_nombre)::text)) > 0)
);
--> statement-breakpoint
CREATE TABLE "movimientos" (
	"movimiento_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "movimientos_movimiento_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"categoria_id" integer NOT NULL,
	"cuenta_id" integer NOT NULL,
	"pago_id" bigint,
	"fecha" date DEFAULT CURRENT_DATE NOT NULL,
	"monto" numeric(12, 2) NOT NULL,
	"descripcion" varchar(250) NOT NULL,
	"comprobante_ref" varchar(60),
	"estado" varchar(10) DEFAULT 'registrado' NOT NULL,
	"usuario_id" integer NOT NULL,
	"fecha_registro" timestamp with time zone DEFAULT now() NOT NULL,
	"anulado_por" integer,
	"anulado_en" timestamp with time zone,
	"motivo_anulacion" varchar(200),
	CONSTRAINT "movimientos_estado_check" CHECK ((estado)::text = ANY ((ARRAY['registrado'::character varying, 'anulado'::character varying])::text[])),
	CONSTRAINT "movimientos_monto_check" CHECK (monto > (0)::numeric)
);
--> statement-breakpoint
CREATE TABLE "mapeo_cargo_categoria" (
	"tipo_cargo" varchar(25) PRIMARY KEY NOT NULL,
	"categoria_id" integer NOT NULL,
	CONSTRAINT "mapeo_cargo_categoria_tipo_cargo_check" CHECK ((tipo_cargo)::text = ANY ((ARRAY['mensualidad'::character varying, 'reconexion'::character varying, 'pegue'::character varying, 'multa'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "bitacora" (
	"bitacora_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "bitacora_bitacora_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"junta_id" integer,
	"usuario_id" integer,
	"accion" varchar(40) NOT NULL,
	"tabla" varchar(60),
	"registro_id" bigint,
	"detalle" jsonb,
	"ip_origen" varchar(45),
	"fecha" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pagos" (
	"pago_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "pagos_pago_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"conexion_id" integer NOT NULL,
	"numero_recibo" varchar(30) NOT NULL,
	"fecha_pago" date DEFAULT CURRENT_DATE NOT NULL,
	"total" numeric(12, 2) NOT NULL,
	"metodo" varchar(15) NOT NULL,
	"referencia_comprobante" varchar(60),
	"estado" varchar(10) DEFAULT 'registrado' NOT NULL,
	"descripcion" varchar(200),
	"usuario_id" integer NOT NULL,
	"fecha_registro" timestamp with time zone DEFAULT now() NOT NULL,
	"junta_id" integer NOT NULL,
	"serie" varchar(10) DEFAULT 'SIS' NOT NULL,
	"cuenta_id" integer,
	"estado_verificacion" varchar(12) DEFAULT 'no_requerida' NOT NULL,
	"verificado_por" integer,
	"verificado_en" timestamp with time zone,
	"anulado_por" integer,
	"anulado_en" timestamp with time zone,
	"motivo_anulacion" varchar(200),
	"clave_idempotencia" uuid,
	CONSTRAINT "pagos_pago_id_conexion_id_key" UNIQUE("conexion_id","pago_id"),
	CONSTRAINT "ck_pagos_anulacion" CHECK (((estado)::text <> 'anulado'::text) OR ((anulado_en IS NOT NULL) AND (motivo_anulacion IS NOT NULL))),
	CONSTRAINT "ck_pagos_verificacion" CHECK (((estado_verificacion)::text = ANY ((ARRAY['no_requerida'::character varying, 'pendiente'::character varying, 'verificado'::character varying, 'rechazado'::character varying])::text[])) AND (((estado_verificacion)::text <> 'verificado'::text) OR ((verificado_por IS NOT NULL) AND (verificado_en IS NOT NULL)))),
	CONSTRAINT "pagos_check" CHECK (((metodo)::text = 'efectivo'::text) OR (referencia_comprobante IS NOT NULL)),
	CONSTRAINT "pagos_estado_check" CHECK ((estado)::text = ANY ((ARRAY['registrado'::character varying, 'anulado'::character varying])::text[])),
	CONSTRAINT "pagos_metodo_check" CHECK ((metodo)::text = ANY ((ARRAY['efectivo'::character varying, 'transferencia'::character varying, 'deposito'::character varying, 'cheque'::character varying])::text[])),
	CONSTRAINT "pagos_total_check" CHECK (total > (0)::numeric)
);
--> statement-breakpoint
CREATE TABLE "permisos" (
	"permiso_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "permisos_permiso_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"codigo" varchar(60) NOT NULL,
	"descripcion" varchar(200),
	CONSTRAINT "permisos_codigo_key" UNIQUE("codigo"),
	CONSTRAINT "ck_permisos_codigo" CHECK ((codigo)::text ~ '^[a-z]+\.[a-z_]+$'::text)
);
--> statement-breakpoint
CREATE TABLE "auth_refresh_tokens" (
	"refresh_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "auth_refresh_tokens_refresh_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"sesion_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_en" timestamp with time zone NOT NULL,
	"consumido_en" timestamp with time zone,
	CONSTRAINT "auth_refresh_tokens_token_hash_key" UNIQUE("token_hash"),
	CONSTRAINT "ck_auth_refresh_vigencia" CHECK (expira_en > creado_en)
);
--> statement-breakpoint
CREATE TABLE "usuarios_fotos" (
	"usuario_id" integer PRIMARY KEY NOT NULL,
	"bucket" varchar(63) DEFAULT 'fotos-perfil' NOT NULL,
	"clave" varchar(255) NOT NULL,
	"tipo" varchar(10) NOT NULL,
	"tamano_bytes" integer NOT NULL,
	"actualizada_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_usuarios_fotos_objeto" UNIQUE("bucket","clave"),
	CONSTRAINT "ck_usuarios_fotos_tamano" CHECK ((tamano_bytes >= 1) AND (tamano_bytes <= 2097152)),
	CONSTRAINT "ck_usuarios_fotos_tipo" CHECK ((tipo)::text = ANY ((ARRAY['image/jpeg'::character varying, 'image/png'::character varying, 'image/webp'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "invitaciones" (
	"invitacion_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "invitaciones_invitacion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"junta_id" integer NOT NULL,
	"correo" varchar(120) NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"estado" varchar(10) DEFAULT 'pendiente' NOT NULL,
	"mensaje" varchar(300),
	"creada_por" integer NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_en" timestamp with time zone NOT NULL,
	"envios" integer DEFAULT 1 NOT NULL,
	"ultimo_envio_en" timestamp with time zone DEFAULT now() NOT NULL,
	"aceptada_en" timestamp with time zone,
	"usuario_id" integer,
	"revocada_en" timestamp with time zone,
	"revocada_por" integer,
	CONSTRAINT "uq_invitaciones_token_hash" UNIQUE("token_hash"),
	CONSTRAINT "uq_invitaciones_id_junta" UNIQUE("invitacion_id","junta_id"),
	CONSTRAINT "ck_invitaciones_coherencia_estado" CHECK ((((estado)::text = 'pendiente'::text) AND (aceptada_en IS NULL) AND (usuario_id IS NULL) AND (revocada_en IS NULL) AND (revocada_por IS NULL)) OR (((estado)::text = 'aceptada'::text) AND (aceptada_en IS NOT NULL) AND (usuario_id IS NOT NULL) AND (revocada_en IS NULL) AND (revocada_por IS NULL)) OR (((estado)::text = 'revocada'::text) AND (revocada_en IS NOT NULL) AND (revocada_por IS NOT NULL) AND (aceptada_en IS NULL) AND (usuario_id IS NULL))),
	CONSTRAINT "ck_invitaciones_correo_formato" CHECK ((correo)::text ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'::text),
	CONSTRAINT "ck_invitaciones_correo_normalizado" CHECK ((correo)::text = lower(btrim((correo)::text))),
	CONSTRAINT "ck_invitaciones_envios" CHECK ((envios >= 1) AND (envios <= 6)),
	CONSTRAINT "ck_invitaciones_estado" CHECK ((estado)::text = ANY ((ARRAY['pendiente'::character varying, 'aceptada'::character varying, 'revocada'::character varying])::text[])),
	CONSTRAINT "ck_invitaciones_expira" CHECK (expira_en > creada_en),
	CONSTRAINT "ck_invitaciones_mensaje" CHECK ((mensaje IS NULL) OR (char_length((mensaje)::text) <= 300)),
	CONSTRAINT "ck_invitaciones_token_hash_formato" CHECK ((token_hash)::text ~ '^[0-9a-f]{64}$'::text)
);
--> statement-breakpoint
CREATE TABLE "cuentas_bancarias" (
	"cuenta_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "cuentas_bancarias_cuenta_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"junta_id" integer NOT NULL,
	"banco" varchar(80),
	"numero_cuenta" varchar(30),
	"tipo" varchar(10) NOT NULL,
	"alias" varchar(60),
	"estado" varchar(10) DEFAULT 'activo' NOT NULL,
	"saldo_inicial" numeric(14, 2) DEFAULT '0' NOT NULL,
	CONSTRAINT "uq_cuentas_id_junta" UNIQUE("cuenta_id","junta_id"),
	CONSTRAINT "cuentas_bancarias_check" CHECK (((tipo)::text = 'caja'::text) OR ((banco IS NOT NULL) AND (numero_cuenta IS NOT NULL))),
	CONSTRAINT "cuentas_bancarias_estado_check" CHECK ((estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])),
	CONSTRAINT "cuentas_bancarias_tipo_check" CHECK ((tipo)::text = ANY ((ARRAY['ahorro'::character varying, 'corriente'::character varying, 'caja'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "distribucion_programada" (
	"distribucion_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "distribucion_programada_distribucion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"junta_id" integer NOT NULL,
	"sector_id" integer NOT NULL,
	"fecha" date NOT NULL,
	"hora_inicio" time NOT NULL,
	"hora_fin" time NOT NULL,
	"estado" varchar(12) DEFAULT 'programada' NOT NULL,
	"inicio_real" timestamp with time zone,
	"fin_real" timestamp with time zone,
	"inicio_marcado_por" integer,
	"fin_marcado_por" integer,
	"observaciones" varchar(200),
	CONSTRAINT "uq_distribucion_turno" UNIQUE("fecha","hora_inicio","sector_id"),
	CONSTRAINT "ck_distribucion_horas" CHECK (hora_fin > hora_inicio),
	CONSTRAINT "ck_distribucion_real" CHECK ((fin_real IS NULL) OR ((inicio_real IS NOT NULL) AND (fin_real >= inicio_real))),
	CONSTRAINT "distribucion_programada_estado_check" CHECK ((estado)::text = ANY ((ARRAY['programada'::character varying, 'en_curso'::character varying, 'completada'::character varying, 'cancelada'::character varying])::text[]))
);
--> statement-breakpoint
CREATE TABLE "tipos_infraccion" (
	"tipo_infraccion_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "tipos_infraccion_tipo_infraccion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"junta_id" integer NOT NULL,
	"codigo" varchar(30) NOT NULL,
	"nombre" varchar(80) NOT NULL,
	"monto_sugerido" numeric(12, 2),
	"estado" varchar(10) DEFAULT 'activo' NOT NULL,
	CONSTRAINT "uq_tipos_infraccion_id_junta" UNIQUE("junta_id","tipo_infraccion_id"),
	CONSTRAINT "uq_tipos_infraccion_junta_codigo" UNIQUE("codigo","junta_id"),
	CONSTRAINT "tipos_infraccion_estado_check" CHECK ((estado)::text = ANY ((ARRAY['activo'::character varying, 'inactivo'::character varying])::text[])),
	CONSTRAINT "tipos_infraccion_monto_sugerido_check" CHECK ((monto_sugerido IS NULL) OR (monto_sugerido > (0)::numeric))
);
--> statement-breakpoint
CREATE TABLE "infracciones" (
	"infraccion_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "infracciones_infraccion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"junta_id" integer NOT NULL,
	"conexion_id" integer NOT NULL,
	"tipo_infraccion_id" integer NOT NULL,
	"fecha" date DEFAULT CURRENT_DATE NOT NULL,
	"descripcion" varchar(300),
	"evidencia_url" varchar(300),
	"monto" numeric(12, 2) NOT NULL,
	"cargo_id" bigint,
	"estado" varchar(10) DEFAULT 'cobrada' NOT NULL,
	"usuario_id" integer NOT NULL,
	"fecha_registro" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_infracciones_cargo" UNIQUE("cargo_id"),
	CONSTRAINT "infracciones_estado_check" CHECK ((estado)::text = ANY ((ARRAY['registrada'::character varying, 'cobrada'::character varying, 'anulada'::character varying])::text[])),
	CONSTRAINT "infracciones_monto_check" CHECK (monto > (0)::numeric)
);
--> statement-breakpoint
CREATE TABLE "roles_permisos" (
	"rol_id" integer NOT NULL,
	"permiso_id" integer NOT NULL,
	CONSTRAINT "roles_permisos_pkey" PRIMARY KEY("permiso_id","rol_id")
);
--> statement-breakpoint
CREATE TABLE "invitaciones_roles" (
	"invitacion_id" bigint NOT NULL,
	"junta_id" integer NOT NULL,
	"rol_id" integer NOT NULL,
	CONSTRAINT "pk_invitaciones_roles" PRIMARY KEY("invitacion_id","rol_id")
);
--> statement-breakpoint
CREATE TABLE "contadores_recibo" (
	"junta_id" integer NOT NULL,
	"serie" varchar(10) NOT NULL,
	"ultimo" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "contadores_recibo_pkey" PRIMARY KEY("junta_id","serie"),
	CONSTRAINT "contadores_recibo_ultimo_check" CHECK (ultimo >= 0)
);
--> statement-breakpoint
ALTER TABLE "importacion_abonados" ADD CONSTRAINT "importacion_abonados_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "tarifas" ADD CONSTRAINT "tarifas_tipo_tarifa_id_fkey" FOREIGN KEY (tipo_tarifa_id) REFERENCES tipos_tarifa(tipo_tarifa_id);--> statement-breakpoint
ALTER TABLE "tipos_tarifa" ADD CONSTRAINT "tipos_tarifa_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "abonados" ADD CONSTRAINT "abonados_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "abonados" ADD CONSTRAINT "fk_abonados_tipo_tarifa" FOREIGN KEY (tipo_tarifa_id, junta_id) REFERENCES tipos_tarifa(tipo_tarifa_id, junta_id);--> statement-breakpoint
ALTER TABLE "conexiones" ADD CONSTRAINT "conexiones_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "conexiones" ADD CONSTRAINT "fk_conexiones_abonados" FOREIGN KEY (abonado_id, junta_id) REFERENCES abonados(abonado_id, junta_id);--> statement-breakpoint
ALTER TABLE "conexiones" ADD CONSTRAINT "fk_conexiones_calles" FOREIGN KEY (calle_id, sector_id) REFERENCES calles(calle_id, sector_id);--> statement-breakpoint
ALTER TABLE "conexiones" ADD CONSTRAINT "fk_conexiones_sectores" FOREIGN KEY (sector_id, junta_id) REFERENCES sectores(sector_id, junta_id);--> statement-breakpoint
ALTER TABLE "conexiones" ADD CONSTRAINT "fk_conexiones_tipo_tarifa" FOREIGN KEY (tipo_tarifa_id, junta_id) REFERENCES tipos_tarifa(tipo_tarifa_id, junta_id);--> statement-breakpoint
ALTER TABLE "interrupciones" ADD CONSTRAINT "interrupciones_calle_id_fkey" FOREIGN KEY (calle_id) REFERENCES calles(calle_id);--> statement-breakpoint
ALTER TABLE "interrupciones" ADD CONSTRAINT "interrupciones_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "reclamos" ADD CONSTRAINT "fk_reclamos_conexion_junta" FOREIGN KEY (conexion_id, junta_id) REFERENCES conexiones(conexion_id, junta_id);--> statement-breakpoint
ALTER TABLE "reclamos" ADD CONSTRAINT "fk_reclamos_junta" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "reclamos" ADD CONSTRAINT "reclamos_respondido_por_fkey" FOREIGN KEY (respondido_por) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "reclamos" ADD CONSTRAINT "reclamos_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "cargos" ADD CONSTRAINT "cargos_anulado_por_fkey" FOREIGN KEY (anulado_por) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "cargos" ADD CONSTRAINT "cargos_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "cargos" ADD CONSTRAINT "cargos_tarifa_id_fkey" FOREIGN KEY (tarifa_id) REFERENCES tarifas(tarifa_id);--> statement-breakpoint
ALTER TABLE "cargos" ADD CONSTRAINT "cargos_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "cargos" ADD CONSTRAINT "fk_cargo_conexion" FOREIGN KEY (conexion_id, junta_id) REFERENCES conexiones(conexion_id, junta_id);--> statement-breakpoint
ALTER TABLE "sectores" ADD CONSTRAINT "sectores_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "roles" ADD CONSTRAINT "roles_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "calles" ADD CONSTRAINT "calles_sector_id_fkey" FOREIGN KEY (sector_id) REFERENCES sectores(sector_id);--> statement-breakpoint
ALTER TABLE "usuarios_roles" ADD CONSTRAINT "fk_usuarios_roles_rol_junta" FOREIGN KEY (rol_id, junta_id) REFERENCES roles(rol_id, junta_id);--> statement-breakpoint
ALTER TABLE "usuarios_roles" ADD CONSTRAINT "fk_usuarios_roles_usuario_junta" FOREIGN KEY (usuario_id, junta_id) REFERENCES usuarios(usuario_id, junta_id);--> statement-breakpoint
ALTER TABLE "suspensiones" ADD CONSTRAINT "fk_suspensiones_cargo_reconexion" FOREIGN KEY (cargo_reconexion_id, conexion_id) REFERENCES cargos(cargo_id, conexion_id);--> statement-breakpoint
ALTER TABLE "suspensiones" ADD CONSTRAINT "suspensiones_conexion_id_fkey" FOREIGN KEY (conexion_id) REFERENCES conexiones(conexion_id);--> statement-breakpoint
ALTER TABLE "suspensiones" ADD CONSTRAINT "suspensiones_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "suspensiones" ADD CONSTRAINT "suspensiones_usuario_reconexion_id_fkey" FOREIGN KEY (usuario_reconexion_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "saldos_bancarios" ADD CONSTRAINT "saldos_bancarios_cuenta_id_fkey" FOREIGN KEY (cuenta_id) REFERENCES cuentas_bancarias(cuenta_id);--> statement-breakpoint
ALTER TABLE "saldos_bancarios" ADD CONSTRAINT "saldos_bancarios_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "pago_detalle" ADD CONSTRAINT "fk_detalle_cargo" FOREIGN KEY (cargo_id, conexion_id) REFERENCES cargos(cargo_id, conexion_id);--> statement-breakpoint
ALTER TABLE "pago_detalle" ADD CONSTRAINT "fk_detalle_pago" FOREIGN KEY (pago_id, conexion_id) REFERENCES pagos(pago_id, conexion_id);--> statement-breakpoint
ALTER TABLE "mantenimientos" ADD CONSTRAINT "fk_mantenimiento_sector" FOREIGN KEY (sector_id, junta_id) REFERENCES sectores(sector_id, junta_id);--> statement-breakpoint
ALTER TABLE "mantenimientos" ADD CONSTRAINT "mantenimientos_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "mantenimientos" ADD CONSTRAINT "mantenimientos_movimiento_id_fkey" FOREIGN KEY (movimiento_id) REFERENCES movimientos(movimiento_id);--> statement-breakpoint
ALTER TABLE "mantenimientos" ADD CONSTRAINT "mantenimientos_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "auth_recuperaciones" ADD CONSTRAINT "auth_recuperaciones_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "auth_sesiones" ADD CONSTRAINT "auth_sesiones_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "solicitudes_registro_junta" ADD CONSTRAINT "solicitudes_registro_junta_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "solicitudes_registro_junta" ADD CONSTRAINT "solicitudes_registro_junta_resuelto_por_fkey" FOREIGN KEY (resuelto_por) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_anulado_por_fkey" FOREIGN KEY (anulado_por) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_categoria_id_fkey" FOREIGN KEY (categoria_id) REFERENCES categorias_financieras(categoria_id);--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_cuenta_id_fkey" FOREIGN KEY (cuenta_id) REFERENCES cuentas_bancarias(cuenta_id);--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_pago_id_fkey" FOREIGN KEY (pago_id) REFERENCES pagos(pago_id);--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "mapeo_cargo_categoria" ADD CONSTRAINT "mapeo_cargo_categoria_categoria_id_fkey" FOREIGN KEY (categoria_id) REFERENCES categorias_financieras(categoria_id);--> statement-breakpoint
ALTER TABLE "bitacora" ADD CONSTRAINT "bitacora_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "bitacora" ADD CONSTRAINT "bitacora_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "fk_pagos_conexion_junta" FOREIGN KEY (conexion_id, junta_id) REFERENCES conexiones(conexion_id, junta_id);--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "fk_pagos_cuenta_junta" FOREIGN KEY (cuenta_id, junta_id) REFERENCES cuentas_bancarias(cuenta_id, junta_id);--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_anulado_por_fkey" FOREIGN KEY (anulado_por) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_conexion_id_fkey" FOREIGN KEY (conexion_id) REFERENCES conexiones(conexion_id);--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "pagos" ADD CONSTRAINT "pagos_verificado_por_fkey" FOREIGN KEY (verificado_por) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "auth_refresh_tokens" ADD CONSTRAINT "auth_refresh_tokens_sesion_id_fkey" FOREIGN KEY (sesion_id) REFERENCES auth_sesiones(sesion_id) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "usuarios_fotos" ADD CONSTRAINT "usuarios_fotos_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "invitaciones" ADD CONSTRAINT "invitaciones_creada_por_fkey" FOREIGN KEY (creada_por) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "invitaciones" ADD CONSTRAINT "invitaciones_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "invitaciones" ADD CONSTRAINT "invitaciones_revocada_por_fkey" FOREIGN KEY (revocada_por) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "invitaciones" ADD CONSTRAINT "invitaciones_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "cuentas_bancarias" ADD CONSTRAINT "cuentas_bancarias_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "distribucion_programada" ADD CONSTRAINT "distribucion_programada_fin_marcado_por_fkey" FOREIGN KEY (fin_marcado_por) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "distribucion_programada" ADD CONSTRAINT "distribucion_programada_inicio_marcado_por_fkey" FOREIGN KEY (inicio_marcado_por) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "distribucion_programada" ADD CONSTRAINT "distribucion_programada_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "distribucion_programada" ADD CONSTRAINT "fk_distribucion_sector" FOREIGN KEY (sector_id, junta_id) REFERENCES sectores(sector_id, junta_id);--> statement-breakpoint
ALTER TABLE "tipos_infraccion" ADD CONSTRAINT "tipos_infraccion_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "infracciones" ADD CONSTRAINT "fk_infracciones_cargo" FOREIGN KEY (cargo_id, conexion_id) REFERENCES cargos(cargo_id, conexion_id);--> statement-breakpoint
ALTER TABLE "infracciones" ADD CONSTRAINT "fk_infracciones_conexion" FOREIGN KEY (conexion_id, junta_id) REFERENCES conexiones(conexion_id, junta_id);--> statement-breakpoint
ALTER TABLE "infracciones" ADD CONSTRAINT "fk_infracciones_tipo" FOREIGN KEY (tipo_infraccion_id, junta_id) REFERENCES tipos_infraccion(tipo_infraccion_id, junta_id);--> statement-breakpoint
ALTER TABLE "infracciones" ADD CONSTRAINT "infracciones_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
ALTER TABLE "infracciones" ADD CONSTRAINT "infracciones_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES usuarios(usuario_id);--> statement-breakpoint
ALTER TABLE "roles_permisos" ADD CONSTRAINT "roles_permisos_permiso_id_fkey" FOREIGN KEY (permiso_id) REFERENCES permisos(permiso_id) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "roles_permisos" ADD CONSTRAINT "roles_permisos_rol_id_fkey" FOREIGN KEY (rol_id) REFERENCES roles(rol_id) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "invitaciones_roles" ADD CONSTRAINT "fk_invitaciones_roles_invitacion" FOREIGN KEY (invitacion_id, junta_id) REFERENCES invitaciones(invitacion_id, junta_id) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "invitaciones_roles" ADD CONSTRAINT "fk_invitaciones_roles_rol" FOREIGN KEY (rol_id, junta_id) REFERENCES roles(rol_id, junta_id);--> statement-breakpoint
ALTER TABLE "contadores_recibo" ADD CONSTRAINT "contadores_recibo_junta_id_fkey" FOREIGN KEY (junta_id) REFERENCES juntas(junta_id);--> statement-breakpoint
CREATE INDEX ix_importacion_abonados_junta_id ON public.importacion_abonados USING btree (junta_id);--> statement-breakpoint
CREATE INDEX ix_importacion_lote ON public.importacion_abonados USING btree (lote, junta_id, estado);--> statement-breakpoint
CREATE UNIQUE INDEX ux_tipos_tarifa_combinacion ON public.tipos_tarifa USING btree (junta_id, requiere_tercera_edad, requiere_cisterna) WHERE ((estado)::text = 'activo'::text);--> statement-breakpoint
CREATE INDEX ix_abonados_tarifa ON public.abonados USING btree (tipo_tarifa_id);--> statement-breakpoint
CREATE INDEX ix_conexiones_abonado ON public.conexiones USING btree (abonado_id);--> statement-breakpoint
CREATE INDEX ix_conexiones_calle ON public.conexiones USING btree (calle_id);--> statement-breakpoint
CREATE INDEX ix_conexiones_junta_estado ON public.conexiones USING btree (junta_id, estado);--> statement-breakpoint
CREATE INDEX ix_conexiones_sector ON public.conexiones USING btree (sector_id);--> statement-breakpoint
CREATE INDEX ix_conexiones_tarifa ON public.conexiones USING btree (tipo_tarifa_id) WHERE (tipo_tarifa_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX ix_interrupciones_calle ON public.interrupciones USING btree (calle_id);--> statement-breakpoint
CREATE INDEX ix_interrupciones_usuario_id ON public.interrupciones USING btree (usuario_id);--> statement-breakpoint
CREATE INDEX ix_reclamos_conexion_estado ON public.reclamos USING btree (conexion_id, estado);--> statement-breakpoint
CREATE INDEX ix_reclamos_junta_estado ON public.reclamos USING btree (junta_id, estado);--> statement-breakpoint
CREATE INDEX ix_reclamos_respondido_por ON public.reclamos USING btree (respondido_por);--> statement-breakpoint
CREATE INDEX ix_reclamos_usuario_id ON public.reclamos USING btree (usuario_id);--> statement-breakpoint
CREATE INDEX ix_cargos_anulado_por ON public.cargos USING btree (anulado_por);--> statement-breakpoint
CREATE INDEX ix_cargos_conexion_estado_venc ON public.cargos USING btree (conexion_id, estado, fecha_vencimiento);--> statement-breakpoint
CREATE INDEX ix_cargos_junta_vencimiento ON public.cargos USING btree (junta_id, fecha_vencimiento);--> statement-breakpoint
CREATE INDEX ix_cargos_tarifa ON public.cargos USING btree (tarifa_id);--> statement-breakpoint
CREATE INDEX ix_cargos_usuario_id ON public.cargos USING btree (usuario_id);--> statement-breakpoint
CREATE UNIQUE INDEX ux_cargo_mensualidad ON public.cargos USING btree (conexion_id, periodo) WHERE (((tipo)::text = 'mensualidad'::text) AND ((estado)::text <> 'anulado'::text));--> statement-breakpoint
CREATE UNIQUE INDEX ux_cargo_pegue ON public.cargos USING btree (conexion_id) WHERE (((tipo)::text = 'pegue'::text) AND ((estado)::text <> 'anulado'::text));--> statement-breakpoint
CREATE INDEX ix_calles_sector ON public.calles USING btree (sector_id);--> statement-breakpoint
CREATE INDEX ix_usuarios_roles_rol ON public.usuarios_roles USING btree (rol_id);--> statement-breakpoint
CREATE INDEX ix_suspensiones_cargo_reconexion_id ON public.suspensiones USING btree (cargo_reconexion_id);--> statement-breakpoint
CREATE INDEX ix_suspensiones_conexion ON public.suspensiones USING btree (conexion_id);--> statement-breakpoint
CREATE INDEX ix_suspensiones_usuario_id ON public.suspensiones USING btree (usuario_id);--> statement-breakpoint
CREATE INDEX ix_suspensiones_usuario_reconexion_id ON public.suspensiones USING btree (usuario_reconexion_id);--> statement-breakpoint
CREATE UNIQUE INDEX ux_suspension_abierta ON public.suspensiones USING btree (conexion_id) WHERE (fecha_reconexion IS NULL);--> statement-breakpoint
CREATE INDEX ix_saldos_bancarios_usuario_id ON public.saldos_bancarios USING btree (usuario_id);--> statement-breakpoint
CREATE INDEX ix_saldos_cuenta_fecha ON public.saldos_bancarios USING btree (cuenta_id, fecha_corte DESC);--> statement-breakpoint
CREATE UNIQUE INDEX ux_juntas_nombre ON public.juntas USING btree (lower(regexp_replace(btrim((nombre)::text), '\s+'::text, ' '::text, 'g'::text)));--> statement-breakpoint
CREATE INDEX ix_usuarios_junta ON public.usuarios USING btree (junta_id);--> statement-breakpoint
CREATE UNIQUE INDEX ux_usuarios_correo_norm ON public.usuarios USING btree (lower(btrim((correo)::text)));--> statement-breakpoint
CREATE UNIQUE INDEX ux_usuarios_dni ON public.usuarios USING btree (dni);--> statement-breakpoint
CREATE UNIQUE INDEX ux_usuarios_usuario_norm ON public.usuarios USING btree (lower(btrim((usuario)::text)));--> statement-breakpoint
CREATE INDEX ix_pago_detalle_cargo ON public.pago_detalle USING btree (cargo_id);--> statement-breakpoint
CREATE INDEX ix_mantenimientos_junta ON public.mantenimientos USING btree (junta_id, estado);--> statement-breakpoint
CREATE INDEX ix_mantenimientos_movimiento ON public.mantenimientos USING btree (movimiento_id);--> statement-breakpoint
CREATE INDEX ix_mantenimientos_sector_id ON public.mantenimientos USING btree (sector_id);--> statement-breakpoint
CREATE INDEX ix_mantenimientos_usuario_id ON public.mantenimientos USING btree (usuario_id);--> statement-breakpoint
CREATE INDEX ix_auth_recuperaciones_expira ON public.auth_recuperaciones USING btree (expira_en);--> statement-breakpoint
CREATE INDEX ix_auth_recuperaciones_usuario ON public.auth_recuperaciones USING btree (usuario_id);--> statement-breakpoint
CREATE INDEX ix_auth_sesiones_activas ON public.auth_sesiones USING btree (usuario_id) WHERE (revocada_en IS NULL);--> statement-breakpoint
CREATE INDEX ix_auth_sesiones_expira ON public.auth_sesiones USING btree (expira_en);--> statement-breakpoint
CREATE INDEX ix_auth_sesiones_usuario ON public.auth_sesiones USING btree (usuario_id);--> statement-breakpoint
CREATE INDEX ix_solicitud_registro_estado_fecha ON public.solicitudes_registro_junta USING btree (estado, fecha_solicitud DESC);--> statement-breakpoint
CREATE UNIQUE INDEX ux_solicitud_registro_correo_pendiente ON public.solicitudes_registro_junta USING btree (lower((correo)::text)) WHERE ((estado)::text = 'pendiente'::text);--> statement-breakpoint
CREATE UNIQUE INDEX ux_solicitud_registro_junta ON public.solicitudes_registro_junta USING btree (junta_id) WHERE (junta_id IS NOT NULL);--> statement-breakpoint
CREATE INDEX ix_movimientos_anulado_por ON public.movimientos USING btree (anulado_por);--> statement-breakpoint
CREATE INDEX ix_movimientos_categoria ON public.movimientos USING btree (categoria_id);--> statement-breakpoint
CREATE INDEX ix_movimientos_cuenta_fecha ON public.movimientos USING btree (cuenta_id, fecha);--> statement-breakpoint
CREATE INDEX ix_movimientos_usuario_id ON public.movimientos USING btree (usuario_id);--> statement-breakpoint
CREATE UNIQUE INDEX ux_movimiento_pago_categoria ON public.movimientos USING btree (pago_id, categoria_id) WHERE ((pago_id IS NOT NULL) AND ((estado)::text = 'registrado'::text));--> statement-breakpoint
CREATE INDEX ix_mapeo_cargo_categoria_categoria_id ON public.mapeo_cargo_categoria USING btree (categoria_id);--> statement-breakpoint
CREATE INDEX ix_bitacora_junta_fecha ON public.bitacora USING btree (junta_id, fecha DESC);--> statement-breakpoint
CREATE INDEX ix_bitacora_usuario_id ON public.bitacora USING btree (usuario_id);--> statement-breakpoint
CREATE INDEX ix_pagos_anulado_por ON public.pagos USING btree (anulado_por);--> statement-breakpoint
CREATE INDEX ix_pagos_conexion_fecha ON public.pagos USING btree (conexion_id, fecha_pago);--> statement-breakpoint
CREATE INDEX ix_pagos_cuenta_id ON public.pagos USING btree (cuenta_id);--> statement-breakpoint
CREATE INDEX ix_pagos_usuario_id ON public.pagos USING btree (usuario_id);--> statement-breakpoint
CREATE INDEX ix_pagos_verificado_por ON public.pagos USING btree (verificado_por);--> statement-breakpoint
CREATE UNIQUE INDEX ux_pagos_junta_clave_idempotencia ON public.pagos USING btree (junta_id, clave_idempotencia) WHERE (clave_idempotencia IS NOT NULL);--> statement-breakpoint
CREATE UNIQUE INDEX ux_pagos_recibo ON public.pagos USING btree (junta_id, serie, numero_recibo);--> statement-breakpoint
CREATE INDEX ix_auth_refresh_expira ON public.auth_refresh_tokens USING btree (expira_en);--> statement-breakpoint
CREATE INDEX ix_auth_refresh_sesion ON public.auth_refresh_tokens USING btree (sesion_id);--> statement-breakpoint
CREATE INDEX ix_invitaciones_creada_por ON public.invitaciones USING btree (creada_por);--> statement-breakpoint
CREATE INDEX ix_invitaciones_expira_pendientes ON public.invitaciones USING btree (expira_en) WHERE ((estado)::text = 'pendiente'::text);--> statement-breakpoint
CREATE INDEX ix_invitaciones_junta_estado ON public.invitaciones USING btree (junta_id, estado);--> statement-breakpoint
CREATE INDEX ix_invitaciones_usuario_id ON public.invitaciones USING btree (usuario_id) WHERE (usuario_id IS NOT NULL);--> statement-breakpoint
CREATE UNIQUE INDEX uq_invitaciones_pendiente_junta_correo ON public.invitaciones USING btree (junta_id, correo) WHERE ((estado)::text = 'pendiente'::text);--> statement-breakpoint
CREATE UNIQUE INDEX ux_cuenta_junta_banco_numero ON public.cuentas_bancarias USING btree (junta_id, banco, numero_cuenta) WHERE ((banco IS NOT NULL) AND (numero_cuenta IS NOT NULL));--> statement-breakpoint
CREATE INDEX ix_distribucion_junta_fecha ON public.distribucion_programada USING btree (junta_id, fecha);--> statement-breakpoint
CREATE INDEX ix_distribucion_programada_fin_marcado_por ON public.distribucion_programada USING btree (fin_marcado_por);--> statement-breakpoint
CREATE INDEX ix_distribucion_programada_inicio_marcado_por ON public.distribucion_programada USING btree (inicio_marcado_por);--> statement-breakpoint
CREATE INDEX ix_distribucion_sector_fecha ON public.distribucion_programada USING btree (sector_id, fecha);--> statement-breakpoint
CREATE INDEX ix_infracciones_conexion ON public.infracciones USING btree (conexion_id, fecha);--> statement-breakpoint
CREATE INDEX ix_infracciones_junta ON public.infracciones USING btree (junta_id, fecha);--> statement-breakpoint
CREATE INDEX ix_infracciones_tipo_infraccion_id ON public.infracciones USING btree (tipo_infraccion_id);--> statement-breakpoint
CREATE INDEX ix_infracciones_usuario_id ON public.infracciones USING btree (usuario_id);--> statement-breakpoint
CREATE INDEX ix_roles_permisos_permiso ON public.roles_permisos USING btree (permiso_id);--> statement-breakpoint
CREATE INDEX ix_invitaciones_roles_rol ON public.invitaciones_roles USING btree (rol_id, junta_id);--> statement-breakpoint


























































































CREATE VIEW "public"."vw_importacion_rechazos" AS (SELECT lote, junta_id, fila, codigo, nombre_completo, dni, calle, meses_adeudados, errores FROM importacion_abonados WHERE estado::text = 'rechazada'::text ORDER BY lote, junta_id, fila);--> statement-breakpoint
CREATE VIEW "public"."vw_reporte_morosos" AS (WITH aplicado AS ( SELECT pd.cargo_id, sum(pd.monto_aplicado) AS pagado FROM pago_detalle pd JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado::text = 'registrado'::text AND p.estado_verificacion::text <> 'rechazado'::text GROUP BY pd.cargo_id ), pend AS ( SELECT c.conexion_id, c.tipo, c.periodo, c.monto - COALESCE(a_1.pagado, 0::numeric) AS saldo FROM cargos c LEFT JOIN aplicado a_1 ON a_1.cargo_id = c.cargo_id WHERE c.estado::text <> 'anulado'::text AND c.fecha_vencimiento < fn_hoy() AND (c.monto - COALESCE(a_1.pagado, 0::numeric)) > 0::numeric ), res AS ( SELECT pend.conexion_id, count(DISTINCT pend.periodo) FILTER (WHERE pend.tipo::text = 'mensualidad'::text) AS meses_adeudados, COALESCE(sum(pend.saldo) FILTER (WHERE pend.tipo::text = 'mensualidad'::text), 0::numeric) AS deuda_mensualidades, COALESCE(sum(pend.saldo) FILTER (WHERE pend.tipo::text <> 'mensualidad'::text), 0::numeric) AS deuda_otros, sum(pend.saldo) AS deuda_total, min(pend.periodo) FILTER (WHERE pend.tipo::text = 'mensualidad'::text) AS desde_periodo, max(pend.periodo) FILTER (WHERE pend.tipo::text = 'mensualidad'::text) AS hasta_periodo FROM pend GROUP BY pend.conexion_id ) SELECT co.junta_id, co.conexion_id, co.codigo, co.abonado_id, a.dni, concat_ws(' '::text, a.primer_nombre, a.segundo_nombre, a.primer_apellido, a.segundo_apellido) AS nombre_completo, se.nombre AS sector, ca.nombre AS calle, co.bloque, co.numero_casa, co.estado AS estado_conexion, r.meses_adeudados, r.deuda_mensualidades, r.deuda_otros, r.deuda_total, r.desde_periodo, r.hasta_periodo, j.meses_suspension AS umbral_meses, co.estado::text = 'activa'::text AND r.meses_adeudados >= j.meses_suspension AS candidata_suspension FROM res r JOIN conexiones co ON co.conexion_id = r.conexion_id JOIN juntas j ON j.junta_id = co.junta_id JOIN abonados a ON a.abonado_id = co.abonado_id AND a.junta_id = co.junta_id JOIN sectores se ON se.sector_id = co.sector_id LEFT JOIN calles ca ON ca.calle_id = co.calle_id);--> statement-breakpoint
CREATE VIEW "public"."vw_resumen_trimestral" AS (WITH mov AS ( SELECT cu.junta_id, m.cuenta_id, m.fecha, m.monto, cf.tipo, m.categoria_id FROM movimientos m JOIN cuentas_bancarias cu ON cu.cuenta_id = m.cuenta_id JOIN categorias_financieras cf ON cf.categoria_id = m.categoria_id WHERE m.estado::text = 'registrado'::text ), rango AS ( SELECT mov.junta_id, min(mov.fecha) AS primera, GREATEST(max(mov.fecha), fn_hoy()) AS ultima FROM mov GROUP BY mov.junta_id ), "trim" AS ( SELECT r.junta_id, EXTRACT(year FROM d.d)::integer AS anio, EXTRACT(quarter FROM d.d)::integer AS trimestre FROM rango r CROSS JOIN LATERAL generate_series(date_trunc('quarter'::text, r.primera::timestamp without time zone), date_trunc('quarter'::text, r.ultima::timestamp without time zone), '3 mons'::interval) d(d) ), per AS ( SELECT t.junta_id, t.anio, t.trimestre, make_date(t.anio, (t.trimestre - 1) * 3 + 1, 1) AS inicio, (make_date(t.anio, (t.trimestre - 1) * 3 + 1, 1) + '3 mons'::interval - '1 day'::interval)::date AS fin FROM "trim" t ), calc AS ( SELECT p.junta_id, p.anio, p.trimestre, p.inicio, p.fin, (( SELECT COALESCE(sum(c.saldo_inicial), 0::numeric) AS "coalesce" FROM cuentas_bancarias c WHERE c.junta_id = p.junta_id)) + COALESCE(( SELECT sum( CASE WHEN mov.tipo::text = 'ingreso'::text THEN mov.monto ELSE - mov.monto END) AS sum FROM mov WHERE mov.junta_id = p.junta_id AND mov.fecha < p.inicio), 0::numeric) AS saldo_inicial, COALESCE(( SELECT sum(mov.monto) AS sum FROM mov WHERE mov.junta_id = p.junta_id AND mov.tipo::text = 'ingreso'::text AND mov.fecha >= p.inicio AND mov.fecha <= p.fin AND mov.categoria_id = (( SELECT mapeo_cargo_categoria.categoria_id FROM mapeo_cargo_categoria WHERE mapeo_cargo_categoria.tipo_cargo::text = 'mensualidad'::text))), 0::numeric) AS ingresos_mensualidades, COALESCE(( SELECT sum(mov.monto) AS sum FROM mov WHERE mov.junta_id = p.junta_id AND mov.tipo::text = 'ingreso'::text AND mov.fecha >= p.inicio AND mov.fecha <= p.fin), 0::numeric) AS ingresos_totales, COALESCE(( SELECT sum(mov.monto) AS sum FROM mov WHERE mov.junta_id = p.junta_id AND mov.tipo::text = 'egreso'::text AND mov.fecha >= p.inicio AND mov.fecha <= p.fin), 0::numeric) AS gastos, CASE WHEN (EXISTS ( SELECT 1 FROM cuentas_bancarias c WHERE c.junta_id = p.junta_id AND c.estado::text = 'activo'::text)) AND NOT (EXISTS ( SELECT 1 FROM cuentas_bancarias c WHERE c.junta_id = p.junta_id AND c.estado::text = 'activo'::text AND NOT (EXISTS ( SELECT 1 FROM saldos_bancarios sb WHERE sb.cuenta_id = c.cuenta_id AND sb.fecha_corte <= (make_date(p.anio, (p.trimestre - 1) * 3 + 1, 1) + '3 mons'::interval - '1 day'::interval)::date)))) THEN ( SELECT sum(x.saldo) AS sum FROM ( SELECT DISTINCT ON (sb.cuenta_id) sb.saldo FROM saldos_bancarios sb JOIN cuentas_bancarias c ON c.cuenta_id = sb.cuenta_id WHERE c.junta_id = p.junta_id AND sb.fecha_corte <= (make_date(p.anio, (p.trimestre - 1) * 3 + 1, 1) + '3 mons'::interval - '1 day'::interval)::date ORDER BY sb.cuenta_id, sb.fecha_corte DESC) x) ELSE NULL::numeric END AS saldo_registrado FROM per p ) SELECT junta_id, anio, trimestre, inicio, fin, saldo_inicial, ingresos_mensualidades, ingresos_totales - ingresos_mensualidades AS otros_ingresos, gastos, saldo_inicial + ingresos_mensualidades + (ingresos_totales - ingresos_mensualidades) - gastos AS saldo_calculado, saldo_registrado, saldo_registrado - (saldo_inicial + ingresos_mensualidades + (ingresos_totales - ingresos_mensualidades) - gastos) AS diferencia FROM calc);--> statement-breakpoint
CREATE VIEW "public"."vw_candidatas_suspension_por_meses" AS (SELECT junta_id, conexion_id, codigo, abonado_id, nombre_completo, calle, meses_adeudados, umbral_meses, deuda_mensualidades FROM vw_reporte_morosos WHERE candidata_suspension);--> statement-breakpoint
CREATE VIEW "public"."vw_pagos_sin_verificar" AS (SELECT p.junta_id, p.pago_id, p.numero_recibo, p.fecha_pago, p.metodo, p.referencia_comprobante, p.total, co.codigo AS conexion, fn_hoy() - p.fecha_pago AS dias_pendiente FROM pagos p JOIN conexiones co ON co.conexion_id = p.conexion_id WHERE p.estado::text = 'registrado'::text AND p.estado_verificacion::text = 'pendiente'::text);--> statement-breakpoint
CREATE VIEW "public"."vw_abonados_tercera_edad_sin_fecha" AS (SELECT a.junta_id, a.abonado_id, a.dni, concat_ws(' '::text, a.primer_nombre, a.segundo_nombre, a.primer_apellido, a.segundo_apellido) AS abonado, t.codigo AS tarifa FROM abonados a JOIN tipos_tarifa t ON t.tipo_tarifa_id = a.tipo_tarifa_id WHERE a.fecha_nacimiento IS NULL AND t.requiere_tercera_edad);--> statement-breakpoint
CREATE VIEW "public"."vw_conexiones_tarifa" AS (SELECT co.junta_id, co.conexion_id, co.codigo, co.abonado_id, concat_ws(' '::text, a.primer_nombre, a.segundo_nombre, a.primer_apellido, a.segundo_apellido) AS abonado, a.fecha_nacimiento, CASE WHEN a.fecha_nacimiento IS NOT NULL THEN fn_edad(a.fecha_nacimiento) ELSE NULL::integer END AS edad, COALESCE(fn_abonado_es_tercera_edad(a.abonado_id), false) AS es_tercera_edad, co.tiene_cisterna, co.tipo_tarifa_id IS NOT NULL AS tiene_excepcion, t.tipo_tarifa_id, t.codigo AS tarifa, tf.monto_mensual AS monto_vigente FROM conexiones co JOIN abonados a ON a.abonado_id = co.abonado_id LEFT JOIN tipos_tarifa t ON t.tipo_tarifa_id = fn_tarifa_conexion(co.conexion_id) LEFT JOIN tarifas tf ON tf.tipo_tarifa_id = t.tipo_tarifa_id AND fn_hoy() >= tf.vigente_desde AND (tf.vigente_hasta IS NULL OR fn_hoy() <= tf.vigente_hasta));--> statement-breakpoint
CREATE VIEW "public"."vw_invitaciones" AS (SELECT invitacion_id, junta_id, correo, CASE WHEN estado::text = 'pendiente'::text AND expira_en <= now() THEN 'vencida'::character varying ELSE estado END AS estado, mensaje, creada_por, creada_en, expira_en, envios, ultimo_envio_en, aceptada_en, usuario_id, revocada_en, revocada_por, COALESCE(( SELECT array_agg(ir.rol_id ORDER BY ir.rol_id) AS array_agg FROM invitaciones_roles ir WHERE ir.invitacion_id = i.invitacion_id), ARRAY[]::integer[]) AS roles_ids FROM invitaciones i);--> statement-breakpoint
CREATE VIEW "public"."vw_abonados_morosos" AS (WITH pagos_validos AS ( SELECT pd.cargo_id, sum(pd.monto_aplicado) AS pagado FROM pago_detalle pd JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado::text = 'registrado'::text AND p.estado_verificacion::text <> 'rechazado'::text GROUP BY pd.cargo_id ), vencidos AS ( SELECT c.conexion_id, c.fecha_vencimiento, c.monto - COALESCE(pv.pagado, 0::numeric) AS saldo FROM cargos c LEFT JOIN pagos_validos pv ON pv.cargo_id = c.cargo_id WHERE c.estado::text <> 'anulado'::text AND c.fecha_vencimiento < fn_hoy() AND (c.monto - COALESCE(pv.pagado, 0::numeric)) > 0::numeric ) SELECT a.junta_id, a.abonado_id, a.dni, concat_ws(' '::text, a.primer_nombre, a.segundo_nombre, a.primer_apellido, a.segundo_apellido) AS nombre_completo, count(*) AS cargos_vencidos, sum(v.saldo) AS deuda_total, min(v.fecha_vencimiento) AS vencimiento_mas_antiguo FROM abonados a JOIN conexiones co ON co.abonado_id = a.abonado_id AND co.junta_id = a.junta_id JOIN vencidos v ON v.conexion_id = co.conexion_id GROUP BY a.junta_id, a.abonado_id, a.dni, a.primer_nombre, a.segundo_nombre, a.primer_apellido, a.segundo_apellido);--> statement-breakpoint
CREATE VIEW "public"."vw_conexiones_candidatas_suspension" AS (WITH pagos_validos AS ( SELECT pd.cargo_id, sum(pd.monto_aplicado) AS pagado FROM pago_detalle pd JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado::text = 'registrado'::text AND p.estado_verificacion::text <> 'rechazado'::text GROUP BY pd.cargo_id ), pendientes AS ( SELECT c.junta_id, c.conexion_id, date_trunc('month'::text, c.periodo::timestamp with time zone)::date AS periodo, c.monto - COALESCE(pv.pagado, 0::numeric) AS saldo FROM cargos c LEFT JOIN pagos_validos pv ON pv.cargo_id = c.cargo_id WHERE c.tipo::text = 'mensualidad'::text AND c.estado::text <> 'anulado'::text AND c.periodo IS NOT NULL AND c.fecha_vencimiento < fn_hoy() AND (c.monto - COALESCE(pv.pagado, 0::numeric)) > 0::numeric ), numerados AS ( SELECT pendientes.junta_id, pendientes.conexion_id, pendientes.periodo, pendientes.saldo, row_number() OVER (PARTITION BY pendientes.conexion_id ORDER BY pendientes.periodo) AS rn FROM pendientes ), grupos AS ( SELECT numerados.junta_id, numerados.conexion_id, numerados.periodo, numerados.saldo, (numerados.periodo - numerados.rn::double precision * '1 mon'::interval)::date AS grupo FROM numerados ), rachas AS ( SELECT grupos.junta_id, grupos.conexion_id, grupos.grupo, count(*) AS meses_consecutivos, min(grupos.periodo) AS desde_periodo, max(grupos.periodo) AS hasta_periodo FROM grupos GROUP BY grupos.junta_id, grupos.conexion_id, grupos.grupo ), mejor_racha AS ( SELECT rachas.junta_id, rachas.conexion_id, rachas.meses_consecutivos, rachas.desde_periodo, rachas.hasta_periodo, row_number() OVER (PARTITION BY rachas.conexion_id ORDER BY rachas.meses_consecutivos DESC, rachas.hasta_periodo DESC) AS orden FROM rachas ), totales AS ( SELECT pendientes.junta_id, pendientes.conexion_id, count(*) AS mensualidades_vencidas, count(DISTINCT pendientes.periodo) AS meses_adeudados, sum(pendientes.saldo) AS deuda_mensualidades FROM pendientes GROUP BY pendientes.junta_id, pendientes.conexion_id ) SELECT co.junta_id, co.conexion_id, co.codigo, co.abonado_id, j.meses_suspension AS umbral_meses, b.meses_consecutivos, b.desde_periodo, b.hasta_periodo, t.mensualidades_vencidas, t.deuda_mensualidades FROM conexiones co JOIN juntas j ON j.junta_id = co.junta_id JOIN mejor_racha b ON b.conexion_id = co.conexion_id AND b.junta_id = co.junta_id AND b.orden = 1 JOIN totales t ON t.conexion_id = co.conexion_id AND t.junta_id = co.junta_id WHERE co.estado::text = 'activa'::text AND t.meses_adeudados >= j.meses_suspension);--> statement-breakpoint
CREATE VIEW "public"."vw_usuarios_roles" AS (SELECT u.junta_id, j.nombre AS junta_nombre, u.usuario_id, u.usuario, concat_ws(' '::text, u.primer_nombre, u.segundo_nombre, u.primer_apellido, u.segundo_apellido) AS nombre_completo, u.estado AS estado_usuario, r.rol_id, r.codigo AS codigo_rol, r.nombre AS rol_nombre, r.estado AS estado_rol FROM usuarios u JOIN juntas j ON j.junta_id = u.junta_id LEFT JOIN usuarios_roles ur ON ur.usuario_id = u.usuario_id LEFT JOIN roles r ON r.rol_id = ur.rol_id AND r.junta_id = u.junta_id);--> statement-breakpoint
CREATE VIEW "public"."vw_recaudacion_por_concepto" AS (SELECT c.junta_id, p.fecha_pago, c.tipo AS concepto, count(*) AS aplicaciones, sum(pd.monto_aplicado) AS monto_recaudado FROM pago_detalle pd JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado::text = 'registrado'::text JOIN cargos c ON c.cargo_id = pd.cargo_id AND c.conexion_id = pd.conexion_id WHERE c.estado::text <> 'anulado'::text GROUP BY c.junta_id, p.fecha_pago, c.tipo);--> statement-breakpoint
CREATE VIEW "public"."vw_movimientos_financieros" AS (SELECT cb.junta_id, m.movimiento_id, m.fecha, m.pago_id, cf.categoria_id, cf.nombre AS categoria, cf.tipo AS tipo_movimiento, cb.cuenta_id, cb.alias AS cuenta_alias, cb.banco, cb.tipo AS tipo_cuenta, m.monto, m.descripcion, m.comprobante_ref, m.usuario_id FROM movimientos m JOIN categorias_financieras cf ON cf.categoria_id = m.categoria_id JOIN cuentas_bancarias cb ON cb.cuenta_id = m.cuenta_id WHERE m.estado::text = 'registrado'::text);--> statement-breakpoint
CREATE VIEW "public"."vw_gastos_por_mes_categoria" AS (SELECT junta_id, date_trunc('month'::text, fecha::timestamp with time zone)::date AS mes, categoria_id, categoria, count(*) AS cantidad_movimientos, sum(monto) AS total_egresos FROM vw_movimientos_financieros WHERE tipo_movimiento::text = 'egreso'::text GROUP BY junta_id, (date_trunc('month'::text, fecha::timestamp with time zone)::date), categoria_id, categoria);--> statement-breakpoint
CREATE VIEW "public"."vw_resumen_financiero_mensual" AS (SELECT junta_id, date_trunc('month'::text, fecha::timestamp with time zone)::date AS mes, sum( CASE WHEN tipo_movimiento::text = 'ingreso'::text THEN monto ELSE 0::numeric END) AS ingresos, sum( CASE WHEN tipo_movimiento::text = 'egreso'::text THEN monto ELSE 0::numeric END) AS egresos, sum( CASE WHEN tipo_movimiento::text = 'ingreso'::text THEN monto ELSE - monto END) AS resultado_neto FROM vw_movimientos_financieros GROUP BY junta_id, (date_trunc('month'::text, fecha::timestamp with time zone)::date));
*/
