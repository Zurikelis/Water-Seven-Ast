# Reintentos de cobros con clave de idempotencia
- Fecha y hora (ISO completo): 2026-11-15T21:16:49-06:00
- De (área / persona): Backend / Codex por solicitud del responsable
- Para (área): Frontend
- Urgencia: alta
- Estado: atendida
- Resolución: 2026-11-16T08:24:44-06:00. Caja y cobro en conexión reutilizan UUID y cuerpo ante resultado incierto, muestran mismo recibo en replay y conservan campos ante 409. Dos regresiones E2E nuevas verifican un solo pago y clave nueva al siguiente cobro. Implementado y verificado localmente; CI remoto, despliegue y aceptación QA pendientes.

## Qué se necesita

Integrar `Idempotency-Key` opcional en `POST /juntas/:juntaId/pagos`. Crear una clave con `crypto.randomUUID()` por intento de cobro y conservarla junto a los datos del intento. Enviar la cabecera con cada envío y **reutilizarla** después de un error de red, timeout o conflicto «Hay un cobro en curso con esta clave; vuelva a intentar». Un cobro nuevo requiere clave nueva. Deshabilitar doble envío mientras hay petición pendiente.

| Resultado | Acción del cliente |
|---|---|
| 201 | Cobro nuevo registrado; detalle de pago habitual |
| 200 + `Idempotent-Replayed: true` | Cobro ya registrado; mismo detalle/pagoId; mostrar éxito sin crear otro cobro |
| 400 | UUID o entrada inválidos; corregir entrada |
| 409 «La clave de idempotencia ya se usó con otros datos» | La clave ya identifica otra conexión o total en esa junta; revisar el intento, no cambiar clave automáticamente |
| 409 «Hay un cobro en curso con esta clave; vuelva a intentar» | Reintentar los mismos datos con la misma clave |

Cabecera UUID sin espacios. Clave por junta, comparación de conexión y total redondeado a dos decimales en SQL. El cuerpo JSON y el detalle de pago no cambian. El servidor comprueba permisos y sesión incluso al reproducir un pago. El recibo explícito duplicado sigue dando 409. Sin cabecera se conserva el comportamiento anterior: cada envío es operación nueva.

No mezclar claves ni respuestas entre juntas. Si el operador cambia datos del cobro tras un resultado incierto, primero consultar el pago/intento previo; el reintento conserva el mismo cuerpo. Una clave identifica conexión y monto, no permite actualizar método, fecha, recibo u otros datos de un pago ya registrado.

## Para qué (qué desbloquea)

Evitar doble cobro y recibos duplicados cuando se pierde la respuesta de una operación ya confirmada.

## Impacto si se hace / riesgos

Requiere conservar la clave durante el reintento, incluso después de un error de red; generar una nueva automáticamente perdería la protección. El estado local del intento debe distinguir éxito, resultado incierto y cobro nuevo. API implementada localmente con PGlite, pendiente integración y QA.

## Impacto si no se hace

Los reintentos sin cabecera continúan siendo cobros nuevos. El botón deshabilitado por sí solo no protege contra respuestas perdidas.

## Criterios de aceptación

- Simular pérdida de respuesta tras persistir: reintentar con la misma clave obtiene 200 y mismo pagoId, sin segundo recibo.
- Cobro nuevo usa clave nueva; doble clic no envía dos peticiones.
- Ante 409 por datos distintos se conserva la información y se explica el conflicto; no se reenvía con otra clave automáticamente.
- Probar errores de red, 400/401/403/404/409, cambio de junta y conservación de los campos (V14/V15).

## Referencias (archivos, V#, T#)

- `Backend/src/modules/operacion/pagos.{routes,repository,service}.ts`, `operacion.route.ts`.
- `Backend/test/pagos-idempotencia.test.ts`.
- SPEC I.operacion.reintentos, V4, V7, V38, V63 (confirmada por responsable 2026-11-15).
- [Plan C](../../analisis/backend/2026-11-15T16-34-22-plan-tanda-backend.md).
