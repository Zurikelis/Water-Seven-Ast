# Conciliaciones: función de generación, saldo real por cuenta, estado y vistas de reportes (script 027)
- Fecha y hora (ISO completo): 2026-11-22T22:10:00-06:00
- De (área / persona): Frontend (por petición del responsable)
- Para (área): DBA
- Urgencia: media
- Estado: en curso
- Resolución: 2026-11-23 — núcleo 027 aplicado en development (tablas, fn_generar_conciliacion de 7 parámetros, vistas, triggers); lo que falta sigue en dba/2026-11-23T10-41-38-conciliaciones-piezas-pendientes-027.md.

## Qué se necesita
Contexto verificado en `Backend/src/db/generated-development/schema.ts` y `Backend/database/reference/development-behavior.sql` (22/11/2026): las tablas `conciliaciones` y `conciliaciones_detalle` (script 026) existen, pero **no hay ninguna función, vista ni trigger de conciliación**. Frontend tiene el módulo completo con datos de ejemplo (análisis `docs/analisis/frontend/2026-11-22T00-35-38-propuesta-modulo-conciliacion.md`) y no puede conectarlo hasta que existan las piezas de abajo. Backend las consumirá (solicitud `backend/2026-11-22T22-12-00-api-conciliaciones.md`).

### A. Función de generación
`public.fn_generar_conciliacion(p_junta_id int, p_usuario_id int, p_desde date, p_hasta date, p_cuenta_ids int[], p_saldos_reales jsonb) RETURNS bigint` (id de la conciliación). `p_saldos_reales`: `[{"cuentaId":1,"saldoReal":"1234.50","nota":null}]`. Todo en una transacción y con bloqueo consultivo por junta (dos generaciones simultáneas no se mezclan). Reglas propuestas:
1. `p_desde <= p_hasta <= fn_hoy()` (cierre parcial del mes en curso permitido, ver decisión 3); cuentas activas de la junta (ajena → error); lista no vacía y sin repetidos.
2. **Continuidad por cuenta:** el periodo empieza el día siguiente al `fecha_hasta` de la conciliación **vigente** anterior de esa cuenta; sin huecos ni traslapes. Si no hay anterior, el saldo inicial sale de `cuentas_bancarias.saldo_inicial`.
3. **Arrastre:** saldo inicial de cada cuenta = saldo final de su conciliación anterior.
4. Solo movimientos con `estado = 'registrado'` y `fecha` dentro del periodo; los anulados no entran. Ingreso → Debe, egreso → Haber según el tipo de su categoría.
5. Líneas en `conciliaciones_detalle`: una línea `saldo_inicial` por cuenta (con su signo en Debe o Haber, como exige `ck_conciliaciones_detalle_linea`) y una por movimiento, ordenadas por cuenta, fecha y `movimiento_id`, con `saldo` corrido por cuenta y `linea` consecutiva. Totales y `saldo_final = total_debe - total_haber` (`ck_conciliaciones_totales`).
6. Errores con código estable (por ejemplo `CO001` periodo inválido, `CO002` hueco o traslape, `CO003` cuenta ajena o inactiva, `CO004` saldo real faltante, `CO005` movimiento con categoría de tipo contrario, `CO006` pagos pendientes si se decide bloquear) para que Backend los convierta en 409/400 seguros.
7. Una nueva conciliación del mismo periodo y cuentas **no borra** la anterior: la deja «reemplazada» (ver C).

### B. Una conciliación, varias cuentas, con saldo real
La cabecera actual tiene un solo `cuenta_id` (nullable) y strings `banco/cuenta`: no puede guardar **qué subconjunto de cuentas** se eligió ni el **saldo real y la diferencia** por cuenta (paso 5 del asistente y tabla «Cuentas al cierre»). Se propone una tabla hija:
`conciliaciones_cuentas(conciliacion_id, junta_id, cuenta_id, saldo_inicial, total_debe, total_haber, saldo_final, saldo_real numeric(14,2) NOT NULL, diferencia numeric(14,2) GENERATED (saldo_real - saldo_final), nota varchar(200))`, con la misma FK compuesta a la cabecera y `ON DELETE RESTRICT`. La cabecera conserva los totales de toda la conciliación. Alternativa aceptable: columnas en el detalle; decidir según el esquema.

### C. Estado calculado
Vista `public.vw_conciliaciones` (por junta) con: datos de cabecera, cuentas incluidas, `diferencia_total`, `num_movimientos` y **`estado`**:
- `reemplazada`: existe otra conciliación posterior con las mismas cuentas y periodo.
- `desactualizada`: la vigente tiene, en su periodo y cuentas, algún movimiento registrado o anulado **después** de `generado_en` (`movimientos.fecha_registro > generado_en` o `anulado_en > generado_en`); exponer también cuántos y la fecha del último cambio.
- `vigente`: ninguno de los anteriores.
Se prefiere vista (no columna) para que el estado nunca quede viejo. Indicar si hace falta un índice por `(cuenta_id, fecha)` en `movimientos` (ya existe `ix_movimientos_cuenta_fecha`) o por `fecha_registro`.

### D. Historial inmutable
Triggers que impidan `UPDATE` y `DELETE` sobre `conciliaciones`, `conciliaciones_detalle` y `conciliaciones_cuentas` (solo la función las inserta), con un error claro. `ON DELETE RESTRICT` ya existe en el detalle.

### E. Reglas del asistente en un solo lugar
Para que el asistente y el generador no discrepen:
- `fn_conciliacion_previa(p_junta_id, p_desde, p_hasta, p_cuenta_ids int[])` → por cuenta: `saldo_inicial`, `arrastre_ok`, `ultima_hasta` (último día conciliado), `siguiente_desde` esperado, `ingresos`, `egresos`, `num_movimientos`, y si la cuenta está inactiva con saldo distinto de cero (alerta, no omitir en silencio).
- `fn_conciliacion_problemas(p_junta_id, p_desde, p_hasta, p_cuenta_ids int[])` → `movimiento_id, fecha, concepto, cuenta_id, monto, problema, bloquea`: categoría de tipo contrario (bloquea), movimientos anulados (informativo, no cuentan), movimientos de pagos sin verificar (según decisión 2).
Nota: `movimientos.categoria_id` es `NOT NULL`, así que **«sin categoría» no puede ocurrir** hoy; Frontend retira esa alerta salvo que se decida lo contrario.

### F. Datos para los reportes
Los reportes (resumen anual, entradas y salidas por mes, destino del dinero, indicadores y «¿se cobra lo que se emite?») salen de las conciliaciones vigentes **y de cobros**. Backend puede agregar lo contable desde `conciliaciones_cuentas` y `conciliaciones_detalle`; lo de cobros necesita definición del DBA:
- `vw_recaudacion_mensual(junta_id, mes, emitido, cobrado_verificado, pendiente_de_verificar, por_cobrar_acumulado)`. Definir: **emitido** (cargos emitidos del mes, sin anulados), **cobrado** (por fecha de pago o por periodo del cargo; proponer fecha de pago de pagos verificados o que no requieren verificación), **pendiente** (pagos sin verificar del mes) y **por cobrar acumulado** (lo emitido y no cobrado hasta fin de ese mes; hoy solo existe la mora a la fecha de hoy en `vw_reporte_morosos`, sin historia).

### G. Verificación bancaria por cobro (fase 2, ya pedida antes)
La pantalla «Verificar con el banco» compara el comprobante de cada cobro con el extracto. Falta dónde guardar, por cobro: número de comprobante del banco, monto del banco, resultado (`coincide`, `monto_distinto`, `no_encontrado`), quién y cuándo. Proponer tabla `pagos_verificacion_banco` o columnas en `pagos`. Pendiente desde la bitácora del 2026-11-22; no bloquea A–F.

### H. Entrega
Script **027** con A–F (G aparte), aplicado en development y luego qa y production en ese orden, referencia regenerada (`generated-development` y `development-behavior.sql`) y datos de ejemplo para PGlite. Si hay una nueva clave de permiso, avisar (se espera que `finanzas.ver` y `finanzas.editar` basten; `knownPermissions` no cambia).

## Para qué (qué desbloquea)
Que Backend publique la API de Conciliaciones y Frontend reemplace `lib/conciliacion-mock.ts` por datos reales: historial con estados, detalle tipo auxiliar de bancos, asistente de seis pasos con sus bloqueos y reportes. Es lo que falta para que el módulo quede **totalmente funcional** (T42).

## Impacto si se hace / riesgos
Es lógica contable: arrastre, continuidad y estado deben estar en la base y probarse con PGlite (Backend) con casos de hueco, traslape, reemplazo, anulación posterior, cuenta inactiva y concurrencia. Cambia el esquema (tabla hija, vistas, triggers): coordinar con la referencia y los fixtures (V11, V25). No modifica pagos, cargos ni mora.

## Impacto si no se hace
El módulo queda con datos de ejemplo; no puede ofrecerse a las juntas y la conciliación actual (saldos de corte) sigue siendo la única, sin historial ni reportes.

## Decisiones que necesito del DBA o del responsable
1. ¿Movimientos con fecha en un periodo ya conciliado se bloquean o se permiten y se marca la conciliación «desactualizada»? (propuesto: permitir y marcar)
2. ¿Un pago pendiente de verificar bloquea el cierre o se deja fuera con aviso? ¿Su movimiento existe ya desde que se registra el pago? (propuesto: fuera con aviso)
3. ¿Se permite el cierre parcial del mes en curso? (propuesto: sí)
4. ¿Saldo real y diferencia en `conciliaciones_cuentas` (propuesto) o reutilizando los saldos de corte (`saldos_bancarios`)?
5. Un gasto en categoría de ingreso: ¿la función se detiene con error (propuesto) o lo fuerza a Haber?
6. ¿Los saldos de corte actuales («Cierre de cuentas») y el botón de conciliación de Cuentas se absorben en este módulo? ¿La función registra el saldo de corte al conciliar, o se retira esa tabla/ruta más adelante?
7. Significado de `conciliaciones.cuenta_id` null (¿todas las cuentas?) y de `banco/cuenta` en la cabecera.
8. ¿La función escribe la bitácora (`fn_bitacora`) o lo hace Backend con `tx.audit`? (propuesto: Backend, para no duplicar).

## Criterios de aceptación
- Script 027 revisado por el DBA, con pruebas SQL: generación feliz de una y varias cuentas, arrastre, hueco, traslape, periodo futuro, cuenta ajena e inactiva, reemplazo, desactualizada tras anular un movimiento, inmutabilidad y concurrencia en la misma junta.
- Aislamiento: ninguna función ni vista devuelve datos de otra junta.
- Dinero en `numeric(14,2)`; fechas civiles como `date`; instantes con zona.
- Referencia regenerada y fixtures de Backend actualizados sin cambiar conteos fijos (V11, V25).
- Aplicado en development, luego qa y production, con confirmación escrita.

## Referencias (archivos, V#, T#)
`docs/analisis/frontend/2026-11-22T00-35-38-propuesta-modulo-conciliacion.md` (§5 reglas, §7 decisiones), informe del DBA `2026-11-21-informe-dba-conciliacion-tablas-026.md`, `Frontend/src/lib/conciliacion-mock.ts` (formas de datos que necesita la pantalla), SPEC T42, I.finanzas, V59, V7, V11, V25, V67.
