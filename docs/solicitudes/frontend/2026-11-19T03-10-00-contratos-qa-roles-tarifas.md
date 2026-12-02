# Contratos nuevos de Backend para M-06, M-08, M-15 y 409 de tarifas
- Fecha y hora (ISO completo): 2026-11-19T03:10:00-06:00
- De (área / persona): Backend
- Para (área): Frontend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-19: Frontend adaptó M-06 (rol sin código), M-08 (corregir y cancelar tarifas con motivo y 409 visible) y M-15 («Sin excepción» muestra la tarifa que volverá a aplicar). La nota sobre el talonario no se atiende: los talonarios se retiraron por decisión del responsable.

## Qué se necesita
Backend ya implementó estos cambios de contrato; llegan a `develop` con el PR de `feature/reclamos-backend` (integra los PR #36 a #40). Todos son aditivos: nada se quita. Los campos nuevos ya están en el OpenAPI.

1. **Código del rol automático (M-06).**
   - `POST /roles` y `PUT /roles/:rolId`: `code` pasa a ser **opcional**. Quitar el campo «Código del rol» del formulario y la columna «Código» de la tabla de roles; Backend deriva el código del nombre (`<nombre>_j<N>`).
   - Ambas respuestas devuelven ahora `{ id, code }`.
   - Un `code` enviado a mano igualmente se acepta, salvo `superadmin` y `admin_j<N>`, que dan 403 «Rol protegido». Cambiar el código de un rol existente sigue dando 400.
2. **Corregir una tarifa con cargos (M-08).** `PATCH /juntas/:juntaId/tarifas/:registroId`:
   - Si la tarifa ya tiene cargos emitidos no anulados, cambiar **monto, tipo o inicio de vigencia** responde `409` con el mensaje «La tarifa ya tiene cargos emitidos: solo se puede cerrar su vigencia. Para otro monto, cree una tarifa nueva.» Solo se puede cerrar o reabrir la vigencia, y nunca antes del último periodo cobrado (409 con ese periodo en el mensaje).
   - Una tarifa cancelada responde 409 «La tarifa está cancelada y ya no se puede editar. Cree una tarifa nueva.»
   - Sin cargos emitidos, la edición funciona como antes. Mostrar `error.message` en el formulario y conservar lo escrito (V15). Si se decide, deshabilitar monto, tipo e inicio cuando la tarifa tenga cargos.
3. **Cancelar una tarifa cargada por error (M-08).** Nuevo `PATCH /juntas/:juntaId/tarifas/:registroId/estado` con `{ "cancelada": true, "motivo": "1–200 caracteres" }` (permiso `catalogos.editar`). Responde la tarifa actualizada. Es definitiva: una cancelada no se reactiva ni se edita.
   - 409 si ya está cancelada o si tiene cargos emitidos («La tarifa ya tiene cargos emitidos y no se puede cancelar: solo se puede cerrar su vigencia.»).
   - Pedir el motivo en un diálogo de confirmación; mostrar el mensaje del 409.
4. **Estado de la tarifa (M-08).** Las respuestas de tarifas (`GET /tarifas`, `GET /tipos-tarifa/:id/tarifas`, creación y edición) agregan `estado` (`'activa'` o `'cancelada'`), `canceladaEn` (instante ISO o `null`) y `motivoCancelacion` (texto o `null`). El historial de precios debe mostrar las canceladas diferenciadas (por ejemplo con una insignia «Cancelada» y su motivo), sin ofrecerles acciones.
5. **Tarifa que aplica sin excepción (M-15).** `GET /juntas/:juntaId/conexiones-tarifa/:registroId` y la respuesta de `PATCH .../excepcion-tarifa` agregan `tarifaSinExcepcion`:
   `{ tipoTarifaId, tarifa, tipoTarifaNombre, montoVigente } | null` (`montoVigente` es texto con 2 decimales o `null`). Es la tarifa que se aplicaría al elegir «Sin excepción» (la del perfil de tercera edad y cisterna del abonado). Mostrarla en el selector antes de confirmar, por ejemplo «Sin excepción: Cisterna, L 200.00». Si es `null`, ningún tipo activo corresponde al perfil.

## Para qué (qué desbloquea)
Cierra del lado de la interfaz M-06, M-08 y M-15 de QA (17–18 de noviembre).

## Impacto si se hace / riesgos
Bajo: los campos son aditivos. El único cambio de comportamiento es que ya no se puede corregir una tarifa con cargos emitidos (antes se permitía y dejaba cargos sin coincidir con su tarifa). El despliegue a QA y producción espera la migración del DBA para `tarifas`; en desarrollo ya está.

## Impacto si no se hace
El formulario de roles sigue pidiendo un código técnico, el historial de precios sigue sin forma de corregir errores y los 409 de tarifas llegan sin una interfaz que los explique.

## Criterios de aceptación
- Crear un rol sin código funciona y la tabla de roles no muestra la columna «Código».
- Cancelar una tarifa sin cargos la marca «Cancelada» con su motivo; cancelar una con cargos muestra el mensaje del 409.
- Editar el monto de una tarifa con cargos muestra el mensaje del 409 y conserva el formulario.
- En «Tarifa por conexión», «Sin excepción» muestra qué tarifa volverá a aplicarse.

## Referencias (archivos, V#, T#)
`Backend/src/security/role-code.ts`, `Backend/src/modules/juntas/tarifa-correccion.ts`, `Backend/src/modules/operacion/tarifa-conexion.schema.ts`; QA M-06, M-08, M-15; V15, V31, V44. Complementa `docs/solicitudes/frontend/2026-11-18T23-05-51-qa-backend-409-campo-y-busqueda-caja.md` (M-09, M-10, M-13).

**Aparte (no es de Backend, pero Frontend debe saberlo):** tras el rediseño del PR #35, la pestaña «Talonarios» ya no aparece en el detalle de la conexión (`/abonados/conexiones/:codigo`). El Backend sigue sirviendo `GET /juntas/:juntaId/conexiones/:registroId/talonario?anio=AAAA` (contrato `2026-11-15T21-16-49-talonario-virtual.md`); falta volver a enlazarlo, con su impresión.
