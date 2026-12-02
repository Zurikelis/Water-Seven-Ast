# Unificar reglas de suspensión forzada y mensaje de mora en las rutas de operación
- Fecha y hora (ISO completo): 2026-11-14T21:48:16-06:00
- De (área / persona): Backend (Sprint 3: suspensiones y reconexiones)
- Para (área): Backend (coordinación y responsable de `operacion/conexiones`)
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-19 — el responsable adoptó las dos reglas. Implementadas localmente: `forzar:true` exige motivo (400 «La suspensión forzada requiere motivo») y, sin forzar y bajo el umbral de mora de la junta, 409 «Debe N mes(es); la junta suspende desde M» con `details {mesesAdeudados, mesesSuspension}`, comprobado antes del procedimiento y solo en conexión activa. Contrato en `frontend/2026-11-19T05-00-00-contrato-sello-cuenta-version-y-suspension.md`; SPEC `I.operacion.suspension` actualizado.

## Qué se necesita
Decidir si las rutas de `main` `POST /juntas/:juntaId/conexiones/:registroId/suspension` y `…/reconexion` (`Backend/src/modules/operacion/conexiones.*`) adoptan dos reglas que tenía la rama `feature/suspensiones-reconexiones` antes de integrarla con `main`:

1. **La suspensión forzada exige motivo.** Hoy `suspenderSchema` acepta `{ forzar: true }` sin `motivo`. La propuesta es que `forzar: true` sin motivo, o con un motivo vacío, responda 400 («La suspensión forzada requiere motivo»), para que la bitácora siempre explique por qué se suspendió una conexión que no llega al umbral.
2. **Mensaje claro cuando no alcanza el umbral de mora.** Hoy la regla la aplica `sp_suspender_conexion` y el cliente recibe un 409 genérico. La propuesta es que, antes de llamar al SP, Backend compare `fn_meses_adeudados(conexion)` con `juntas.meses_suspension` y responda 409 «Debe N mes(es); la junta suspende desde M», para que Frontend pueda mostrar la causa sin interpretar texto del SP.

## Para qué (qué desbloquea)
- Trazabilidad: ninguna suspensión forzada queda sin motivo.
- Frontend puede mostrar al operador por qué no se suspende, sin depender de mensajes internos de PostgreSQL.

## Impacto si se hace / riesgos
- Cambia el contrato de una ruta ya publicada en `main`: hay que avisar a Frontend (contrato `docs/solicitudes/backend/2026-11-12T05-53-31-contratos-cobros.md`) y ajustar `I.operacion.suspension`/V36 en el SPEC.
- La regla 1 es más estricta que el contrato actual de Frontend, que declara `motivo` opcional.
- Cambio pequeño: un `refine` en el esquema y una consulta previa en el servicio, ambos con pruebas.

## Impacto si no se hace
- Se pueden registrar suspensiones forzadas sin motivo.
- El operador recibe un 409 sin la causa concreta.

## Criterios de aceptación
- `POST …/suspension` con `{ forzar: true }` o con un motivo vacío → 400; `{ forzar: true, motivo: "…" }` → 201.
- Una conexión bajo el umbral sin forzar → 409 con meses adeudados y umbral; en el umbral → 201.
- Ninguna respuesta incluye texto interno de PostgreSQL; pruebas de aislamiento entre juntas y de rollback sin cambios.

## Referencias (archivos, V#, T#)
- `Backend/src/modules/operacion/conexiones.schema.ts` (`suspenderSchema`), `conexiones.service.ts` (`suspender`).
- SPEC: `I.operacion.suspension`, V36, V38.
- Implementación anterior de referencia: commit `cb7bf69` de `feature/suspensiones-reconexiones` (`suspenderBody`, `SuspensionesService.suspender`).
- Bitácora: entrada «2026-11-14 · Backend · Morosos e historial de suspensiones» (rama `feature/suspensiones-reconexiones`).
