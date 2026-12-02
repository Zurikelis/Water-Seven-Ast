# Usuario al aceptar una invitación sin el patrón de las cuentas, y campo en el 400 por desborde
- Fecha y hora (ISO completo): 2026-11-24T16:40:54-06:00
- De (área / persona): Frontend / responsable del proyecto (hallazgo de la Fase 2, validación de inputs)
- Para (área): Backend
- Urgencia: media
- Estado: pendiente
- Resolución: (fecha y motivo al cambiar de estado; se refleja en `docs/solicitudes/INDICE.md`)

## Qué se necesita
1. **`POST /invitaciones/:token/aceptacion`** valida `username` solo como texto de 1 a 50 caracteres (`invitaciones.schema.ts`, `acceptanceInput`). Las cuentas creadas por un administrador (`POST /juntas/:juntaId/usuarios`, `security/routes.ts`) exigen `^[A-Za-z0-9_.-]{3,50}$`. Pedimos el **mismo patrón** al aceptar una invitación.
2. (Mejora menor) Cuando un valor desborda la columna `numeric` (monto, saldo inicial, saldo de corte), la API responde 400 con el mensaje genérico «Los valores no cumplen las restricciones del registro». Si es posible, indicar el campo en `details.campo`, como ya se hace con los duplicados.

## Para qué (qué desbloquea)
Que el nombre de usuario sea coherente sin importar cómo se creó la cuenta, y que el login por «usuario o correo» no sea ambiguo.

## Impacto si se hace / riesgos
- Las cuentas ya creadas por invitación con un usuario fuera del patrón no se tocan; solo cambia lo que se acepta desde ahora.
- El Frontend ya valida el mismo patrón al aceptar (Fase 2), así que no cambia nada visible para quien escribe un usuario válido.

## Impacto si no se hace
Se puede crear por invitación un usuario con espacios, tildes, de dos letras o con arroba. Comprobado el 2026-11-24 con una prueba temporal en PGlite: `ab`, `ana perez`, `añá` y `ana@x` respondieron 201. Un usuario con «@» se confundiría con un correo en el inicio de sesión.

## Criterios de aceptación
- `POST /invitaciones/:token/aceptacion` con `username` `ab`, `ana perez`, `añá`, `ana@x` o de 51 caracteres → 400 con mensaje de validación; con `ana.perez` → 201.
- Prueba de regresión en `Backend/test/invitaciones-integration.test.ts`.
- (Punto 2) Un monto de 17 enteros en un movimiento responde 400 con `details: { campo: "monto" }`.

## Referencias (archivos, V#, T#)
- `Backend/src/modules/invitaciones/invitaciones.schema.ts` (`acceptanceInput`), `Backend/src/security/routes.ts` (alta de cuenta, patrón de usuario).
- V65, V24; `docs/analisis/frontend/2026-11-24T15-08-47-fase-0-matriz-validacion-de-inputs.md`.
