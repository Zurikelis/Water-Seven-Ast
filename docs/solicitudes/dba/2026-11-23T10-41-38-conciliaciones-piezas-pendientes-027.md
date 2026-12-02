# Conciliaciones: piezas pendientes del 027 para que Backend implemente la API
- Fecha y hora (ISO completo): 2026-11-23T10:41:38-06:00
- De (área / persona): Backend (responsable de Backend)
- Para (área): DBA
- Urgencia: alta
- Estado: en curso
- Resolución: 2026-11-23 — el DBA entregó el 028 en development (idempotencia dentro de fn_generar_conciliacion, previa, problemas, vigente, cuentas_del_mes, vw_recaudacion_mensual, CO008 superadmin, CO010–CO013): D1–D4, D6 y D7 atendidos. Pendientes: D5 (orden de locks frente a pagos y gastos). 2026-11-24: D8 atendido, 026–028 presentes en qa y production (comprobado en solo lectura, esquema igual a development).

Continúa `dba/2026-11-22T22-10-00-conciliaciones-funcion-estado-y-reportes.md` y la respuesta `027_conciliaciones_cambios_y_consideraciones.md`. Lo ya entregado en development (comprobado en modo solo lectura el 23/11) no se vuelve a pedir: tablas 026 de cabecera, detalle y saldos reales; `fn_generar_conciliacion` con siete parámetros; vistas de historial, por cuenta y vigencia; triggers de inmutabilidad y de cambio de movimientos; rechazo de pago que anula sus movimientos. Aquí queda solo lo que falta.

## Decisiones del responsable que el SQL debe respetar
- **Superadmin no genera ni regenera conciliaciones.** No se pregunta más; solo confirmar que el contrato SQL y sus pruebas lo respetan, **sin cambiar la FK** de autor para habilitarlo.
- Origen: una cuenta individual o todas las cuentas activas de un banco; nunca dos orígenes en una generación.
- Pagos pendientes de verificar bloquean solo si son del origen y periodo pedidos (sin «dejar fuera»).
- Reemplazo solo con `reemplazaId` explícito, validado bajo candado contra la versión actual.
- Cobrado por fecha del pago; solo pagos verificados o que no requieren verificación; sin anulados ni rechazados.
- Cobertura mensual = todas las cuentas que existían en el mes, incluidas las inactivas con saldo o actividad. La incompleta se muestra pero no entra en indicadores consolidados.
- Por cobrar al cierre = situación real en la fecha de corte; si la historia no permite obtenerlo, dato no disponible (nunca cero supuesto).

## Qué se necesita
1. **D1 — Confirmar que el 027 de development es definitivo.** Backend ya regeneró la referencia local con `npm run db:pull` el 23/11 (captura `conciliaciones`, `conciliaciones_detalle`, `conciliaciones_saldos_reales`, `fn_generar_conciliacion`, `vw_conciliaciones`, `vw_conciliaciones_por_cuenta`, `vw_conciliaciones_vigencia` y triggers de inmutabilidad). Se necesita: confirmación escrita de que no cambiará antes de D2–D4 (si cambia, avisar para volver a regenerar) y, para trazabilidad, el archivo SQL del 027 tal como se aplicó.
2. **D2 — Almacenamiento idempotente.** Tabla auxiliar `conciliaciones_idempotencia` (nombre a criterio del DBA) con: junta, clave UUID, usuario solicitante, huella de la petición normalizada, `conciliacion_id` y fecha de creación. Única `(junta_id, clave)`; referencia a una conciliación **de la misma junta**; transaccional con la generación; sin columnas mutables en el historial y compatible con sus triggers de inmutabilidad. Sin expiración automática en esta entrega.
3. **D3 — Previa y problemas.** `fn_conciliacion_previa` y `fn_conciliacion_problemas` con firmas y columnas alineadas al origen cuenta/banco (no a una lista de cuentas). Confirmar que CO006 se evalúa solo sobre origen y periodo, y el trato explícito de `verificado`, `no_requerida`, `rechazado` y `anulado`.
4. **D4 — Reportes.** `vw_recaudacion_mensual` alineada con cuenta/banco. Además, una **fuente verificable** de qué cuentas existían en cada mes (hoy `cuentas_bancarias` no tiene fecha de apertura ni de cierre) y la forma de reconstruir el saldo pendiente real a una fecha de corte sin trasladar verificaciones, rechazos o anulaciones posteriores. Si alguna de las dos no puede demostrarse, indicarlo: Backend devolverá cobertura no verificable o `porCobrar: null` con causa.
5. **D5 — Orden de locks.** Confirmar el protocolo y orden de bloqueos de sus funciones para generación y escritores financieros (registro, verificación y anulación de pagos; alta y anulación de gastos; cambios de cuenta). Backend propone tomar `pg_advisory_xact_lock(hashtext('water7.conciliaciones'), juntaId)` antes de bloquear o modificar pagos, conexiones, cuentas o movimientos, después de los locks de actor/sesión y de la fila de junta. Probar con dos conexiones distintas y dejar escrito qué no cubre (SQL directo fuera del protocolo).
6. **D6 — Identidad del origen y versión actual.** Cómo se identifica un banco/origen si cambia de nombre, y cómo consultar bajo candado la versión actual de un origen/fecha inicial para validar `reemplazaId`. La función conserva su continuidad y reemplazo internos.
7. **D7 — Superadmin.** Confirmación escrita de que el SQL y sus pruebas respetan la decisión anterior.
8. **D8 — Otros entornos.** Aplicar 026/027 (y D2–D4 cuando estén) en QA y producción, con confirmación escrita por rama. No bloquea el desarrollo, sí el despliegue.

## Para qué (qué desbloquea)
| Pieza | Desbloquea |
|---|---|
| D1 | Base común C0 y todas las pruebas de integración del módulo |
| D2 | A2: idempotencia de `POST /conciliaciones` |
| D3 | B2: previa del asistente |
| D4 | B3: reportes con cobertura |
| D5 | A3: locks compartidos con pagos y Finanzas |
| D6, D7 | Reemplazo explícito y permisos de generación (A1/A2) |
| D8 | Despliegue en QA y producción |

## Impacto si se hace / riesgos
Es un cierre contable: las piezas deben filtrar por junta, ser transaccionales y no duplicar auditoría (Backend audita `CREAR_CONCILIACION` con `tx.audit`). El orden de locks mal definido puede generar bloqueos mutuos entre pagos y conciliaciones; por eso se pide confirmarlo antes de conectar los escritores.

## Impacto si no se hace
Backend solo puede preparar contratos y pruebas aisladas; la API no se puede probar contra el esquema real ni entregar a Frontend, y el módulo sigue con datos de ejemplo (T42).

## Criterios de aceptación
- SQL y referencia regenerada entregados en el repositorio; los fixtures locales reconstruyen tablas, vistas, rutinas y triggers sin errores.
- Firmas, columnas y códigos de error de cada función/vista documentados.
- Tabla idempotente con unicidad `(junta_id, clave)` y FK a conciliación de la misma junta.
- Respuesta escrita para D4 (fuente histórica disponible o no), D5 (orden de locks), D6 y D7.
- Confirmación por rama (development, QA, producción) de lo aplicado.

## Referencias (archivos, V#, T#)
`docs/analisis/backend/2026-11-23T10-17-24-plan-conciliaciones-backend-dos-personas.md` (§4, §5, §6, §11), `docs/analisis/backend/2026-11-23T10-34-02-plan-trabajo-conciliaciones-miguel-astrid.md` (§4), `docs/analisis/backend/2026-11-23T09-04-37-respuesta-tecnica-conciliaciones-script-027.md`, `dba/2026-11-22T22-10-00-conciliaciones-funcion-estado-y-reportes.md`, `backend/2026-11-22T22-12-00-api-conciliaciones.md`; SPEC T42, I.finanzas, V4, V7, V34, V35, V59, V63, V67.
