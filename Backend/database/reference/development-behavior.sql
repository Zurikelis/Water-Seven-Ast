-- Referencia introspectada en development; solo se ejecuta en fixtures locales.
CREATE OR REPLACE FUNCTION public.fn_abonado_es_tercera_edad(p_abonado integer)
 RETURNS boolean
 LANGUAGE sql
 STABLE
AS $function$
  SELECT CASE
           WHEN a.fecha_nacimiento IS NOT NULL THEN fn_edad(a.fecha_nacimiento) >= j.edad_tercera_edad
           ELSE COALESCE((SELECT t.requiere_tercera_edad FROM tipos_tarifa t WHERE t.tipo_tarifa_id = a.tipo_tarifa_id), false)
         END
  FROM abonados a JOIN juntas j ON j.junta_id = a.junta_id
  WHERE a.abonado_id = p_abonado
$function$
;

CREATE OR REPLACE FUNCTION public.fn_abonado_tarifa_edad()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_min      smallint;
  v_ter      integer;
  v_gen      integer;
  v_deseada  integer;
BEGIN
  SELECT edad_tercera_edad INTO v_min FROM juntas WHERE junta_id = NEW.junta_id;
  SELECT tipo_tarifa_id INTO v_ter FROM tipos_tarifa
   WHERE junta_id = NEW.junta_id AND estado = 'activo' AND requiere_tercera_edad AND NOT requiere_cisterna;
  SELECT tipo_tarifa_id INTO v_gen FROM tipos_tarifa
   WHERE junta_id = NEW.junta_id AND estado = 'activo' AND NOT requiere_tercera_edad AND NOT requiere_cisterna;

  IF NEW.fecha_nacimiento IS NOT NULL THEN
    IF NEW.fecha_nacimiento > fn_hoy() OR NEW.fecha_nacimiento < DATE '1900-01-01' THEN
      RAISE EXCEPTION 'Fecha de nacimiento invalida: %', NEW.fecha_nacimiento;
    END IF;
    v_deseada := CASE WHEN fn_edad(NEW.fecha_nacimiento) >= v_min AND v_ter IS NOT NULL THEN v_ter
                      ELSE COALESCE(v_gen, NEW.tipo_tarifa_id) END;
    -- Cambio manual de tarifa en contra de la edad
    IF TG_OP = 'UPDATE' AND NEW.fecha_nacimiento IS NOT DISTINCT FROM OLD.fecha_nacimiento
       AND NEW.tipo_tarifa_id IS DISTINCT FROM OLD.tipo_tarifa_id AND NEW.tipo_tarifa_id <> v_deseada THEN
      RAISE EXCEPTION 'El abonado tiene fecha de nacimiento (% anos): su tarifa depende de la edad (tercera edad desde los % anos)',
        fn_edad(NEW.fecha_nacimiento), v_min;
    END IF;
    NEW.tipo_tarifa_id := v_deseada;
  ELSIF v_ter IS NOT NULL AND NEW.tipo_tarifa_id = v_ter
        AND (TG_OP = 'INSERT' OR NEW.tipo_tarifa_id IS DISTINCT FROM OLD.tipo_tarifa_id) THEN
    RAISE EXCEPTION 'Para dar la tarifa de tercera edad registra la fecha de nacimiento del abonado (debe tener % anos o mas)', v_min;
  END IF;
  RETURN NEW;
END
$function$
;

CREATE OR REPLACE FUNCTION public.fn_bitacora(p_junta integer, p_usuario integer, p_accion text, p_tabla text, p_registro bigint, p_detalle jsonb)
 RETURNS void
 LANGUAGE sql
AS $function$ INSERT INTO bitacora (junta_id, usuario_id, accion, tabla, registro_id, detalle)
   VALUES (p_junta, p_usuario, p_accion, p_tabla, p_registro, p_detalle) $function$
;

CREATE OR REPLACE FUNCTION public.fn_cargo_recalcular_estado(p_cargo bigint)
 RETURNS void
 LANGUAGE plpgsql
AS $function$ DECLARE v_monto numeric(12,2); v_estado varchar(10); v_pagado numeric(12,2); v_nuevo varchar(10); BEGIN SELECT monto, estado INTO v_monto, v_estado FROM cargos WHERE cargo_id = p_cargo; IF NOT FOUND OR v_estado = 'anulado' THEN RETURN; END IF; SELECT COALESCE(sum(pd.monto_aplicado), 0) INTO v_pagado FROM pago_detalle pd JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado = 'registrado' AND p.estado_verificacion <> 'rechazado' WHERE pd.cargo_id = p_cargo; v_nuevo := CASE WHEN v_pagado >= v_monto THEN 'pagado' WHEN v_pagado > 0 THEN 'parcial' ELSE 'pendiente' END; IF v_nuevo <> v_estado THEN UPDATE cargos SET estado = v_nuevo WHERE cargo_id = p_cargo; END IF; END $function$
;

CREATE OR REPLACE FUNCTION public.fn_cargos_marcar_anulacion()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.estado = 'anulado'
     AND (TG_OP = 'INSERT' OR OLD.estado IS DISTINCT FROM 'anulado')
     AND NEW.anulado_en IS NULL THEN
    NEW.anulado_en := now();
  END IF;
  RETURN NEW;
END $function$
;

CREATE OR REPLACE FUNCTION public.fn_conciliacion_continuidad(p_cuenta_id integer, p_origen text, p_desde date, p_hasta date)
 RETURNS TABLE(ultima_id bigint, ultima_hasta date, vigente_mismo_inicio_id bigint, vigente_mismo_inicio_origen text, anterior_id bigint, saldo_inicial numeric, primera boolean, motivo text, siguiente_desde date)
 LANGUAGE plpgsql
 STABLE
AS $function$
#variable_conflict use_column
DECLARE
  u record; m record; a record;
  v_saldo   numeric(14,2);
  v_primera boolean := false;
  v_motivo  text;
BEGIN
  -- Último cierre vigente que incluye la cuenta (de cualquier origen)
  SELECT c.conciliacion_id, c.fecha_desde, c.fecha_hasta INTO u
    FROM conciliaciones_detalle d
    JOIN conciliaciones c ON c.conciliacion_id = d.conciliacion_id
    JOIN vw_conciliaciones_vigencia v ON v.conciliacion_id = c.conciliacion_id
   WHERE d.cuenta_id = p_cuenta_id AND d.tipo_linea = 'saldo_inicial'
     AND v.reemplazada_por IS NULL
   ORDER BY c.fecha_hasta DESC, c.conciliacion_id DESC
   LIMIT 1;

  -- Vigente que incluye la cuenta y empieza el mismo día
  SELECT c.conciliacion_id, c.fecha_hasta, v.origen INTO m
    FROM conciliaciones_detalle d
    JOIN conciliaciones c ON c.conciliacion_id = d.conciliacion_id
    JOIN vw_conciliaciones_vigencia v ON v.conciliacion_id = c.conciliacion_id
   WHERE d.cuenta_id = p_cuenta_id AND d.tipo_linea = 'saldo_inicial'
     AND v.reemplazada_por IS NULL AND c.fecha_desde = p_desde
   LIMIT 1;

  IF m.conciliacion_id IS NOT NULL THEN
    IF m.origen <> p_origen THEN
      v_motivo := 'otro_origen';
    ELSIF m.conciliacion_id <> u.conciliacion_id AND m.fecha_hasta <> p_hasta THEN
      v_motivo := 'traslape_reemplazo';
    END IF;
  ELSIF u.conciliacion_id IS NOT NULL THEN
    IF u.fecha_hasta >= p_desde THEN
      v_motivo := 'traslape';
    ELSIF u.fecha_hasta < p_desde - 1 THEN
      v_motivo := 'hueco';
    END IF;
  END IF;

  -- Saldo inicial: cierre vigente que termina el día anterior
  SELECT p.conciliacion_id, p.saldo_final INTO a
    FROM vw_conciliaciones_por_cuenta p
    JOIN conciliaciones c ON c.conciliacion_id = p.conciliacion_id
    JOIN vw_conciliaciones_vigencia v ON v.conciliacion_id = c.conciliacion_id
   WHERE p.cuenta_id = p_cuenta_id AND c.fecha_hasta = p_desde - 1
     AND v.reemplazada_por IS NULL
   LIMIT 1;

  IF a.conciliacion_id IS NOT NULL THEN
    v_saldo := a.saldo_final;
  ELSE
    v_primera := true;
    SELECT cb.saldo_inicial INTO v_saldo FROM cuentas_bancarias cb WHERE cb.cuenta_id = p_cuenta_id;
    IF v_motivo IS NULL AND EXISTS (
         SELECT 1 FROM movimientos mv
          WHERE mv.cuenta_id = p_cuenta_id AND mv.estado = 'registrado' AND mv.fecha < p_desde) THEN
      v_motivo := 'movimientos_previos';
    END IF;
  END IF;

  RETURN QUERY SELECT u.conciliacion_id, u.fecha_hasta, m.conciliacion_id, m.origen,
                      a.conciliacion_id, v_saldo, v_primera, v_motivo,
                      CASE WHEN u.conciliacion_id IS NULL THEN NULL ELSE u.fecha_hasta + 1 END;
END $function$
;

CREATE OR REPLACE FUNCTION public.fn_conciliacion_cuentas_origen(p_junta_id integer, p_cuenta_id integer, p_banco character varying)
 RETURNS TABLE(id_cuenta integer)
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE
  v_banco varchar := nullif(btrim(p_banco), '');
BEGIN
  IF (p_cuenta_id IS NULL) = (v_banco IS NULL) THEN
    RAISE EXCEPTION 'Indique una cuenta o un banco (solo uno de los dos).' USING ERRCODE = 'CO007';
  END IF;

  RETURN QUERY
    SELECT c.cuenta_id
      FROM cuentas_bancarias c
     WHERE c.junta_id = p_junta_id AND c.estado = 'activo'
       AND (c.cuenta_id = p_cuenta_id
            OR (p_cuenta_id IS NULL AND c.banco = v_banco AND c.tipo <> 'caja'))
     ORDER BY c.cuenta_id;

  IF NOT FOUND THEN
    IF p_cuenta_id IS NOT NULL THEN
      RAISE EXCEPTION 'Cuenta ajena, inexistente o inactiva.'
        USING ERRCODE = 'CO003', DETAIL = json_build_object('cuentaId', p_cuenta_id)::text;
    ELSE
      RAISE EXCEPTION 'El banco % no tiene cuentas activas en esta junta.', v_banco
        USING ERRCODE = 'CO003', DETAIL = json_build_object('banco', v_banco)::text;
    END IF;
  END IF;
END $function$
;

CREATE OR REPLACE FUNCTION public.fn_conciliacion_previa(p_junta_id integer, p_desde date, p_hasta date, p_cuenta_id integer, p_banco character varying)
 RETURNS TABLE(cuenta_id integer, banco character varying, cuenta character varying, activa boolean, saldo_inicial numeric, primera boolean, arrastre_ok boolean, motivo text, ultima_conciliacion_id bigint, ultima_hasta date, siguiente_desde date, reemplazable_id bigint, ingresos numeric, egresos numeric, saldo_final numeric, num_movimientos integer, pagos_pendientes integer, alerta_inactiva_con_saldo boolean)
 LANGUAGE plpgsql
 STABLE
AS $function$
#variable_conflict use_column
DECLARE
  v_banco  varchar := nullif(btrim(p_banco), '');
  v_origen text;
BEGIN
  IF p_desde IS NULL OR p_hasta IS NULL OR p_desde > p_hasta THEN
    RAISE EXCEPTION 'Periodo inválido: la fecha inicial debe ser menor o igual a la final.' USING ERRCODE = 'CO001';
  END IF;
  IF p_hasta > fn_hoy() THEN
    RAISE EXCEPTION 'Periodo inválido: no se puede conciliar una fecha futura (%).', p_hasta USING ERRCODE = 'CO001';
  END IF;
  v_origen := CASE WHEN p_cuenta_id IS NOT NULL THEN 'cuenta:' || p_cuenta_id ELSE 'banco:' || v_banco END;

  RETURN QUERY
  WITH o AS (
    SELECT x.id_cuenta FROM fn_conciliacion_cuentas_origen(p_junta_id, p_cuenta_id, v_banco) x
  ), mv AS (
    SELECT m.cuenta_id,
           coalesce(sum(m.monto) FILTER (WHERE cf.tipo = 'ingreso' AND coalesce(pg.estado_verificacion, '') NOT IN ('pendiente','rechazado')), 0) AS ing,
           coalesce(sum(m.monto) FILTER (WHERE cf.tipo = 'egreso'  AND coalesce(pg.estado_verificacion, '') NOT IN ('pendiente','rechazado')), 0) AS egr,
           count(*) FILTER (WHERE coalesce(pg.estado_verificacion, '') NOT IN ('pendiente','rechazado'))::int AS n,
           count(DISTINCT m.pago_id) FILTER (WHERE pg.estado_verificacion = 'pendiente')::int AS pend
      FROM movimientos m
      JOIN categorias_financieras cf ON cf.categoria_id = m.categoria_id
      LEFT JOIN pagos pg ON pg.pago_id = m.pago_id
     WHERE m.cuenta_id IN (SELECT id_cuenta FROM o) AND m.estado = 'registrado'
       AND m.fecha BETWEEN p_desde AND p_hasta
     GROUP BY m.cuenta_id
  )
  SELECT cb.cuenta_id, cb.banco, coalesce(cb.numero_cuenta, cb.alias), true,
         k.saldo_inicial, k.primera, (k.motivo IS NULL), k.motivo,
         k.ultima_id, k.ultima_hasta, k.siguiente_desde,
         CASE WHEN k.vigente_mismo_inicio_origen = v_origen THEN k.vigente_mismo_inicio_id END,
         coalesce(mv.ing, 0), coalesce(mv.egr, 0),
         k.saldo_inicial + coalesce(mv.ing, 0) - coalesce(mv.egr, 0),
         coalesce(mv.n, 0), coalesce(mv.pend, 0), false
    FROM o
    JOIN cuentas_bancarias cb ON cb.cuenta_id = o.id_cuenta
    CROSS JOIN LATERAL fn_conciliacion_continuidad(o.id_cuenta, v_origen, p_desde, p_hasta) k
    LEFT JOIN mv ON mv.cuenta_id = o.id_cuenta
  UNION ALL
  -- Inactivas del banco con saldo: se avisan, no se omiten en silencio
  SELECT cb.cuenta_id, cb.banco, coalesce(cb.numero_cuenta, cb.alias), false,
         NULL, NULL, NULL, 'cuenta_inactiva', NULL, NULL, NULL, NULL,
         NULL, NULL, s.saldo, NULL, NULL, true
    FROM cuentas_bancarias cb
    CROSS JOIN LATERAL (
      SELECT cb.saldo_inicial
             + coalesce(sum(CASE WHEN cf.tipo = 'ingreso' THEN m.monto ELSE -m.monto END), 0) AS saldo
        FROM movimientos m JOIN categorias_financieras cf ON cf.categoria_id = m.categoria_id
       WHERE m.cuenta_id = cb.cuenta_id AND m.estado = 'registrado' AND m.fecha <= p_hasta
    ) s
   WHERE v_banco IS NOT NULL AND p_cuenta_id IS NULL
     AND cb.junta_id = p_junta_id AND cb.banco = v_banco AND cb.tipo <> 'caja'
     AND cb.estado = 'inactivo' AND s.saldo <> 0
   ORDER BY 4 DESC, 1;
END $function$
;

CREATE OR REPLACE FUNCTION public.fn_conciliacion_problemas(p_junta_id integer, p_desde date, p_hasta date, p_cuenta_id integer, p_banco character varying)
 RETURNS TABLE(movimiento_id bigint, pago_id bigint, fecha date, concepto character varying, cuenta_id integer, monto numeric, problema character varying, bloquea boolean)
 LANGUAGE plpgsql
 STABLE
AS $function$
#variable_conflict use_column
DECLARE
  v_banco varchar := nullif(btrim(p_banco), '');
BEGIN
  IF p_desde IS NULL OR p_hasta IS NULL OR p_desde > p_hasta THEN
    RAISE EXCEPTION 'Periodo inválido: la fecha inicial debe ser menor o igual a la final.' USING ERRCODE = 'CO001';
  END IF;

  RETURN QUERY
  WITH o AS (
    SELECT x.id_cuenta FROM fn_conciliacion_cuentas_origen(p_junta_id, p_cuenta_id, v_banco) x
  )
  SELECT m.movimiento_id, m.pago_id, m.fecha, m.descripcion, m.cuenta_id, m.monto,
         CASE WHEN m.estado = 'registrado' THEN 'pago_pendiente'
              WHEN pg.estado_verificacion = 'rechazado' THEN 'pago_rechazado'
              ELSE 'movimiento_anulado' END::varchar,
         (m.estado = 'registrado')
    FROM movimientos m
    LEFT JOIN pagos pg ON pg.pago_id = m.pago_id
   WHERE m.cuenta_id IN (SELECT id_cuenta FROM o)
     AND m.fecha BETWEEN p_desde AND p_hasta
     AND (m.estado = 'anulado'
          OR (m.estado = 'registrado' AND pg.estado_verificacion = 'pendiente'))
  UNION ALL
  SELECT NULL, NULL, NULL, ('Cuenta inactiva con saldo: ' || coalesce(cb.numero_cuenta, cb.alias, ''))::varchar,
         cb.cuenta_id, s.saldo, 'cuenta_inactiva_con_saldo'::varchar, false
    FROM cuentas_bancarias cb
    CROSS JOIN LATERAL (
      SELECT cb.saldo_inicial
             + coalesce(sum(CASE WHEN cf.tipo = 'ingreso' THEN m.monto ELSE -m.monto END), 0) AS saldo
        FROM movimientos m JOIN categorias_financieras cf ON cf.categoria_id = m.categoria_id
       WHERE m.cuenta_id = cb.cuenta_id AND m.estado = 'registrado' AND m.fecha <= p_hasta
    ) s
   WHERE v_banco IS NOT NULL AND p_cuenta_id IS NULL
     AND cb.junta_id = p_junta_id AND cb.banco = v_banco AND cb.tipo <> 'caja'
     AND cb.estado = 'inactivo' AND s.saldo <> 0
   ORDER BY 8 DESC, 3, 1;
END $function$
;

CREATE OR REPLACE FUNCTION public.fn_conciliacion_vigente(p_junta_id integer, p_cuenta_id integer, p_banco character varying, p_desde date)
 RETURNS bigint
 LANGUAGE sql
 STABLE
AS $function$
  SELECT v.conciliacion_id
    FROM vw_conciliaciones_vigencia v
    JOIN conciliaciones c ON c.conciliacion_id = v.conciliacion_id
   WHERE v.junta_id = p_junta_id
     AND c.fecha_desde = p_desde
     AND v.reemplazada_por IS NULL
     AND v.origen = CASE WHEN p_cuenta_id IS NOT NULL THEN 'cuenta:' || p_cuenta_id
                         ELSE 'banco:' || nullif(btrim(p_banco), '') END
   ORDER BY v.conciliacion_id DESC
   LIMIT 1
$function$
;

CREATE OR REPLACE FUNCTION public.fn_conciliaciones_inmutable()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  RAISE EXCEPTION 'Las conciliaciones son historial inmutable: no se pueden modificar ni borrar (%).', TG_TABLE_NAME
    USING ERRCODE = 'CO009',
          HINT = 'Genere una nueva conciliación del mismo periodo para reemplazarla.';
END $function$
;

CREATE OR REPLACE FUNCTION public.fn_conexion_valida_tarifa()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE v_ter boolean;
BEGIN
  IF NEW.tipo_tarifa_id IS NULL THEN
    v_ter := COALESCE(fn_abonado_es_tercera_edad(NEW.abonado_id), false);
    IF fn_tipo_tarifa_para(NEW.junta_id, v_ter, NEW.tiene_cisterna) IS NULL THEN
      RAISE EXCEPTION 'La junta % no tiene una tarifa activa para esta propiedad (cisterna: %, tercera edad: %). Crea la tarifa o asigna una excepcion',
        NEW.junta_id, NEW.tiene_cisterna, v_ter;
    END IF;
  END IF;
  RETURN NEW;
END
$function$
;

CREATE OR REPLACE FUNCTION public.fn_crear_mensualidad(p_conexion integer, p_periodo date, p_usuario integer)
 RETURNS bigint
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_per   date := fn_primer_dia_mes(p_periodo);
  v_co    conexiones%ROWTYPE;
  v_dia   smallint;
  v_t     tarifas%ROWTYPE;
  v_cargo bigint;
BEGIN
  SELECT * INTO v_co FROM conexiones WHERE conexion_id = p_conexion;
  IF NOT FOUND OR v_co.estado <> 'activa' THEN RETURN NULL; END IF;
  IF v_co.fecha_alta IS NOT NULL AND v_per < fn_primer_dia_mes(v_co.fecha_alta) THEN RETURN NULL; END IF;

  SELECT * INTO v_t FROM tarifas
  WHERE tipo_tarifa_id = fn_tarifa_conexion(p_conexion) AND v_per >= vigente_desde AND (vigente_hasta IS NULL OR v_per <= vigente_hasta)
    AND estado = 'activa';
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT dia_vencimiento_mes INTO v_dia FROM juntas WHERE junta_id = v_co.junta_id;

  INSERT INTO cargos (junta_id, conexion_id, tipo, periodo, descripcion, monto, fecha_emision, fecha_vencimiento, estado, usuario_id, tarifa_id)
  VALUES (v_co.junta_id, p_conexion, 'mensualidad', v_per, 'Mensualidad ' || to_char(v_per, 'YYYY-MM'),
          v_t.monto_mensual, LEAST(v_per, fn_hoy()), v_per + (v_dia - 1), 'pendiente', p_usuario, v_t.tarifa_id)
  ON CONFLICT (conexion_id, periodo) WHERE tipo = 'mensualidad' AND estado <> 'anulado' DO NOTHING
  RETURNING cargo_id INTO v_cargo;
  RETURN v_cargo;
END
$function$
;

CREATE OR REPLACE FUNCTION public.fn_cuentas_bancarias_control()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.fecha_apertura := coalesce(NEW.fecha_apertura, fn_hoy());
    IF NEW.estado = 'inactivo' THEN
      NEW.fecha_cierre := coalesce(NEW.fecha_cierre, fn_hoy());
    END IF;
    RETURN NEW;
  END IF;

  -- D6: el banco forma parte del origen de las conciliaciones
  IF NEW.banco IS DISTINCT FROM OLD.banco
     AND EXISTS (SELECT 1 FROM conciliaciones_detalle d
                  WHERE d.cuenta_id = OLD.cuenta_id AND d.tipo_linea = 'saldo_inicial') THEN
    RAISE EXCEPTION 'La cuenta % ya tiene conciliaciones: no se puede cambiar su banco.', OLD.cuenta_id
      USING ERRCODE = 'CO012',
            HINT = 'Cree una cuenta nueva en el otro banco e inactive esta.';
  END IF;

  IF OLD.estado = 'activo' AND NEW.estado = 'inactivo' THEN
    NEW.fecha_cierre := coalesce(NEW.fecha_cierre, fn_hoy());
  ELSIF OLD.estado = 'inactivo' AND NEW.estado = 'activo' THEN
    NEW.fecha_cierre := NULL;
  END IF;
  RETURN NEW;
END $function$
;

CREATE OR REPLACE FUNCTION public.fn_cuentas_del_mes(p_junta_id integer, p_mes date)
 RETURNS TABLE(cuenta_id integer, banco character varying, cuenta character varying, estado_actual character varying, fecha_apertura date, fecha_cierre date, existencia character varying, motivo character varying)
 LANGUAGE sql
 STABLE
AS $function$
  WITH r AS (
    SELECT date_trunc('month', p_mes)::date AS m0,
           (date_trunc('month', p_mes) + interval '1 month - 1 day')::date AS m1
  ), x AS (
    SELECT cb.*, r.m0, r.m1,
           EXISTS (SELECT 1 FROM movimientos m WHERE m.cuenta_id = cb.cuenta_id
                    AND m.fecha BETWEEN r.m0 AND r.m1) AS actividad,
           EXISTS (SELECT 1 FROM movimientos m WHERE m.cuenta_id = cb.cuenta_id
                    AND m.fecha <= r.m1) AS actividad_previa,
           cb.saldo_inicial + coalesce((SELECT sum(CASE WHEN cf.tipo = 'ingreso' THEN m.monto ELSE -m.monto END)
                                          FROM movimientos m JOIN categorias_financieras cf ON cf.categoria_id = m.categoria_id
                                         WHERE m.cuenta_id = cb.cuenta_id AND m.estado = 'registrado'
                                           AND m.fecha < r.m0), 0) AS saldo_al_inicio
      FROM cuentas_bancarias cb CROSS JOIN r
     WHERE cb.junta_id = p_junta_id
  )
  SELECT x.cuenta_id, x.banco, coalesce(x.numero_cuenta, x.alias), x.estado,
         x.fecha_apertura, x.fecha_cierre,
         CASE
           WHEN x.actividad                                                   THEN 'existia'
           WHEN x.fecha_apertura IS NOT NULL AND x.fecha_apertura > x.m1      THEN 'no_existia'
           WHEN x.fecha_cierre IS NOT NULL AND x.fecha_cierre < x.m0
                AND x.saldo_al_inicio <> 0                                    THEN 'existia'
           WHEN x.fecha_cierre IS NOT NULL AND x.fecha_cierre < x.m0          THEN 'no_existia'
           WHEN x.fecha_apertura IS NOT NULL
                AND (x.fecha_cierre IS NOT NULL OR x.estado = 'activo')       THEN 'existia'
           WHEN x.estado = 'activo' AND x.actividad_previa                    THEN 'existia'
           ELSE 'desconocida'
         END::varchar,
         CASE
           WHEN x.actividad                                                   THEN 'actividad_en_el_mes'
           WHEN x.fecha_apertura IS NOT NULL AND x.fecha_apertura > x.m1      THEN 'abierta_despues'
           WHEN x.fecha_cierre IS NOT NULL AND x.fecha_cierre < x.m0
                AND x.saldo_al_inicio <> 0                                    THEN 'inactiva_con_saldo'
           WHEN x.fecha_cierre IS NOT NULL AND x.fecha_cierre < x.m0          THEN 'cerrada_antes'
           WHEN x.fecha_apertura IS NOT NULL
                AND (x.fecha_cierre IS NOT NULL OR x.estado = 'activo')       THEN 'fechas_registradas'
           WHEN x.estado = 'activo' AND x.actividad_previa                    THEN 'actividad_anterior'
           WHEN x.fecha_apertura IS NULL                                      THEN 'apertura_sin_fecha'
           ELSE 'cierre_sin_fecha'
         END::varchar
    FROM x
   ORDER BY x.cuenta_id
$function$
;

CREATE OR REPLACE FUNCTION public.fn_edad(p_nacimiento date, p_ref date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE sql
 STABLE
AS $function$ SELECT date_part('year', age(COALESCE(p_ref, fn_hoy()), p_nacimiento))::int $function$
;

CREATE OR REPLACE FUNCTION public.fn_generar_conciliacion(p_junta_id integer, p_usuario_id integer, p_desde date, p_hasta date, p_cuenta_id integer, p_banco character varying, p_saldos_reales jsonb, p_reemplaza_id bigint DEFAULT NULL::bigint, p_clave uuid DEFAULT NULL::uuid)
 RETURNS TABLE(conciliacion_id_generada bigint, repetida boolean)
 LANGUAGE plpgsql
AS $function$
#variable_conflict use_column
DECLARE
  v_banco      varchar(80) := nullif(btrim(p_banco), '');
  v_origen     text;
  v_huella     text;
  v_ids        int[];
  v_c          int;
  v_cont       record;
  v_rep        record;
  v_idem       record;
  v_cab        record;
  v_conc_id    bigint;
  v_pendientes bigint[];
  v_faltan     int[];
BEGIN
  -- Periodo (decisión 3: solo se bloquea lo futuro)
  IF p_desde IS NULL OR p_hasta IS NULL OR p_desde > p_hasta THEN
    RAISE EXCEPTION 'Periodo inválido: la fecha inicial debe ser menor o igual a la final.'
      USING ERRCODE = 'CO001';
  END IF;
  IF p_hasta > fn_hoy() THEN
    RAISE EXCEPTION 'Periodo inválido: no se puede conciliar una fecha futura (%).', p_hasta
      USING ERRCODE = 'CO001', DETAIL = json_build_object('hasta', p_hasta, 'hoy', fn_hoy())::text;
  END IF;

  -- Origen
  IF (p_cuenta_id IS NULL) = (v_banco IS NULL) THEN
    RAISE EXCEPTION 'Indique una cuenta o un banco (solo uno de los dos).' USING ERRCODE = 'CO007';
  END IF;
  v_origen := CASE WHEN p_cuenta_id IS NOT NULL THEN 'cuenta:' || p_cuenta_id ELSE 'banco:' || v_banco END;

  -- Saldos reales: forma completa antes de tocar nada
  IF p_saldos_reales IS NULL OR jsonb_typeof(p_saldos_reales) <> 'array'
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_saldos_reales) e
                 WHERE jsonb_typeof(e) <> 'object'
                    OR NOT coalesce(e->>'cuentaId', '') ~ '^\d{1,9}$'
                    OR NOT coalesce(e->>'saldoReal', '') ~ '^-?\d{1,12}(\.\d{1,2})?$'
                    OR length(btrim(coalesce(e->>'nota', ''))) > 200)
     OR (SELECT count(*) FROM jsonb_array_elements(p_saldos_reales))
        <> (SELECT count(DISTINCT e->>'cuentaId') FROM jsonb_array_elements(p_saldos_reales) e) THEN
    RAISE EXCEPTION 'Saldos reales inválidos: una lista con un saldo por cuenta, sin repetir, con hasta 2 decimales.'
      USING ERRCODE = 'CO004';
  END IF;

  -- D7: superadmin no genera ni regenera
  IF EXISTS (SELECT 1 FROM usuarios_roles ur JOIN roles r ON r.rol_id = ur.rol_id
              WHERE ur.usuario_id = p_usuario_id AND r.codigo = 'superadmin') THEN
    RAISE EXCEPTION 'El superadmin no puede generar ni regenerar conciliaciones.' USING ERRCODE = 'CO008';
  END IF;

  -- Huella de la petición normalizada (D2)
  v_huella := encode(sha256(convert_to(jsonb_build_object(
      'usuario', p_usuario_id, 'desde', p_desde, 'hasta', p_hasta,
      'origen', v_origen, 'reemplaza', p_reemplaza_id,
      'saldos', (SELECT jsonb_agg(jsonb_build_object(
                          'cuenta', (e->>'cuentaId')::int,
                          'real',   (e->>'saldoReal')::numeric(14,2),
                          'nota',   nullif(btrim(e->>'nota'), ''))
                        ORDER BY (e->>'cuentaId')::int)
                   FROM jsonb_array_elements(p_saldos_reales) e))::text, 'UTF8')), 'hex');

  -- Candado de la junta (D5): desde aquí todo se valida contra la versión actual
  PERFORM pg_advisory_xact_lock(hashtext('water7.conciliaciones'), p_junta_id);

  -- D2: misma clave → misma respuesta; clave reusada con otra petición → error
  IF p_clave IS NOT NULL THEN
    SELECT i.conciliacion_id, i.huella INTO v_idem
      FROM conciliaciones_idempotencia i
     WHERE i.junta_id = p_junta_id AND i.clave = p_clave;
    IF FOUND THEN
      IF v_idem.huella = v_huella THEN
        RETURN QUERY SELECT v_idem.conciliacion_id, true;
        RETURN;
      END IF;
      RAISE EXCEPTION 'La clave de idempotencia ya se usó con otra petición.'
        USING ERRCODE = 'CO013', DETAIL = json_build_object('conciliacionId', v_idem.conciliacion_id)::text;
    END IF;
  END IF;

  -- Cuentas del origen (valida CO003/CO007) y se bloquean para lectura
  SELECT array_agg(o.id_cuenta ORDER BY o.id_cuenta) INTO v_ids
    FROM fn_conciliacion_cuentas_origen(p_junta_id, p_cuenta_id, v_banco) o;
  PERFORM 1 FROM cuentas_bancarias c WHERE c.cuenta_id = ANY (v_ids) ORDER BY c.cuenta_id FOR SHARE;

  -- D6: reemplazaId explícito, validado contra la versión vigente
  IF p_reemplaza_id IS NOT NULL THEN
    SELECT c.conciliacion_id, c.fecha_desde, v.origen, v.reemplazada_por INTO v_rep
      FROM conciliaciones c JOIN vw_conciliaciones_vigencia v ON v.conciliacion_id = c.conciliacion_id
     WHERE c.conciliacion_id = p_reemplaza_id AND c.junta_id = p_junta_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'La conciliación % no existe en esta junta.', p_reemplaza_id
        USING ERRCODE = 'CO011', DETAIL = json_build_object('motivo', 'no_existe')::text;
    END IF;
    IF v_rep.reemplazada_por IS NOT NULL THEN
      RAISE EXCEPTION 'La conciliación % ya fue reemplazada por la %.', p_reemplaza_id, v_rep.reemplazada_por
        USING ERRCODE = 'CO011',
              DETAIL = json_build_object('motivo', 'ya_reemplazada',
                                         'vigenteId', fn_conciliacion_vigente(p_junta_id, p_cuenta_id, v_banco, p_desde))::text;
    END IF;
    IF v_rep.origen <> v_origen OR v_rep.fecha_desde <> p_desde THEN
      RAISE EXCEPTION 'La conciliación % no es del mismo origen y fecha inicial.', p_reemplaza_id
        USING ERRCODE = 'CO011', DETAIL = json_build_object('motivo', 'otro_origen_o_fecha')::text;
    END IF;
  END IF;

  -- Datos de trabajo (se borran al terminar la transacción)
  CREATE TEMP TABLE IF NOT EXISTS _concil_cuentas (
    cuenta_id     integer PRIMARY KEY,
    saldo_inicial numeric(14,2) NOT NULL,
    saldo_real    numeric(14,2) NOT NULL,
    nota          varchar(200),
    ingresos      numeric(14,2) NOT NULL DEFAULT 0,
    egresos       numeric(14,2) NOT NULL DEFAULT 0
  ) ON COMMIT DROP;
  CREATE TEMP TABLE IF NOT EXISTS _concil_lineas (
    movimiento_id       bigint PRIMARY KEY,
    cuenta_id           integer NOT NULL,
    fecha               date NOT NULL,
    concepto            varchar(250) NOT NULL,
    categoria_id        integer NOT NULL,
    tipo                varchar(10) NOT NULL,
    monto               numeric(12,2) NOT NULL,
    pago_id             bigint,
    estado_verificacion varchar(12)
  ) ON COMMIT DROP;
  DELETE FROM _concil_cuentas;
  DELETE FROM _concil_lineas;

  -- Continuidad y saldo real por cuenta
  FOREACH v_c IN ARRAY v_ids LOOP
    SELECT * INTO v_cont FROM fn_conciliacion_continuidad(v_c, v_origen, p_desde, p_hasta);

    IF v_cont.motivo IS NOT NULL THEN
      RAISE EXCEPTION '%',
        CASE v_cont.motivo
          WHEN 'otro_origen'         THEN format('Traslape: la cuenta %s ya está conciliada desde %s en otra conciliación (%s).', v_c, p_desde, v_cont.vigente_mismo_inicio_origen)
          WHEN 'traslape_reemplazo'  THEN format('Traslape: para reemplazar un cierre que no es el último de la cuenta %s, el periodo debe ser el mismo.', v_c)
          WHEN 'traslape'            THEN format('Traslape: la cuenta %s ya está conciliada hasta %s.', v_c, v_cont.ultima_hasta)
          WHEN 'hueco'               THEN format('Hueco: la cuenta %s está conciliada hasta %s; el periodo debe empezar el %s.', v_c, v_cont.ultima_hasta, v_cont.siguiente_desde)
          ELSE                            format('La cuenta %s tiene movimientos antes del %s: la primera conciliación debe empezar desde el primer movimiento.', v_c, p_desde)
        END
        USING ERRCODE = 'CO002',
              DETAIL = json_build_object('cuentaId', v_c, 'motivo', v_cont.motivo,
                                         'siguienteDesde', v_cont.siguiente_desde)::text;
    END IF;

    IF v_cont.vigente_mismo_inicio_id IS NOT NULL THEN
      IF p_reemplaza_id IS NULL THEN
        RAISE EXCEPTION 'Ya existe la conciliación % de este origen desde %: envíe reemplazaId para rehacerla.',
                        v_cont.vigente_mismo_inicio_id, p_desde
          USING ERRCODE = 'CO010',
                DETAIL = json_build_object('vigenteId', v_cont.vigente_mismo_inicio_id)::text;
      ELSIF v_cont.vigente_mismo_inicio_id <> p_reemplaza_id THEN
        RAISE EXCEPTION 'La versión vigente de la cuenta % es la conciliación %, no la %.',
                        v_c, v_cont.vigente_mismo_inicio_id, p_reemplaza_id
          USING ERRCODE = 'CO011',
                DETAIL = json_build_object('motivo', 'no_vigente', 'vigenteId', v_cont.vigente_mismo_inicio_id)::text;
      END IF;
    END IF;

    INSERT INTO _concil_cuentas (cuenta_id, saldo_inicial, saldo_real, nota)
    SELECT v_c, v_cont.saldo_inicial, (e->>'saldoReal')::numeric(14,2), nullif(btrim(e->>'nota'), '')
      FROM jsonb_array_elements(p_saldos_reales) e
     WHERE (e->>'cuentaId')::int = v_c;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Falta el saldo real de la cuenta %.', v_c
        USING ERRCODE = 'CO004', DETAIL = json_build_object('cuentaId', v_c)::text;
    END IF;
  END LOOP;

  -- Saldos reales de cuentas que no son del origen
  SELECT array_agg((e->>'cuentaId')::int) INTO v_faltan
    FROM jsonb_array_elements(p_saldos_reales) e
   WHERE NOT ((e->>'cuentaId')::int = ANY (v_ids));
  IF v_faltan IS NOT NULL THEN
    RAISE EXCEPTION 'Hay saldos reales de cuentas que no son de esta conciliación.'
      USING ERRCODE = 'CO004', DETAIL = json_build_object('cuentaIds', v_faltan)::text;
  END IF;

  -- Reemplazo: deben entrar todas las cuentas de la conciliación reemplazada
  IF p_reemplaza_id IS NOT NULL THEN
    SELECT array_agg(p.cuenta_id ORDER BY p.cuenta_id) INTO v_faltan
      FROM vw_conciliaciones_por_cuenta p
     WHERE p.conciliacion_id = p_reemplaza_id AND NOT (p.cuenta_id = ANY (v_ids));
    IF v_faltan IS NOT NULL THEN
      RAISE EXCEPTION 'Para reemplazar la conciliación % deben incluirse todas sus cuentas.', p_reemplaza_id
        USING ERRCODE = 'CO002',
              DETAIL = json_build_object('motivo', 'reemplazo_incompleto', 'cuentaIdsFaltantes', v_faltan)::text;
    END IF;
  END IF;

  -- UNA sola lectura de movimientos: totales y detalle salen de aquí
  INSERT INTO _concil_lineas
  SELECT m.movimiento_id, m.cuenta_id, m.fecha, m.descripcion, m.categoria_id, cf.tipo, m.monto,
         m.pago_id, pg.estado_verificacion
    FROM movimientos m
    JOIN categorias_financieras cf ON cf.categoria_id = m.categoria_id
    LEFT JOIN pagos pg ON pg.pago_id = m.pago_id
   WHERE m.cuenta_id = ANY (v_ids) AND m.estado = 'registrado'
     AND m.fecha BETWEEN p_desde AND p_hasta;

  -- Opción A: pagos pendientes del origen y periodo bloquean
  SELECT array_agg(DISTINCT l.pago_id ORDER BY l.pago_id) INTO v_pendientes
    FROM _concil_lineas l WHERE l.estado_verificacion = 'pendiente';
  IF v_pendientes IS NOT NULL THEN
    RAISE EXCEPTION 'Hay % pago(s) pendiente(s) de verificar en el periodo: verifíquelos antes de conciliar.',
                    array_length(v_pendientes, 1)
      USING ERRCODE = 'CO006', DETAIL = json_build_object('pagoIds', v_pendientes)::text;
  END IF;

  -- Rechazados no cuentan (sp_pago_verificar ya anula su movimiento; doble seguro)
  DELETE FROM _concil_lineas l WHERE l.estado_verificacion = 'rechazado';

  UPDATE _concil_cuentas cc
     SET ingresos = t.ing, egresos = t.egr
    FROM (SELECT l.cuenta_id,
                 coalesce(sum(l.monto) FILTER (WHERE l.tipo = 'ingreso'), 0) AS ing,
                 coalesce(sum(l.monto) FILTER (WHERE l.tipo = 'egreso'), 0)  AS egr
            FROM _concil_lineas l GROUP BY l.cuenta_id) t
   WHERE t.cuenta_id = cc.cuenta_id;

  -- Cabecera (copia de banco/cuenta como estaban al conciliar)
  IF p_cuenta_id IS NOT NULL THEN
    SELECT cb.banco, coalesce(cb.numero_cuenta, cb.alias) AS cuenta INTO v_cab
      FROM cuentas_bancarias cb WHERE cb.cuenta_id = p_cuenta_id;
  ELSE
    SELECT v_banco AS banco, NULL::varchar AS cuenta INTO v_cab;
  END IF;

  INSERT INTO conciliaciones (junta_id, cuenta_id, banco, cuenta, fecha_desde, fecha_hasta,
                              saldo_inicial, total_debe, total_haber, saldo_final,
                              generado_por, generado_en)
  SELECT p_junta_id, p_cuenta_id, v_cab.banco, v_cab.cuenta, p_desde, p_hasta,
         sum(cc.saldo_inicial),
         sum(greatest(cc.saldo_inicial, 0) + cc.ingresos),
         sum(greatest(-cc.saldo_inicial, 0) + cc.egresos),
         sum(cc.saldo_inicial + cc.ingresos - cc.egresos),
         p_usuario_id, now()
    FROM _concil_cuentas cc
  RETURNING conciliaciones.conciliacion_id INTO v_conc_id;

  -- Saldo real y diferencia por cuenta
  INSERT INTO conciliaciones_saldos_reales (conciliacion_id, junta_id, cuenta_id, saldo_libro, saldo_real, nota)
  SELECT v_conc_id, p_junta_id, cc.cuenta_id, cc.saldo_inicial + cc.ingresos - cc.egresos, cc.saldo_real, cc.nota
    FROM _concil_cuentas cc;

  -- Detalle tipo «auxiliar de bancos»
  INSERT INTO conciliaciones_detalle (conciliacion_id, junta_id, linea, tipo_linea, cuenta_id,
                                      banco, cuenta, fecha, concepto, debe, haber, saldo,
                                      movimiento_id, categoria_id)
  WITH lineas AS (
    SELECT cc.cuenta_id, 0 AS orden, p_desde AS fecha, NULL::bigint AS movimiento_id,
           'saldo_inicial'::varchar AS tipo_linea, 'Saldo inicial'::varchar AS concepto,
           greatest(cc.saldo_inicial, 0) AS debe, greatest(-cc.saldo_inicial, 0) AS haber,
           NULL::int AS categoria_id
      FROM _concil_cuentas cc
    UNION ALL
    SELECT l.cuenta_id, 1, l.fecha, l.movimiento_id, 'movimiento', l.concepto,
           CASE WHEN l.tipo = 'ingreso' THEN l.monto ELSE 0 END,
           CASE WHEN l.tipo = 'egreso'  THEN l.monto ELSE 0 END,
           l.categoria_id
      FROM _concil_lineas l
  )
  SELECT v_conc_id, p_junta_id,
         row_number() OVER (ORDER BY ln.cuenta_id, ln.orden, ln.fecha, ln.movimiento_id)::int,
         ln.tipo_linea, ln.cuenta_id,
         coalesce(cb.banco, 'Caja'),
         coalesce(cb.numero_cuenta, cb.alias, 'Caja'),
         ln.fecha, ln.concepto, ln.debe, ln.haber,
         sum(ln.debe - ln.haber) OVER (PARTITION BY ln.cuenta_id
                                       ORDER BY ln.orden, ln.fecha, ln.movimiento_id
                                       ROWS UNBOUNDED PRECEDING),
         ln.movimiento_id, ln.categoria_id
    FROM lineas ln JOIN cuentas_bancarias cb ON cb.cuenta_id = ln.cuenta_id;

  -- D2: registrar la clave en la misma transacción
  IF p_clave IS NOT NULL THEN
    INSERT INTO conciliaciones_idempotencia (junta_id, clave, usuario_id, huella, conciliacion_id)
    VALUES (p_junta_id, p_clave, p_usuario_id, v_huella, v_conc_id);
  END IF;

  -- Decisión 8: sin fn_bitacora; Backend audita CREAR_CONCILIACION (no en las repetidas).
  RETURN QUERY SELECT v_conc_id, false;
END $function$
;

CREATE OR REPLACE FUNCTION public.fn_hoy()
 RETURNS date
 LANGUAGE sql
 STABLE
AS $function$ SELECT (now() AT TIME ZONE 'America/Tegucigalpa')::date $function$
;

CREATE OR REPLACE FUNCTION public.fn_invitaciones_alta()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF NEW.estado <> 'pendiente' THEN
        RAISE EXCEPTION 'Una invitación nueva debe crearse como pendiente'
            USING ERRCODE = 'check_violation';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM juntas WHERE junta_id = NEW.junta_id AND estado = 'activo') THEN
        RAISE EXCEPTION 'La junta % no existe o está inactiva', NEW.junta_id
            USING ERRCODE = 'check_violation';
    END IF;

    IF EXISTS (SELECT 1 FROM usuarios WHERE lower(btrim(correo)) = NEW.correo) THEN
        RAISE EXCEPTION 'Ya existe una cuenta con el correo %', NEW.correo
            USING ERRCODE = 'IV002';
    END IF;

    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.fn_invitaciones_borrado()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF OLD.estado <> 'pendiente' OR OLD.expira_en >= now() - interval '30 days' THEN
        RAISE EXCEPTION 'La invitación % no se puede borrar, solo las pendientes vencidas hace más de 30 días', OLD.invitacion_id
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.fn_invitaciones_guarda()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF OLD.estado <> 'pendiente' THEN
        RAISE EXCEPTION 'La invitación % ya está %, no admite cambios', OLD.invitacion_id, OLD.estado
            USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.invitacion_id IS DISTINCT FROM OLD.invitacion_id
       OR NEW.junta_id    IS DISTINCT FROM OLD.junta_id
       OR NEW.correo       IS DISTINCT FROM OLD.correo
       OR NEW.creada_por  IS DISTINCT FROM OLD.creada_por
       OR NEW.creada_en   IS DISTINCT FROM OLD.creada_en THEN
        RAISE EXCEPTION 'No se pueden modificar junta, correo, autor ni fecha de creación de la invitación %', OLD.invitacion_id
            USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.envios < OLD.envios THEN
        RAISE EXCEPTION 'El contador de envíos de la invitación % no puede disminuir', OLD.invitacion_id
            USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.token_hash IS DISTINCT FROM OLD.token_hash AND NEW.envios <= OLD.envios THEN
        RAISE EXCEPTION 'Un reenvío con token nuevo debe incrementar los envíos de la invitación %', OLD.invitacion_id
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.fn_invitaciones_requiere_rol()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM invitaciones_roles WHERE invitacion_id = NEW.invitacion_id) THEN
        RAISE EXCEPTION 'La invitación % debe tener al menos un rol', NEW.invitacion_id
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.fn_invitaciones_roles_guarda()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_invitacion bigint;
    v_estado     text;
BEGIN
    v_invitacion := CASE WHEN TG_OP = 'DELETE' THEN OLD.invitacion_id ELSE NEW.invitacion_id END;

    -- Si la invitación ya no existe (borrado en cascada) no hay nada que validar
    SELECT estado INTO v_estado FROM invitaciones WHERE invitacion_id = v_invitacion;
    IF FOUND AND v_estado <> 'pendiente' THEN
        RAISE EXCEPTION 'Los roles de la invitación % no se pueden cambiar porque está %', v_invitacion, v_estado
            USING ERRCODE = 'check_violation';
    END IF;

    IF TG_OP <> 'DELETE' THEN
        IF EXISTS (
            SELECT 1 FROM roles r
             WHERE r.rol_id   = NEW.rol_id
               AND r.junta_id = NEW.junta_id
               AND r.codigo   = 'superadmin'
        ) THEN
            RAISE EXCEPTION 'El rol superadmin no se puede asignar mediante invitación'
                USING ERRCODE = 'check_violation';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM roles r
             WHERE r.rol_id   = NEW.rol_id
               AND r.junta_id = NEW.junta_id
               AND r.estado   = 'activo'
        ) THEN
            RAISE EXCEPTION 'El rol % está inactivo y no se puede asignar mediante invitación', NEW.rol_id
                USING ERRCODE = 'check_violation';
        END IF;
        RETURN NEW;
    END IF;

    RETURN OLD;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.fn_meses_adeudados(p_conexion integer)
 RETURNS integer
 LANGUAGE sql
 STABLE
AS $function$ SELECT count(DISTINCT c.periodo)::int FROM cargos c WHERE c.conexion_id = p_conexion AND c.tipo = 'mensualidad' AND c.estado <> 'anulado' AND c.fecha_vencimiento < fn_hoy() AND c.monto > COALESCE((SELECT sum(pd.monto_aplicado) FROM pago_detalle pd JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado = 'registrado' AND p.estado_verificacion <> 'rechazado' WHERE pd.cargo_id = c.cargo_id), 0) $function$
;

CREATE OR REPLACE FUNCTION public.fn_movimientos_marcar_cambio()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF (NEW.fecha, NEW.monto, NEW.cuenta_id, NEW.categoria_id, NEW.estado)
     IS DISTINCT FROM
     (OLD.fecha, OLD.monto, OLD.cuenta_id, OLD.categoria_id, OLD.estado) THEN
    NEW.actualizado_en := now();
  END IF;
  RETURN NEW;
END $function$
;

CREATE OR REPLACE FUNCTION public.fn_pago_cuadra()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_pago    bigint;
  v_total   numeric(12,2);
  v_estado  varchar(10);
  v_suma    numeric(12,2);
BEGIN
  v_pago := CASE WHEN TG_TABLE_NAME = 'pagos' THEN COALESCE(NEW.pago_id, OLD.pago_id)
                 ELSE COALESCE(NEW.pago_id, OLD.pago_id) END;
  SELECT total, estado INTO v_total, v_estado FROM pagos WHERE pago_id = v_pago;
  IF NOT FOUND OR v_estado = 'anulado' THEN RETURN NULL; END IF;
  SELECT COALESCE(sum(monto_aplicado), 0) INTO v_suma FROM pago_detalle WHERE pago_id = v_pago;
  IF v_suma <> v_total THEN
    RAISE EXCEPTION 'El pago % no cuadra: total % pero el detalle suma %', v_pago, v_total, v_suma
      USING HINT = 'Inserta el pago y todo su detalle en la misma transaccion';
  END IF;
  RETURN NULL;
END
$function$
;

CREATE OR REPLACE FUNCTION public.fn_pago_detalle_estado()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_OP IN ('INSERT', 'UPDATE') THEN PERFORM fn_cargo_recalcular_estado(NEW.cargo_id); END IF;
  IF TG_OP IN ('UPDATE', 'DELETE') AND (TG_OP = 'DELETE' OR OLD.cargo_id <> NEW.cargo_id) THEN
    PERFORM fn_cargo_recalcular_estado(OLD.cargo_id);
  END IF;
  RETURN NULL;
END
$function$
;

CREATE OR REPLACE FUNCTION public.fn_pago_detalle_valida()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ DECLARE v_total numeric(12,2); v_estado_p varchar(10); v_monto numeric(12,2); v_estado_c varchar(10); v_otros_c numeric(12,2); v_otros_p numeric(12,2); BEGIN SELECT total, estado INTO v_total, v_estado_p FROM pagos WHERE pago_id = NEW.pago_id FOR UPDATE; SELECT monto, estado INTO v_monto, v_estado_c FROM cargos WHERE cargo_id = NEW.cargo_id FOR UPDATE; IF TG_OP = 'INSERT' AND v_estado_p = 'anulado' THEN RAISE EXCEPTION 'No se puede aplicar un pago anulado (pago %)', NEW.pago_id; END IF; IF v_estado_c = 'anulado' THEN RAISE EXCEPTION 'No se puede aplicar un pago a un cargo anulado (cargo %)', NEW.cargo_id; END IF; SELECT COALESCE(sum(pd.monto_aplicado), 0) INTO v_otros_c FROM pago_detalle pd JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado = 'registrado' AND p.estado_verificacion <> 'rechazado' WHERE pd.cargo_id = NEW.cargo_id AND pd.pago_detalle_id <> NEW.pago_detalle_id; IF v_otros_c + NEW.monto_aplicado > v_monto THEN RAISE EXCEPTION 'El pago supera el saldo del cargo %: monto %, ya aplicado %, intento %', NEW.cargo_id, v_monto, v_otros_c, NEW.monto_aplicado; END IF; SELECT COALESCE(sum(monto_aplicado), 0) INTO v_otros_p FROM pago_detalle WHERE pago_id = NEW.pago_id AND pago_detalle_id <> NEW.pago_detalle_id; IF v_otros_p + NEW.monto_aplicado > v_total THEN RAISE EXCEPTION 'El detalle supera el total del pago %: total %, ya aplicado %, intento %', NEW.pago_id, v_total, v_otros_p, NEW.monto_aplicado; END IF; RETURN NEW; END $function$
;

CREATE OR REPLACE FUNCTION public.fn_pagos_estado_cargos()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE r record;
BEGIN
  FOR r IN SELECT cargo_id FROM pago_detalle WHERE pago_id = NEW.pago_id LOOP
    PERFORM fn_cargo_recalcular_estado(r.cargo_id);
  END LOOP;
  RETURN NULL;
END
$function$
;

CREATE OR REPLACE FUNCTION public.fn_pagos_valida()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE v_aplicado numeric(12,2);
BEGIN
  IF OLD.estado = 'anulado' AND NEW.estado = 'registrado' THEN
    RAISE EXCEPTION 'Un pago anulado no se puede volver a registrar (pago %): registra uno nuevo', OLD.pago_id;
  END IF;
  IF NEW.estado = 'registrado' AND NEW.total <> OLD.total THEN
    SELECT COALESCE(sum(monto_aplicado), 0) INTO v_aplicado FROM pago_detalle WHERE pago_id = NEW.pago_id;
    IF NEW.total < v_aplicado THEN
      RAISE EXCEPTION 'El total del pago % (%) no puede ser menor a lo ya aplicado (%)', NEW.pago_id, NEW.total, v_aplicado;
    END IF;
  END IF;
  RETURN NEW;
END
$function$
;

CREATE OR REPLACE FUNCTION public.fn_permisos_auth_version()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ BEGIN UPDATE usuarios SET auth_version = auth_version + 1 WHERE usuario_id IN (SELECT ur.usuario_id FROM usuarios_roles ur JOIN roles_permisos rp ON rp.rol_id = ur.rol_id WHERE rp.permiso_id IN (SELECT permiso_id FROM new_rows)); RETURN NULL; END $function$
;

CREATE OR REPLACE FUNCTION public.fn_primer_dia_mes(p_fecha date)
 RETURNS date
 LANGUAGE sql
 IMMUTABLE
AS $function$ SELECT make_date(EXTRACT(YEAR FROM p_fecha)::int, EXTRACT(MONTH FROM p_fecha)::int, 1) $function$
;

CREATE OR REPLACE FUNCTION public.fn_registrar_pago(p_conexion integer, p_monto numeric, p_metodo character varying, p_usuario integer, p_referencia character varying DEFAULT NULL::character varying, p_fecha date DEFAULT NULL::date, p_cuenta integer DEFAULT NULL::integer, p_anticipar boolean DEFAULT false, p_serie character varying DEFAULT 'SIS'::character varying, p_numero_recibo character varying DEFAULT NULL::character varying, p_descripcion character varying DEFAULT NULL::character varying, p_clave_idempotencia uuid DEFAULT NULL::uuid)
 RETURNS bigint
 LANGUAGE plpgsql
AS $function$ DECLARE v_co conexiones%ROWTYPE; v_fecha date := COALESCE(p_fecha, fn_hoy()); v_cuenta int; v_rest numeric(12,2) := round(p_monto, 2); v_aplicar numeric(12,2); v_cargos bigint[] := '{}'; v_montos numeric[] := '{}'; r record; v_per date; v_cargo bigint; v_saldo numeric(12,2); v_guard int := 0; v_num varchar; v_pago bigint; v_prev record; i int; BEGIN IF p_monto IS NULL OR p_monto <= 0 THEN RAISE EXCEPTION 'El monto del pago debe ser mayor que cero'; END IF; SELECT * INTO v_co FROM conexiones WHERE conexion_id = p_conexion; IF NOT FOUND THEN RAISE EXCEPTION 'La conexion % no existe', p_conexion; END IF; PERFORM pg_advisory_xact_lock(hashtext('pago_conexion'), p_conexion); IF p_clave_idempotencia IS NOT NULL THEN SELECT pago_id, conexion_id, total INTO v_prev FROM pagos WHERE junta_id = v_co.junta_id AND clave_idempotencia = p_clave_idempotencia; IF FOUND THEN IF v_prev.conexion_id <> p_conexion OR v_prev.total <> round(p_monto, 2) THEN RAISE EXCEPTION 'La clave de idempotencia % ya se uso con otra conexion u otro monto', p_clave_idempotencia; END IF; RETURN v_prev.pago_id; END IF; END IF; IF v_co.estado = 'cancelada' AND (p_anticipar OR NOT EXISTS (SELECT 1 FROM cargos WHERE conexion_id = p_conexion AND estado IN ('pendiente', 'parcial'))) THEN RAISE EXCEPTION 'La conexion % esta cancelada y no tiene deuda que cobrar', v_co.codigo; END IF; IF p_metodo <> 'efectivo' AND COALESCE(btrim(p_referencia), '') = '' THEN RAISE EXCEPTION 'Un pago por % necesita numero de referencia o comprobante', p_metodo; END IF; IF p_cuenta IS NOT NULL THEN SELECT cuenta_id INTO v_cuenta FROM cuentas_bancarias WHERE cuenta_id = p_cuenta AND junta_id = v_co.junta_id AND estado = 'activo'; ELSIF p_metodo = 'efectivo' THEN SELECT cuenta_id INTO v_cuenta FROM cuentas_bancarias WHERE junta_id = v_co.junta_id AND tipo = 'caja' AND estado = 'activo' ORDER BY cuenta_id LIMIT 1; ELSE SELECT cuenta_id INTO v_cuenta FROM cuentas_bancarias WHERE junta_id = v_co.junta_id AND tipo <> 'caja' AND estado = 'activo' ORDER BY cuenta_id LIMIT 1; END IF; IF v_cuenta IS NULL THEN RAISE EXCEPTION 'No hay cuenta activa de la junta para recibir este pago'; END IF; FOR r IN SELECT c.cargo_id, c.monto - COALESCE(a.pagado, 0) AS saldo FROM cargos c LEFT JOIN LATERAL (SELECT sum(pd.monto_aplicado) AS pagado FROM pago_detalle pd JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado = 'registrado' AND p.estado_verificacion <> 'rechazado' WHERE pd.cargo_id = c.cargo_id) a ON true WHERE c.conexion_id = p_conexion AND c.estado IN ('pendiente', 'parcial') ORDER BY c.fecha_vencimiento, COALESCE(c.periodo, c.fecha_vencimiento), c.cargo_id FOR UPDATE OF c LOOP EXIT WHEN v_rest <= 0; CONTINUE WHEN r.saldo <= 0; v_aplicar := LEAST(r.saldo, v_rest); v_cargos := v_cargos || r.cargo_id; v_montos := v_montos || v_aplicar; v_rest := v_rest - v_aplicar; END LOOP; IF v_rest > 0 AND p_anticipar THEN SELECT GREATEST(COALESCE(max(periodo) + interval '1 month', fn_primer_dia_mes(fn_hoy())), fn_primer_dia_mes(fn_hoy()))::date INTO v_per FROM cargos WHERE conexion_id = p_conexion AND tipo = 'mensualidad' AND estado <> 'anulado'; WHILE v_rest > 0 AND v_guard < 24 LOOP v_cargo := fn_crear_mensualidad(p_conexion, v_per, p_usuario); IF v_cargo IS NULL THEN RAISE EXCEPTION 'No se pudo crear la mensualidad de % (conexion no activa o sin tarifa vigente)', to_char(v_per, 'YYYY-MM'); END IF; SELECT monto INTO v_saldo FROM cargos WHERE cargo_id = v_cargo; v_aplicar := LEAST(v_saldo, v_rest); v_cargos := v_cargos || v_cargo; v_montos := v_montos || v_aplicar; v_rest := v_rest - v_aplicar; v_per := (v_per + interval '1 month')::date; v_guard := v_guard + 1; END LOOP; END IF; IF v_rest > 0 THEN RAISE EXCEPTION 'El pago sobra L % despues de cubrir lo que se debe. Usa p_anticipar => true para pagar meses futuros, o reduce el monto', v_rest; END IF; v_num := COALESCE(NULLIF(btrim(p_numero_recibo), ''), fn_siguiente_recibo(v_co.junta_id, p_serie)); INSERT INTO pagos (junta_id, conexion_id, serie, numero_recibo, fecha_pago, total, metodo, referencia_comprobante, descripcion, usuario_id, cuenta_id, estado_verificacion, clave_idempotencia) VALUES (v_co.junta_id, p_conexion, p_serie, v_num, v_fecha, round(p_monto, 2), p_metodo, NULLIF(btrim(p_referencia), ''), p_descripcion, p_usuario, v_cuenta, CASE WHEN p_metodo = 'efectivo' THEN 'no_requerida' ELSE 'pendiente' END, p_clave_idempotencia) RETURNING pago_id INTO v_pago; FOR i IN 1 .. COALESCE(array_length(v_cargos, 1), 0) LOOP INSERT INTO pago_detalle (pago_id, cargo_id, conexion_id, monto_aplicado) VALUES (v_pago, v_cargos[i], p_conexion, v_montos[i]); END LOOP; INSERT INTO movimientos (categoria_id, cuenta_id, pago_id, fecha, monto, descripcion, comprobante_ref, usuario_id) SELECT mc.categoria_id, v_cuenta, v_pago, v_fecha, sum(pd.monto_aplicado), 'Ingreso por recibo ' || v_num, v_num, p_usuario FROM pago_detalle pd JOIN cargos c ON c.cargo_id = pd.cargo_id JOIN mapeo_cargo_categoria mc ON mc.tipo_cargo = c.tipo WHERE pd.pago_id = v_pago GROUP BY mc.categoria_id; PERFORM fn_bitacora(v_co.junta_id, p_usuario, 'PAGO_REGISTRADO', 'pagos', v_pago, jsonb_build_object('recibo', v_num, 'total', p_monto, 'metodo', p_metodo, 'cargos', COALESCE(array_length(v_cargos, 1), 0))); RETURN v_pago; END $function$
;

CREATE OR REPLACE FUNCTION public.fn_roles_permisos_auth_version()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ BEGIN IF TG_OP IN ('INSERT', 'UPDATE') THEN UPDATE usuarios SET auth_version = auth_version + 1 WHERE usuario_id IN (SELECT ur.usuario_id FROM usuarios_roles ur WHERE ur.rol_id IN (SELECT rol_id FROM new_rows)); END IF; IF TG_OP IN ('DELETE', 'UPDATE') THEN UPDATE usuarios SET auth_version = auth_version + 1 WHERE usuario_id IN (SELECT ur.usuario_id FROM usuarios_roles ur WHERE ur.rol_id IN (SELECT rol_id FROM old_rows)); END IF; RETURN NULL; END $function$
;

CREATE OR REPLACE FUNCTION public.fn_roles_permisos_proteger_superadmin()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ DECLARE v_rol integer; BEGIN v_rol := CASE WHEN TG_OP = 'DELETE' THEN OLD.rol_id ELSE NEW.rol_id END; IF EXISTS (SELECT 1 FROM roles WHERE rol_id = v_rol AND codigo = 'superadmin') OR (TG_OP = 'UPDATE' AND EXISTS (SELECT 1 FROM roles WHERE rol_id = OLD.rol_id AND codigo = 'superadmin')) THEN RAISE EXCEPTION 'Los permisos del rol superadmin no se pueden modificar'; END IF; RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END; END $function$
;

CREATE OR REPLACE FUNCTION public.fn_set_junta_desde_conexion()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.junta_id IS NULL AND NEW.conexion_id IS NOT NULL THEN
    SELECT junta_id INTO NEW.junta_id FROM conexiones WHERE conexion_id = NEW.conexion_id;
  END IF;
  RETURN NEW;
END
$function$
;

CREATE OR REPLACE FUNCTION public.fn_siguiente_recibo(p_junta integer, p_serie character varying)
 RETURNS character varying
 LANGUAGE plpgsql
AS $function$
DECLARE v_n integer;
BEGIN
  INSERT INTO contadores_recibo (junta_id, serie, ultimo) VALUES (p_junta, p_serie, 1)
  ON CONFLICT (junta_id, serie) DO UPDATE SET ultimo = contadores_recibo.ultimo + 1
  RETURNING ultimo INTO v_n;
  RETURN p_serie || '-' || lpad(v_n::text, 6, '0');
END
$function$
;

CREATE OR REPLACE FUNCTION public.fn_tarifa_conexion(p_conexion integer)
 RETURNS integer
 LANGUAGE sql
 STABLE
AS $function$
  SELECT COALESCE(co.tipo_tarifa_id,
                  fn_tipo_tarifa_para(co.junta_id, COALESCE(fn_abonado_es_tercera_edad(co.abonado_id), false), co.tiene_cisterna))
  FROM conexiones co
  WHERE co.conexion_id = p_conexion
$function$
;

CREATE OR REPLACE FUNCTION public.fn_tarifas_cancelacion_guarda()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF OLD.estado = 'cancelada' AND NEW.estado = 'activa' THEN
    RAISE EXCEPTION 'Una tarifa cancelada no se puede reactivar; cree una nueva.' USING ERRCODE = 'TF001';
  END IF;
  IF OLD.estado = 'activa' AND NEW.estado = 'cancelada' THEN
    IF EXISTS (SELECT 1 FROM cargos WHERE tarifa_id = OLD.tarifa_id AND estado <> 'anulado') THEN
      RAISE EXCEPTION 'La tarifa ya tiene cargos emitidos; anule esos cargos antes de cancelarla.' USING ERRCODE = 'TF002';
    END IF;
  END IF;
  RETURN NEW;
END
$function$
;

CREATE OR REPLACE FUNCTION public.fn_tipo_tarifa_para(p_junta integer, p_tercera_edad boolean, p_cisterna boolean)
 RETURNS integer
 LANGUAGE sql
 STABLE
AS $function$
  SELECT tipo_tarifa_id FROM tipos_tarifa
  WHERE junta_id = p_junta AND estado = 'activo'
    AND requiere_cisterna = p_cisterna
    AND (requiere_tercera_edad = p_tercera_edad OR (p_cisterna AND p_tercera_edad AND NOT requiere_tercera_edad))
  ORDER BY requiere_tercera_edad DESC
  LIMIT 1
$function$
;

CREATE OR REPLACE FUNCTION public.fn_usuarios_auth_version()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF NEW.contrasena_hash       IS DISTINCT FROM OLD.contrasena_hash
    OR NEW.estado                IS DISTINCT FROM OLD.estado
    OR NEW.debe_cambiar_password IS DISTINCT FROM OLD.debe_cambiar_password
    OR NEW.dni                   IS DISTINCT FROM OLD.dni
    OR lower(btrim(NEW.correo))  IS DISTINCT FROM lower(btrim(OLD.correo)) THEN
        NEW.auth_version := OLD.auth_version + 1;
    END IF;
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.fn_usuarios_roles_auth_version()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE')
       AND EXISTS (SELECT 1 FROM roles WHERE rol_id = NEW.rol_id AND codigo = 'superadmin') THEN
        UPDATE usuarios SET auth_version = auth_version + 1 WHERE usuario_id = NEW.usuario_id;
    END IF;
    IF TG_OP IN ('DELETE', 'UPDATE')
       AND EXISTS (SELECT 1 FROM roles WHERE rol_id = OLD.rol_id AND codigo = 'superadmin') THEN
        UPDATE usuarios SET auth_version = auth_version + 1 WHERE usuario_id = OLD.usuario_id;
    END IF;
    RETURN NULL;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.fn_usuarios_roles_set_junta()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    IF NEW.junta_id IS NULL THEN
        SELECT junta_id INTO NEW.junta_id FROM usuarios WHERE usuario_id = NEW.usuario_id;
    END IF;
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.sp_actualizar_tercera_edad(p_junta integer, p_usuario integer DEFAULT NULL::integer)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE v_n integer;
BEGIN
  UPDATE abonados a SET tipo_tarifa_id = x.deseada
  FROM (SELECT a2.abonado_id,
               CASE WHEN fn_edad(a2.fecha_nacimiento) >= j.edad_tercera_edad AND ter.tipo_tarifa_id IS NOT NULL THEN ter.tipo_tarifa_id
                    ELSE COALESCE(gen.tipo_tarifa_id, a2.tipo_tarifa_id) END AS deseada
        FROM abonados a2
        JOIN juntas j ON j.junta_id = a2.junta_id
        LEFT JOIN tipos_tarifa ter ON ter.junta_id = a2.junta_id AND ter.estado = 'activo' AND ter.requiere_tercera_edad AND NOT ter.requiere_cisterna
        LEFT JOIN tipos_tarifa gen ON gen.junta_id = a2.junta_id AND gen.estado = 'activo' AND NOT gen.requiere_tercera_edad AND NOT gen.requiere_cisterna
        WHERE a2.junta_id = p_junta AND a2.fecha_nacimiento IS NOT NULL) x
  WHERE a.abonado_id = x.abonado_id AND a.tipo_tarifa_id <> x.deseada;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n > 0 THEN
    PERFORM fn_bitacora(p_junta, p_usuario, 'TARIFA_TERCERA_EDAD_ACTUALIZADA', 'abonados', NULL, jsonb_build_object('abonados', v_n));
  END IF;
  RETURN v_n;
END
$function$
;

CREATE OR REPLACE PROCEDURE public.sp_admin_restaurar_password(IN p_usuario_id integer, IN p_hash_temporal character varying)
 LANGUAGE plpgsql
AS $procedure$
BEGIN
    UPDATE usuarios
    SET contrasena_hash       = p_hash_temporal,
        debe_cambiar_password = true
    WHERE usuario_id = p_usuario_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No existe el usuario indicado.'
            USING ERRCODE = 'P0001';
    END IF;
END;
$procedure$
;

CREATE OR REPLACE FUNCTION public.sp_anular_pago(p_pago bigint, p_motivo character varying, p_usuario integer)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_estado  varchar(10);
  v_junta   int;
  v_recibo  text;
  v_total   numeric;
BEGIN
  IF COALESCE(btrim(p_motivo), '') = '' THEN RAISE EXCEPTION 'Anular un pago exige un motivo'; END IF;
  SELECT estado, junta_id, numero_recibo, total
    INTO v_estado, v_junta, v_recibo, v_total
    FROM pagos WHERE pago_id = p_pago FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'El pago % no existe', p_pago; END IF;
  IF v_estado = 'anulado' THEN RAISE EXCEPTION 'El pago % ya esta anulado', p_pago; END IF;

  UPDATE pagos SET estado = 'anulado', anulado_por = p_usuario, anulado_en = now(), motivo_anulacion = left(p_motivo, 200)
  WHERE pago_id = p_pago;
  UPDATE movimientos SET estado = 'anulado', anulado_por = p_usuario, anulado_en = now(), motivo_anulacion = left(p_motivo, 200)
  WHERE pago_id = p_pago AND estado = 'registrado';

  PERFORM fn_bitacora(v_junta, p_usuario, 'PAGO_ANULADO', 'pagos', p_pago,
    jsonb_build_object(
      'motivo', p_motivo,
      'recibo', v_recibo,
      'total',  to_char(round(v_total, 2), 'FM999999999990.00'),
      'cambios', jsonb_build_array(
        jsonb_build_object('campo', 'estado', 'antes', v_estado, 'despues', 'anulado'))));
END
$function$
;

CREATE OR REPLACE FUNCTION public.sp_crear_roles_junta(p_junta_id integer)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$ DECLARE v_n integer; BEGIN IF NOT EXISTS (SELECT 1 FROM juntas WHERE junta_id = p_junta_id) THEN RAISE EXCEPTION 'La junta % no existe', p_junta_id; END IF; INSERT INTO roles (junta_id, codigo, nombre, descripcion, estado) SELECT p_junta_id, v.prefijo || '_j' || p_junta_id, v.nombre, v.descripcion, 'activo' FROM (VALUES ('admin', 'Administrador', 'Presidente o administrador de la junta'), ('tesorero', 'Tesorero', 'Cobros, pagos, cargos y finanzas de la junta'), ('secretario', 'Secretario', 'Reclamos y gestion administrativa de la junta'), ('fontanero', 'Fontanero', 'Mantenimientos e interrupciones del servicio'), ('cobrador', 'Cobrador', 'Registro de pagos de abonados')) AS v(prefijo, nombre, descripcion) ON CONFLICT (junta_id, codigo) DO NOTHING; GET DIAGNOSTICS v_n = ROW_COUNT; INSERT INTO roles_permisos (rol_id, permiso_id) SELECT r.rol_id, p.permiso_id FROM roles r CROSS JOIN permisos p WHERE r.junta_id = p_junta_id AND r.codigo = 'admin_j' || p_junta_id ON CONFLICT DO NOTHING; RETURN v_n; END $function$
;

CREATE OR REPLACE FUNCTION public.sp_distribucion_finalizar(p_id integer, p_usuario integer)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE v_estado varchar(12); v_junta int;
BEGIN
  SELECT estado, junta_id INTO v_estado, v_junta FROM distribucion_programada WHERE distribucion_id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'El turno % no existe', p_id; END IF;
  IF v_estado <> 'en_curso' THEN RAISE EXCEPTION 'El turno % no esta en curso (estado: %)', p_id, v_estado; END IF;
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE usuario_id = p_usuario AND junta_id = v_junta AND estado = 'activo') THEN
    RAISE EXCEPTION 'El usuario % no pertenece a esta junta o esta inactivo', p_usuario;
  END IF;
  UPDATE distribucion_programada SET estado = 'completada', fin_real = now(), fin_marcado_por = p_usuario WHERE distribucion_id = p_id;
END
$function$
;

CREATE OR REPLACE FUNCTION public.sp_distribucion_generar(p_junta integer, p_desde date, p_hasta date)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_j juntas%ROWTYPE; v_n int; v_max_pos int; v_fin_horas numeric; v_ins int;
BEGIN
  SELECT * INTO v_j FROM juntas WHERE junta_id = p_junta;
  IF NOT FOUND THEN RAISE EXCEPTION 'La junta % no existe', p_junta; END IF;
  IF v_j.distribucion_ciclo_dias IS NULL OR v_j.distribucion_horas_turno IS NULL OR v_j.distribucion_fecha_base IS NULL THEN
    RAISE EXCEPTION 'Configura primero la junta: distribucion_ciclo_dias, distribucion_horas_turno y distribucion_fecha_base';
  END IF;
  IF p_hasta < p_desde OR p_hasta - p_desde > 366 THEN RAISE EXCEPTION 'Rango de fechas invalido (maximo 366 dias)'; END IF;

  SELECT count(*) INTO v_n FROM sectores WHERE junta_id = p_junta AND estado = 'activo';
  IF v_n = 0 THEN RAISE EXCEPTION 'La junta no tiene sectores activos'; END IF;
  v_max_pos := (v_n - 1) / v_j.distribucion_ciclo_dias;
  v_fin_horas := EXTRACT(EPOCH FROM v_j.distribucion_hora_inicio) / 3600 + (v_max_pos + 1) * v_j.distribucion_horas_turno;
  IF v_fin_horas > 24 THEN
    RAISE EXCEPTION 'Los turnos no caben en un dia (terminarian a las % horas). Alarga el ciclo o reduce las horas por turno', round(v_fin_horas, 1);
  END IF;

  WITH s AS (
    SELECT sector_id, (row_number() OVER (ORDER BY sector_id) - 1)::int AS i
    FROM sectores WHERE junta_id = p_junta AND estado = 'activo'
  ), d AS (
    SELECT g::date AS f FROM generate_series(p_desde, p_hasta, interval '1 day') g
  )
  INSERT INTO distribucion_programada (junta_id, sector_id, fecha, hora_inicio, hora_fin)
  SELECT p_junta, s.sector_id, d.f,
         (v_j.distribucion_hora_inicio + ((s.i / v_j.distribucion_ciclo_dias) * v_j.distribucion_horas_turno) * interval '1 hour')::time,
         (v_j.distribucion_hora_inicio + (((s.i / v_j.distribucion_ciclo_dias) + 1) * v_j.distribucion_horas_turno) * interval '1 hour')::time
  FROM s JOIN d ON d.f >= v_j.distribucion_fecha_base
               AND ((d.f - v_j.distribucion_fecha_base) % v_j.distribucion_ciclo_dias) = (s.i % v_j.distribucion_ciclo_dias)
  ON CONFLICT (sector_id, fecha, hora_inicio) DO NOTHING;
  GET DIAGNOSTICS v_ins = ROW_COUNT;
  RETURN v_ins;
END
$function$
;

CREATE OR REPLACE FUNCTION public.sp_distribucion_iniciar(p_id integer, p_usuario integer)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE v_estado varchar(12); v_junta int;
BEGIN
  SELECT estado, junta_id INTO v_estado, v_junta FROM distribucion_programada WHERE distribucion_id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'El turno % no existe', p_id; END IF;
  IF v_estado <> 'programada' THEN RAISE EXCEPTION 'El turno % no se puede iniciar (estado: %)', p_id, v_estado; END IF;
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE usuario_id = p_usuario AND junta_id = v_junta AND estado = 'activo') THEN
    RAISE EXCEPTION 'El usuario % no pertenece a esta junta o esta inactivo', p_usuario;
  END IF;
  UPDATE distribucion_programada SET estado = 'en_curso', inicio_real = now(), inicio_marcado_por = p_usuario WHERE distribucion_id = p_id;
END
$function$
;

CREATE OR REPLACE FUNCTION public.sp_generar_cargos_anticipados(p_conexion integer, p_meses integer, p_usuario integer)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE v_per date; v_n int := 0; v_guard int := 0;
BEGIN
  IF p_meses IS NULL OR p_meses < 1 OR p_meses > 24 THEN RAISE EXCEPTION 'p_meses debe estar entre 1 y 24'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('pago_conexion'), p_conexion);
  v_per := fn_primer_dia_mes(fn_hoy());
  WHILE v_n < p_meses AND v_guard < 60 LOOP
    IF NOT EXISTS (SELECT 1 FROM cargos WHERE conexion_id = p_conexion AND tipo = 'mensualidad' AND periodo = v_per AND estado <> 'anulado') THEN
      IF fn_crear_mensualidad(p_conexion, v_per, p_usuario) IS NULL THEN
        RAISE EXCEPTION 'No se pudo crear la mensualidad de % (conexion no activa o sin tarifa vigente)', to_char(v_per, 'YYYY-MM');
      END IF;
      v_n := v_n + 1;
    END IF;
    v_per := (v_per + interval '1 month')::date; v_guard := v_guard + 1;
  END LOOP;
  RETURN v_n;
END
$function$
;

CREATE OR REPLACE FUNCTION public.sp_generar_mensualidades(p_junta integer, p_periodo date, p_usuario integer)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE r record; v_n integer := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('mensualidades'), p_junta);
  PERFORM sp_actualizar_tercera_edad(p_junta, p_usuario);
  FOR r IN SELECT conexion_id FROM conexiones WHERE junta_id = p_junta AND estado = 'activa' ORDER BY conexion_id LOOP
    IF fn_crear_mensualidad(r.conexion_id, p_periodo, p_usuario) IS NOT NULL THEN v_n := v_n + 1; END IF;
  END LOOP;
  PERFORM fn_bitacora(p_junta, p_usuario, 'GENERAR_MENSUALIDADES', 'cargos', NULL,
                      jsonb_build_object('periodo', fn_primer_dia_mes(p_periodo), 'creadas', v_n));
  RETURN v_n;
END
$function$
;

CREATE OR REPLACE FUNCTION public.sp_importacion_aplicar(p_lote character varying, p_junta integer, p_usuario integer)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
  r        record;
  v_t      text[];
  v_n      int;
  v_pn text; v_sn text; v_pa text; v_sa text;
  v_id     int;
  v_tarifa int;
  v_dia    smallint;
  v_hoy    date := fn_hoy();
  v_ult    date;      -- ultimo periodo ya vencido
  v_ini    date;      -- primer periodo adeudado
  v_per    date;
  v_conex  int;
  v_total  int := 0;
  k        int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM usuarios WHERE usuario_id = p_usuario AND junta_id = p_junta AND estado = 'activo') THEN
    RAISE EXCEPTION 'El usuario % no pertenece a la junta % o esta inactivo', p_usuario, p_junta;
  END IF;
  IF EXISTS (SELECT 1 FROM importacion_abonados WHERE lote = p_lote AND junta_id = p_junta AND estado = 'pendiente') THEN
    RAISE EXCEPTION 'El lote tiene filas sin validar; corre sp_importacion_validar primero';
  END IF;

  SELECT tipo_tarifa_id INTO v_tarifa FROM tipos_tarifa WHERE junta_id = p_junta AND codigo = 'GENERAL' AND estado = 'activo';
  SELECT dia_vencimiento_mes INTO v_dia FROM juntas WHERE junta_id = p_junta;
  -- Ultimo mes cuya mensualidad ya vencio
  v_ult := fn_primer_dia_mes(v_hoy);
  IF v_ult + (v_dia - 1) >= v_hoy THEN v_ult := (v_ult - interval '1 month')::date; END IF;

  FOR r IN SELECT * FROM importacion_abonados
           WHERE lote = p_lote AND junta_id = p_junta AND estado = 'validada' ORDER BY fila
  LOOP
    -- Partir el nombre
    v_t := regexp_split_to_array(r.nombre_completo, ' ');
    v_n := array_length(v_t, 1);
    v_pn := initcap(v_t[1]); v_sn := NULL;
    IF v_n = 2 THEN v_pa := initcap(v_t[2]); v_sa := NULL;
    ELSIF v_n = 3 THEN v_pa := initcap(v_t[2]); v_sa := initcap(v_t[3]);
    ELSIF v_n = 4 THEN v_sn := initcap(v_t[2]); v_pa := initcap(v_t[3]); v_sa := initcap(v_t[4]);
    ELSE v_sn := initcap(v_t[2]); v_pa := initcap(v_t[3]); v_sa := initcap(array_to_string(v_t[4:v_n], ' '));
    END IF;

    v_id := nextval(pg_get_serial_sequence('abonados', 'abonado_id'));
    INSERT INTO abonados (abonado_id, junta_id, tipo_tarifa_id, primer_nombre, segundo_nombre, primer_apellido, segundo_apellido,
                          dni, telefono, correo)
    OVERRIDING SYSTEM VALUE
    VALUES (v_id, p_junta, v_tarifa, v_pn, v_sn, v_pa, v_sa, r.dni, r.telefono, NULLIF(btrim(r.correo), ''));

    v_ini := CASE WHEN r.meses_adeudados > 0 THEN (v_ult - ((r.meses_adeudados - 1) * interval '1 month'))::date
                  ELSE fn_primer_dia_mes(v_hoy) END;

    INSERT INTO conexiones (junta_id, sector_id, calle_id, abonado_id, codigo, direccion, estado,
                            fecha_solicitud, fecha_alta, requisitos_completos, observaciones)
    SELECT p_junta, ca.sector_id, ca.calle_id, v_id, r.codigo, ca.nombre, 'activa',
           v_ini, v_ini, true, 'Importada del lote ' || p_lote
    FROM calles ca JOIN sectores se ON se.sector_id = ca.sector_id
    WHERE se.junta_id = p_junta AND lower(ca.nombre) IN (lower(r.calle), lower('Calle ' || r.calle))
    RETURNING conexion_id INTO v_conex;

    -- Una mensualidad vencida por cada mes adeudado
    FOR k IN 0 .. r.meses_adeudados - 1 LOOP
      v_per := (v_ini + (k * interval '1 month'))::date;
      IF fn_crear_mensualidad(v_conex, v_per, p_usuario) IS NULL THEN
        RAISE EXCEPTION 'Fila %: no hay tarifa vigente para el periodo % (codigo %)', r.fila, to_char(v_per, 'YYYY-MM'), r.codigo;
      END IF;
    END LOOP;

    UPDATE importacion_abonados SET estado = 'importada', abonado_id = v_id, conexion_id = v_conex WHERE importacion_id = r.importacion_id;
    v_total := v_total + 1;
  END LOOP;

  PERFORM fn_bitacora(p_junta, p_usuario, 'IMPORTACION_ABONADOS', 'importacion_abonados', NULL,
                      jsonb_build_object('lote', p_lote, 'importadas', v_total));
  RETURN v_total;
END
$function$
;

CREATE OR REPLACE FUNCTION public.sp_importacion_validar(p_lote character varying, p_junta integer)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE v_ok int; v_mal int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM tipos_tarifa WHERE junta_id = p_junta AND codigo = 'GENERAL' AND estado = 'activo') THEN
    RAISE EXCEPTION 'La junta % no tiene una tarifa GENERAL activa; es la que se asigna a las conexiones importadas', p_junta;
  END IF;

  -- Limpieza basica
  UPDATE importacion_abonados
  SET codigo = upper(btrim(codigo)),
      nombre_completo = regexp_replace(btrim(nombre_completo), '\s+', ' ', 'g'),
      dni = NULLIF(regexp_replace(COALESCE(dni, ''), '[^0-9]', '', 'g'), ''),
      calle = btrim(calle)
  WHERE lote = p_lote AND junta_id = p_junta AND estado <> 'importada';

  WITH base AS (
    SELECT i.importacion_id,
           array_length(regexp_split_to_array(COALESCE(i.nombre_completo, ''), '\s+'), 1) AS palabras,
           (SELECT count(*) FROM calles ca JOIN sectores se ON se.sector_id = ca.sector_id
             WHERE se.junta_id = p_junta
               AND lower(ca.nombre) IN (lower(COALESCE(i.calle, '')), lower('Calle ' || COALESCE(i.calle, '')))) AS calles_coinciden,
           (SELECT count(*) FROM importacion_abonados x
             WHERE x.lote = i.lote AND x.junta_id = i.junta_id AND x.codigo = i.codigo) AS codigo_en_lote,
           (SELECT count(*) FROM importacion_abonados x
             WHERE x.lote = i.lote AND x.junta_id = i.junta_id AND x.dni = i.dni AND i.dni IS NOT NULL) AS dni_en_lote
    FROM importacion_abonados i
    WHERE i.lote = p_lote AND i.junta_id = p_junta AND i.estado <> 'importada'
  ), eval AS (
    SELECT i.importacion_id, b.palabras,
      array_remove(ARRAY[
        CASE WHEN COALESCE(i.codigo, '') = '' THEN 'Falta el codigo' END,
        CASE WHEN i.codigo IS NOT NULL AND EXISTS (SELECT 1 FROM conexiones c WHERE c.junta_id = p_junta AND c.codigo = i.codigo)
             THEN 'El codigo ya existe en la junta' END,
        CASE WHEN i.codigo IS NOT NULL AND b.codigo_en_lote > 1 THEN 'Codigo repetido en el lote' END,
        CASE WHEN COALESCE(b.palabras, 0) < 2 THEN 'Nombre incompleto: se necesita al menos nombre y apellido' END,
        CASE WHEN i.dni IS NOT NULL AND i.dni !~ '^[0-9]{13}$' THEN 'DNI invalido: deben ser 13 digitos' END,
        CASE WHEN i.dni IS NOT NULL AND EXISTS (SELECT 1 FROM abonados a WHERE a.junta_id = p_junta AND a.dni = i.dni)
             THEN 'El DNI ya esta registrado en la junta' END,
        CASE WHEN i.dni IS NOT NULL AND b.dni_en_lote > 1 THEN 'DNI repetido en el lote' END,
        CASE WHEN b.calles_coinciden = 0 THEN 'Calle no encontrada: ' || COALESCE(i.calle, '(vacia)') END,
        CASE WHEN b.calles_coinciden > 1 THEN 'Calle ambigua (existe en varios sectores): ' || i.calle END,
        CASE WHEN i.meses_adeudados < 0 OR i.meses_adeudados > 60 THEN 'Meses adeudados fuera de rango (0 a 60)' END
      ], NULL) AS errs
    FROM importacion_abonados i JOIN base b USING (importacion_id)
  )
  UPDATE importacion_abonados t
  SET errores = NULLIF(array_to_string(e.errs, '; '), ''),
      estado = CASE WHEN cardinality(e.errs) = 0 THEN 'validada' ELSE 'rechazada' END,
      revisar_nombre = COALESCE(e.palabras, 0) <> 4
  FROM eval e
  WHERE t.importacion_id = e.importacion_id;

  SELECT count(*) FILTER (WHERE estado = 'validada'), count(*) FILTER (WHERE estado = 'rechazada')
  INTO v_ok, v_mal
  FROM importacion_abonados WHERE lote = p_lote AND junta_id = p_junta AND estado <> 'importada';

  RETURN jsonb_build_object('validadas', v_ok, 'rechazadas', v_mal,
                            'revisar_nombre', (SELECT count(*) FROM importacion_abonados
                                               WHERE lote = p_lote AND junta_id = p_junta AND estado = 'validada' AND revisar_nombre));
END
$function$
;

CREATE OR REPLACE FUNCTION public.sp_infraccion_registrar(p_conexion integer, p_tipo integer, p_monto numeric, p_usuario integer, p_descripcion character varying DEFAULT NULL::character varying, p_evidencia character varying DEFAULT NULL::character varying, p_fecha date DEFAULT NULL::date)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_co conexiones%ROWTYPE; v_t tipos_infraccion%ROWTYPE; v_monto numeric(12,2); v_fecha date := COALESCE(p_fecha, fn_hoy());
  v_cargo bigint; v_id int;
BEGIN
  SELECT * INTO v_co FROM conexiones WHERE conexion_id = p_conexion;
  IF NOT FOUND THEN RAISE EXCEPTION 'La conexion % no existe', p_conexion; END IF;
  SELECT * INTO v_t FROM tipos_infraccion WHERE tipo_infraccion_id = p_tipo AND junta_id = v_co.junta_id AND estado = 'activo';
  IF NOT FOUND THEN RAISE EXCEPTION 'El tipo de infraccion % no existe o no es de esta junta', p_tipo; END IF;
  v_monto := COALESCE(p_monto, v_t.monto_sugerido);
  IF v_monto IS NULL OR v_monto <= 0 THEN RAISE EXCEPTION 'Indica el monto de la multa (el tipo % no tiene monto sugerido)', v_t.nombre; END IF;

  INSERT INTO cargos (junta_id, conexion_id, tipo, descripcion, monto, fecha_emision, fecha_vencimiento, estado, usuario_id)
  VALUES (v_co.junta_id, p_conexion, 'multa', left('Multa: ' || v_t.nombre, 200), v_monto, v_fecha, v_fecha + 15, 'pendiente', p_usuario)
  RETURNING cargo_id INTO v_cargo;

  INSERT INTO infracciones (junta_id, conexion_id, tipo_infraccion_id, fecha, descripcion, evidencia_url, monto, cargo_id, estado, usuario_id)
  VALUES (v_co.junta_id, p_conexion, p_tipo, v_fecha, p_descripcion, p_evidencia, v_monto, v_cargo, 'cobrada', p_usuario)
  RETURNING infraccion_id INTO v_id;

  PERFORM fn_bitacora(v_co.junta_id, p_usuario, 'INFRACCION_REGISTRADA', 'infracciones', v_id,
                      jsonb_build_object('tipo', v_t.codigo, 'monto', v_monto, 'cargo_id', v_cargo));
  RETURN v_id;
END
$function$
;

CREATE OR REPLACE FUNCTION public.sp_invitacion_aceptar(p_token_hash character varying, p_usuario character varying, p_dni character varying, p_primer_nombre character varying, p_primer_apellido character varying, p_contrasena_hash character varying, p_segundo_nombre character varying DEFAULT NULL::character varying, p_segundo_apellido character varying DEFAULT NULL::character varying)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_inv         invitaciones%ROWTYPE;
    v_usuario     integer;
    v_constraint  text;
    v_roles       integer;
    v_asignados   integer;
BEGIN
    IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'Enlace de invitación inválido o vencido' USING ERRCODE = 'IV001';
    END IF;

    IF btrim(coalesce(p_usuario, '')) = '' OR char_length(btrim(p_usuario)) > 50
       OR p_dni IS NULL OR p_dni !~ '^[0-9]{13}$'
       OR btrim(coalesce(p_primer_nombre, '')) = '' OR char_length(btrim(p_primer_nombre)) > 150
       OR btrim(coalesce(p_primer_apellido, '')) = '' OR char_length(btrim(p_primer_apellido)) > 150
       OR char_length(btrim(coalesce(p_segundo_nombre, ''))) > 150
       OR char_length(btrim(coalesce(p_segundo_apellido, ''))) > 150
       OR btrim(coalesce(p_contrasena_hash, '')) = '' OR char_length(p_contrasena_hash) > 255 THEN
        RAISE EXCEPTION 'Datos de la cuenta incompletos o con formato inválido' USING ERRCODE = 'IV003';
    END IF;

    -- El bloqueo evita que dos aceptaciones simultáneas con el mismo enlace creen dos cuentas
    SELECT * INTO v_inv
      FROM invitaciones
     WHERE token_hash = p_token_hash
       FOR UPDATE;

    IF NOT FOUND OR v_inv.estado <> 'pendiente' OR v_inv.expira_en <= now()
       OR NOT EXISTS (SELECT 1 FROM juntas WHERE junta_id = v_inv.junta_id AND estado = 'activo') THEN
        RAISE EXCEPTION 'Enlace de invitación inválido o vencido' USING ERRCODE = 'IV001';
    END IF;

    IF EXISTS (SELECT 1 FROM usuarios WHERE lower(btrim(correo)) = v_inv.correo) THEN
        RAISE EXCEPTION 'Ya existe una cuenta con el correo de esta invitación' USING ERRCODE = 'IV002';
    END IF;

    BEGIN
        INSERT INTO usuarios (usuario, junta_id, correo, contrasena_hash,
                              primer_nombre, segundo_nombre, primer_apellido, segundo_apellido,
                              dni, debe_cambiar_password)
        VALUES (btrim(p_usuario), v_inv.junta_id, v_inv.correo, p_contrasena_hash,
                btrim(p_primer_nombre), nullif(btrim(coalesce(p_segundo_nombre, '')), ''),
                btrim(p_primer_apellido), nullif(btrim(coalesce(p_segundo_apellido, '')), ''),
                p_dni, false)
        RETURNING usuario_id INTO v_usuario;
    EXCEPTION WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
        IF v_constraint = 'usuarios_usuario_key' THEN
            RAISE EXCEPTION 'El nombre de usuario ya está en uso' USING ERRCODE = 'IV004';
        END IF;
        RAISE EXCEPTION 'Ya existe una cuenta con el correo de esta invitación' USING ERRCODE = 'IV002';
    END;

    SELECT count(*) INTO v_roles
      FROM invitaciones_roles
     WHERE invitacion_id = v_inv.invitacion_id;

    INSERT INTO usuarios_roles (usuario_id, rol_id, junta_id)
    SELECT v_usuario, ir.rol_id, ir.junta_id
      FROM invitaciones_roles ir
      JOIN roles r ON r.rol_id = ir.rol_id AND r.junta_id = ir.junta_id
     WHERE ir.invitacion_id = v_inv.invitacion_id
       AND r.estado = 'activo';
    GET DIAGNOSTICS v_asignados = ROW_COUNT;

    IF v_roles = 0 OR v_asignados <> v_roles THEN
        RAISE EXCEPTION 'Alguno de los roles de la invitación ya no está activo' USING ERRCODE = 'IV005';
    END IF;

    UPDATE invitaciones
       SET estado      = 'aceptada',
           aceptada_en = now(),
           usuario_id  = v_usuario
     WHERE invitacion_id = v_inv.invitacion_id;

    RETURN v_usuario;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.sp_pago_verificar(p_pago bigint, p_usuario integer, p_aprobado boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_ev      varchar(12);
  v_junta   int;
  v_recibo  text;
  v_total   numeric;
  v_nuevo   varchar(12);
  v_movs    int := 0;
BEGIN
  SELECT estado_verificacion, junta_id, numero_recibo, total
    INTO v_ev, v_junta, v_recibo, v_total
    FROM pagos WHERE pago_id = p_pago AND estado = 'registrado' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'El pago % no existe o esta anulado', p_pago; END IF;
  IF v_ev <> 'pendiente' THEN RAISE EXCEPTION 'El pago % no esta pendiente de verificacion (estado: %)', p_pago, v_ev; END IF;

  v_nuevo := CASE WHEN p_aprobado THEN 'verificado' ELSE 'rechazado' END;

  UPDATE pagos SET estado_verificacion = v_nuevo,
                   verificado_por = p_usuario, verificado_en = now()
  WHERE pago_id = p_pago;

  -- NUEVO: el dinero no llegó → sus movimientos dejan de sumar
  IF NOT p_aprobado THEN
    UPDATE movimientos
       SET estado = 'anulado', anulado_por = p_usuario, anulado_en = now(),
           motivo_anulacion = 'Pago rechazado en la verificación bancaria'
     WHERE pago_id = p_pago AND estado = 'registrado';
    GET DIAGNOSTICS v_movs = ROW_COUNT;
  END IF;

  PERFORM fn_bitacora(v_junta, p_usuario,
    CASE WHEN p_aprobado THEN 'PAGO_VERIFICADO' ELSE 'PAGO_RECHAZADO' END,
    'pagos', p_pago,
    jsonb_build_object(
      'recibo', v_recibo,
      'total',  to_char(round(v_total, 2), 'FM999999999990.00'),
      'movimientos_anulados', v_movs,
      'cambios', jsonb_build_array(
        jsonb_build_object('campo', 'estado_verificacion', 'antes', v_ev, 'despues', v_nuevo))));
END
$function$
;

CREATE OR REPLACE FUNCTION public.sp_purgar_conversaciones_ia(p_dias integer DEFAULT 90)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_borradas integer;
BEGIN
    IF p_dias IS NULL OR p_dias < 30 THEN
        RAISE EXCEPTION 'p_dias debe ser 30 o mayor';
    END IF;

    DELETE FROM public.ia_conversaciones
     WHERE actualizada_en < now() - make_interval(days => p_dias);
    GET DIAGNOSTICS v_borradas = ROW_COUNT;
    RETURN v_borradas;
END
$function$
;

CREATE OR REPLACE FUNCTION public.sp_purgar_invitaciones(p_dias integer DEFAULT 90)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_borradas integer;
BEGIN
    IF p_dias IS NULL OR p_dias < 30 THEN
        RAISE EXCEPTION 'p_dias debe ser 30 o mayor';
    END IF;

    DELETE FROM invitaciones
     WHERE estado = 'pendiente'
       AND expira_en < now() - make_interval(days => p_dias);
    GET DIAGNOSTICS v_borradas = ROW_COUNT;
    RETURN v_borradas;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.sp_purgar_ip_solicitudes(p_dias integer DEFAULT 30)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$ DECLARE v_n integer; BEGIN IF p_dias IS NULL OR p_dias < 0 THEN RAISE EXCEPTION 'p_dias debe ser 0 o mayor'; END IF; UPDATE public.solicitudes_registro_junta SET ip_solicitud = NULL WHERE ip_solicitud IS NOT NULL AND estado <> 'pendiente' AND resuelto_en < now() - make_interval(days => p_dias); GET DIAGNOSTICS v_n = ROW_COUNT; RETURN v_n; END $function$
;

CREATE OR REPLACE FUNCTION public.sp_reconectar_conexion(p_conexion integer, p_usuario integer)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_co conexiones%ROWTYPE; v_s suspensiones%ROWTYPE; v_costo numeric(12,2); v_meses int;
  v_deuda numeric(12,2); v_saldo_r numeric(12,2) := 0; v_ok boolean;
BEGIN
  SELECT * INTO v_co FROM conexiones WHERE conexion_id = p_conexion FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'La conexion % no existe', p_conexion; END IF;
  IF v_co.estado <> 'suspendida' THEN RAISE EXCEPTION 'La conexion % no esta suspendida (estado: %)', v_co.codigo, v_co.estado; END IF;

  SELECT * INTO v_s FROM suspensiones WHERE conexion_id = p_conexion AND fecha_reconexion IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'La conexion % no tiene una suspension abierta', v_co.codigo; END IF;

  IF v_s.cargo_reconexion_id IS NULL THEN
    SELECT costo_reconexion INTO v_costo FROM juntas WHERE junta_id = v_co.junta_id;
    IF v_costo > 0 THEN
      INSERT INTO cargos (junta_id, conexion_id, tipo, descripcion, monto, fecha_emision, fecha_vencimiento, estado, usuario_id)
      VALUES (v_co.junta_id, p_conexion, 'reconexion', 'Reconexion del servicio', v_costo, fn_hoy(), fn_hoy(), 'pendiente', p_usuario)
      RETURNING cargo_id INTO v_s.cargo_reconexion_id;
      UPDATE suspensiones SET cargo_reconexion_id = v_s.cargo_reconexion_id WHERE suspension_id = v_s.suspension_id;
    END IF;
  END IF;

  v_meses := fn_meses_adeudados(p_conexion);

  SELECT COALESCE(sum(c.monto - COALESCE(a.pagado, 0)), 0) INTO v_deuda
  FROM cargos c
  LEFT JOIN LATERAL (
    SELECT sum(pd.monto_aplicado) AS pagado
    FROM pago_detalle pd
    JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado = 'registrado' AND p.estado_verificacion <> 'rechazado'
    WHERE pd.cargo_id = c.cargo_id
  ) a ON true
  WHERE c.conexion_id = p_conexion AND c.tipo = 'mensualidad' AND c.estado <> 'anulado'
    AND c.fecha_vencimiento < fn_hoy() AND c.monto - COALESCE(a.pagado, 0) > 0;

  IF v_s.cargo_reconexion_id IS NOT NULL THEN
    SELECT c.monto - COALESCE((
             SELECT sum(pd.monto_aplicado)
             FROM pago_detalle pd
             JOIN pagos p ON p.pago_id = pd.pago_id AND p.estado = 'registrado' AND p.estado_verificacion <> 'rechazado'
             WHERE pd.cargo_id = c.cargo_id), 0)
      INTO v_saldo_r
      FROM cargos c WHERE c.cargo_id = v_s.cargo_reconexion_id;
  END IF;

  v_ok := (v_meses = 0 AND v_saldo_r <= 0);
  IF v_ok THEN
    UPDATE suspensiones SET fecha_reconexion = fn_hoy(), usuario_reconexion_id = p_usuario WHERE suspension_id = v_s.suspension_id;
    UPDATE conexiones SET estado = 'activa' WHERE conexion_id = p_conexion;
    PERFORM fn_bitacora(v_co.junta_id, p_usuario, 'CONEXION_RECONECTADA', 'conexiones', p_conexion,
      jsonb_build_object(
        'cambios', jsonb_build_array(
          jsonb_build_object('campo', 'estado', 'antes', 'suspendida', 'despues', 'activa'),
          jsonb_build_object('campo', 'meses_adeudados', 'antes', v_s.meses_adeudados, 'despues', v_meses))));
  END IF;

  RETURN jsonb_build_object('reconectada', v_ok, 'mensualidades_adeudadas', v_meses, 'deuda_mensualidades', v_deuda,
                            'cargo_reconexion_id', v_s.cargo_reconexion_id, 'saldo_reconexion', v_saldo_r);
END
$function$
;

CREATE OR REPLACE FUNCTION public.sp_suspender_conexion(p_conexion integer, p_usuario integer, p_motivo character varying DEFAULT NULL::character varying, p_forzar boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_co conexiones%ROWTYPE; v_umbral smallint; v_meses int; v_id int; v_motivo text;
BEGIN
  SELECT * INTO v_co FROM conexiones WHERE conexion_id = p_conexion FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'La conexion % no existe', p_conexion; END IF;
  IF v_co.estado <> 'activa' THEN RAISE EXCEPTION 'Solo se suspende una conexion activa (%, estado: %)', v_co.codigo, v_co.estado; END IF;

  SELECT meses_suspension INTO v_umbral FROM juntas WHERE junta_id = v_co.junta_id;
  v_meses := fn_meses_adeudados(p_conexion);
  IF v_meses < v_umbral AND NOT p_forzar THEN
    RAISE EXCEPTION 'La conexion % debe % mes(es); la junta suspende desde %', v_co.codigo, v_meses, v_umbral;
  END IF;

  v_motivo := COALESCE(NULLIF(btrim(p_motivo), ''), 'Mora de ' || v_meses || ' meses');

  INSERT INTO suspensiones (conexion_id, fecha_suspension, motivo, meses_adeudados, usuario_id)
  VALUES (p_conexion, fn_hoy(), v_motivo, v_meses, p_usuario)
  RETURNING suspension_id INTO v_id;
  UPDATE conexiones SET estado = 'suspendida' WHERE conexion_id = p_conexion;

  PERFORM fn_bitacora(v_co.junta_id, p_usuario, 'CONEXION_SUSPENDIDA', 'conexiones', p_conexion,
    jsonb_build_object(
      'meses_adeudados', v_meses,
      'forzada', p_forzar,
      'motivo', v_motivo,
      'cambios', jsonb_build_array(
        jsonb_build_object('campo', 'estado', 'antes', v_co.estado, 'despues', 'suspendida'))));
  RETURN v_id;
END
$function$
;

CREATE OR REPLACE PROCEDURE public.sp_usuario_cambiar_password(IN p_usuario_id integer, IN p_nuevo_hash character varying)
 LANGUAGE plpgsql
AS $procedure$
BEGIN
    UPDATE usuarios
    SET contrasena_hash       = p_nuevo_hash,
        debe_cambiar_password = false
    WHERE usuario_id = p_usuario_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No existe el usuario indicado.'
            USING ERRCODE = 'P0001';
    END IF;
END;
$procedure$
;
CREATE TRIGGER trg_abonado_tarifa_edad BEFORE INSERT OR UPDATE OF fecha_nacimiento, tipo_tarifa_id ON abonados FOR EACH ROW EXECUTE FUNCTION fn_abonado_tarifa_edad();
CREATE TRIGGER trg_cargos_marcar_anulacion BEFORE INSERT OR UPDATE OF estado ON cargos FOR EACH ROW EXECUTE FUNCTION fn_cargos_marcar_anulacion();
CREATE TRIGGER trg_conciliaciones_detalle_inmutable BEFORE DELETE OR UPDATE ON conciliaciones_detalle FOR EACH ROW EXECUTE FUNCTION fn_conciliaciones_inmutable();
CREATE TRIGGER trg_conciliaciones_detalle_inmutable_truncate BEFORE TRUNCATE ON conciliaciones_detalle FOR EACH STATEMENT EXECUTE FUNCTION fn_conciliaciones_inmutable();
CREATE TRIGGER trg_conciliaciones_idempotencia_inmutable BEFORE DELETE OR UPDATE ON conciliaciones_idempotencia FOR EACH ROW EXECUTE FUNCTION fn_conciliaciones_inmutable();
CREATE TRIGGER trg_conciliaciones_idempotencia_inmutable_truncate BEFORE TRUNCATE ON conciliaciones_idempotencia FOR EACH STATEMENT EXECUTE FUNCTION fn_conciliaciones_inmutable();
CREATE TRIGGER trg_conciliaciones_inmutable BEFORE DELETE OR UPDATE ON conciliaciones FOR EACH ROW EXECUTE FUNCTION fn_conciliaciones_inmutable();
CREATE TRIGGER trg_conciliaciones_inmutable_truncate BEFORE TRUNCATE ON conciliaciones FOR EACH STATEMENT EXECUTE FUNCTION fn_conciliaciones_inmutable();
CREATE TRIGGER trg_conciliaciones_saldos_reales_inmutable BEFORE DELETE OR UPDATE ON conciliaciones_saldos_reales FOR EACH ROW EXECUTE FUNCTION fn_conciliaciones_inmutable();
CREATE TRIGGER trg_conciliaciones_saldos_reales_inmutable_truncate BEFORE TRUNCATE ON conciliaciones_saldos_reales FOR EACH STATEMENT EXECUTE FUNCTION fn_conciliaciones_inmutable();
CREATE TRIGGER trg_conexion_valida_tarifa BEFORE INSERT OR UPDATE OF tiene_cisterna, tipo_tarifa_id, abonado_id ON conexiones FOR EACH ROW EXECUTE FUNCTION fn_conexion_valida_tarifa();
CREATE TRIGGER trg_cuentas_bancarias_control BEFORE INSERT OR UPDATE ON cuentas_bancarias FOR EACH ROW EXECUTE FUNCTION fn_cuentas_bancarias_control();
CREATE TRIGGER trg_invitaciones_alta BEFORE INSERT ON invitaciones FOR EACH ROW EXECUTE FUNCTION fn_invitaciones_alta();
CREATE TRIGGER trg_invitaciones_borrado BEFORE DELETE ON invitaciones FOR EACH ROW EXECUTE FUNCTION fn_invitaciones_borrado();
CREATE TRIGGER trg_invitaciones_guarda BEFORE UPDATE ON invitaciones FOR EACH ROW EXECUTE FUNCTION fn_invitaciones_guarda();
CREATE CONSTRAINT TRIGGER trg_invitaciones_requiere_rol AFTER INSERT ON invitaciones DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_invitaciones_requiere_rol();
CREATE TRIGGER trg_invitaciones_roles_guarda BEFORE INSERT OR DELETE OR UPDATE ON invitaciones_roles FOR EACH ROW EXECUTE FUNCTION fn_invitaciones_roles_guarda();
CREATE TRIGGER trg_movimientos_marcar_cambio BEFORE UPDATE ON movimientos FOR EACH ROW EXECUTE FUNCTION fn_movimientos_marcar_cambio();
CREATE CONSTRAINT TRIGGER trg_pago_detalle_cuadra AFTER INSERT OR DELETE OR UPDATE ON pago_detalle DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_pago_cuadra();
CREATE TRIGGER trg_pago_detalle_estado AFTER INSERT OR DELETE OR UPDATE ON pago_detalle FOR EACH ROW EXECUTE FUNCTION fn_pago_detalle_estado();
CREATE TRIGGER trg_pago_detalle_valida BEFORE INSERT OR UPDATE ON pago_detalle FOR EACH ROW EXECUTE FUNCTION fn_pago_detalle_valida();
CREATE CONSTRAINT TRIGGER trg_pagos_cuadra AFTER INSERT OR UPDATE OF total, estado ON pagos DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fn_pago_cuadra();
CREATE TRIGGER trg_pagos_estado_cargos AFTER UPDATE OF estado, estado_verificacion ON pagos FOR EACH ROW WHEN (old.estado::text IS DISTINCT FROM new.estado::text OR old.estado_verificacion::text IS DISTINCT FROM new.estado_verificacion::text) EXECUTE FUNCTION fn_pagos_estado_cargos();
CREATE TRIGGER trg_pagos_set_junta BEFORE INSERT ON pagos FOR EACH ROW EXECUTE FUNCTION fn_set_junta_desde_conexion();
CREATE TRIGGER trg_pagos_valida BEFORE UPDATE ON pagos FOR EACH ROW EXECUTE FUNCTION fn_pagos_valida();
CREATE TRIGGER trg_permisos_auth_upd AFTER UPDATE ON permisos REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION fn_permisos_auth_version();
CREATE TRIGGER trg_reclamos_set_junta BEFORE INSERT ON reclamos FOR EACH ROW EXECUTE FUNCTION fn_set_junta_desde_conexion();
CREATE TRIGGER trg_roles_permisos_auth_del AFTER DELETE ON roles_permisos REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION fn_roles_permisos_auth_version();
CREATE TRIGGER trg_roles_permisos_auth_ins AFTER INSERT ON roles_permisos REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION fn_roles_permisos_auth_version();
CREATE TRIGGER trg_roles_permisos_auth_upd AFTER UPDATE ON roles_permisos REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION fn_roles_permisos_auth_version();
CREATE TRIGGER trg_roles_permisos_proteger_superadmin BEFORE INSERT OR DELETE OR UPDATE ON roles_permisos FOR EACH ROW EXECUTE FUNCTION fn_roles_permisos_proteger_superadmin();
CREATE TRIGGER trg_tarifas_cancelacion_guarda BEFORE UPDATE OF estado ON tarifas FOR EACH ROW EXECUTE FUNCTION fn_tarifas_cancelacion_guarda();
CREATE TRIGGER trg_usuarios_auth_version BEFORE UPDATE ON usuarios FOR EACH ROW EXECUTE FUNCTION fn_usuarios_auth_version();
CREATE TRIGGER trg_usuarios_roles_auth_version AFTER INSERT OR DELETE OR UPDATE ON usuarios_roles FOR EACH ROW EXECUTE FUNCTION fn_usuarios_roles_auth_version();
CREATE TRIGGER trg_usuarios_roles_set_junta BEFORE INSERT ON usuarios_roles FOR EACH ROW EXECUTE FUNCTION fn_usuarios_roles_set_junta();
ALTER TABLE public.tarifas ADD CONSTRAINT ex_tarifas_sin_traslape EXCLUDE USING gist (tipo_tarifa_id WITH =, daterange(vigente_desde, vigente_hasta, '[]'::text) WITH &&) WHERE (estado::text = 'activa'::text);