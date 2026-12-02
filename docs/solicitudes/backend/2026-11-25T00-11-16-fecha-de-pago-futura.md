# Rechazar la fecha futura al registrar un pago
- Fecha y hora (ISO completo): 2026-11-25T00:11:16-06:00
- De (área / persona): Frontend / responsable del proyecto (hallazgo de la Fase 5, validación de inputs)
- Para (área): Backend
- Urgencia: media
- Estado: pendiente
- Resolución: (fecha y motivo al cambiar de estado; se refleja en `docs/solicitudes/INDICE.md`)

## Qué se necesita
`POST /juntas/:juntaId/pagos` acepta `fecha` en el futuro (`isoDate.optional()` en `pagos.schema.ts`, sin tope). Pedimos rechazar con 400 una fecha posterior a `fn_hoy()` (la fecha civil de Honduras), con un mensaje claro y `details.campo: "fecha"`.

## Para qué (qué desbloquea)
Que la regla que el Frontend ya aplica (el cobro no admite fecha futura) también se cumpla desde cualquier otro cliente o llamada directa a la API, y que el recibo, el movimiento de caja y los reportes por fecha no registren un cobro que todavía no ocurrió.

## Impacto si se hace / riesgos
- Las fechas pasadas siguen permitidas (cobros retroactivos). Si se quiere además un tope hacia atrás, es una decisión de negocio aparte.
- Un cliente que hoy mande fecha futura recibirá 400.

## Impacto si no se hace
Comprobado el 2026-11-25 con una prueba temporal en PGlite: un pago con `fecha: "2031-01-01"` responde 201 y queda registrado con esa fecha (también `1999-01-01`).

## Criterios de aceptación
- Pago con fecha de mañana → 400 con `details.campo: "fecha"`; con la fecha de hoy → 201; con una fecha pasada → 201.
- Prueba de regresión en `Backend/test` (pagos).

## Referencias (archivos, V#, T#)
- `Backend/src/modules/operacion/pagos.schema.ts` (`registrarPagoSchema`), V34, V35, V63.
- `docs/analisis/frontend/2026-11-24T15-08-47-fase-0-matriz-validacion-de-inputs.md`.
