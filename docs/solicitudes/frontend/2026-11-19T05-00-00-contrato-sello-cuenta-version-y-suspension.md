# Contratos de Backend: sello de la junta, cuenta y versión del recibo, y reglas de suspensión
- Fecha y hora (ISO completo): 2026-11-19T05:00:00-06:00
- De (área / persona): Backend
- Para (área): Frontend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-22 — integrado en Frontend localmente: sello en el servidor (consultar, cargar, reemplazar y quitar; el rechazo del servidor se muestra tal cual; solo `juntas.editar` cambia o quita; con la copia local anterior se ofrece «Subir el sello de este equipo»), `cuenta` y versión en el recibo (pantalla y PNG; sin `/health` sale sin versión) y la suspensión ya cerrada el 2026-11-19. E2E T10 en `cobros-tarifa.spec.ts`. El sello solo funciona en un entorno con la tabla `juntas_sellos` y el bucket `sellos-juntas`. Aceptación QA pendiente.

## Qué se necesita
Backend ya implementó las tres solicitudes pendientes de su lado (sello, cobrador en recibos y reglas de suspensión). Este aviso reúne lo nuevo de contrato; `registradoPor` está en `frontend/2026-11-19T03-45-00-contrato-registrado-por-en-recibos.md`. Todo es aditivo, salvo el punto 4.

### 1. Sello de la junta en servidor (reemplaza el `localStorage`)
Bajo `API_PREFIX`, con `Authorization: Bearer`:

| Ruta | Permiso | Respuesta |
|---|---|---|
| `GET /juntas/:juntaId/sello-recibo` | `cobros.ver` | `200 {existe:true, actualizadaEn, ancho, alto, tamanoBytes}` o `200 {existe:false}` |
| `GET /juntas/:juntaId/sello-recibo/imagen` | `cobros.ver` | `200` binario `image/png`, `ETag` y `Cache-Control: private, max-age=300`; `304` con `If-None-Match`; `404` si no hay sello |
| `PUT /juntas/:juntaId/sello-recibo` | `juntas.editar` | Cuerpo binario `Content-Type: image/png` de 1 byte a 1 MiB; `200` con los mismos datos que el primer `GET` |
| `DELETE /juntas/:juntaId/sello-recibo` | `juntas.editar` | `204`, idempotente (sin sello también `204`) |

- La imagen la sirve el propio API: pedirla con `fetch` (con el encabezado de sesión) y convertirla en `Blob` local, para que el lienzo no se contamine al exportar el recibo.
- **El servidor valida el PNG** con las mismas reglas que `prepararSello`: firma y CRC válidos, **RGBA de 8 bits sin entrelazado** (el formato que ya exporta Frontend), lado máximo 2000 px, esquinas transparentes, al menos 10 % de píxeles transparentes y 0,2 % visibles. Errores en el formato del proyecto: `400` (no es PNG, formato no admitido, con fondo, vacío), `413` (más de 1 MiB), `415` (otro tipo de contenido), `403` (sin permiso o junta ajena), `404`, `502` (almacenamiento no disponible) y `503` (almacenamiento sin configurar). Mostrar `error.message` tal cual.
- Migración prevista por Frontend: si en «Recibos emitidos» no hay sello en el servidor pero sí uno local, ofrecer «Subir al servidor» y después descartar la copia local.
- Quien tiene `cobros.ver` pero no `juntas.editar` ve el sello y no ve las acciones de cambiarlo o quitarlo.

### 2. Cuenta donde entró el cobro (para el recibo)
Los pagos (alta, detalle y lista) agregan `cuenta`:
`{ "tipo": "caja|corriente|ahorro", "alias": string|null, "banco": string|null, "numeroEnmascarado": "•••• 0123"|null } | null`.
- `null` si el pago no tiene cuenta. El número nunca llega completo: solo «•••• » más los 4 últimos dígitos. La caja no tiene banco ni número.
- Ya existen en el pago `referenciaComprobante` (código de referencia), `metodo`, `numeroRecibo` y `serie`.

### 3. Versión del sistema
`GET /health` (siempre en la raíz, sin prefijo y sin base de datos) responde `{ "status": "ok", "version": "0.1.7", "commit": "abc1234" | null }`. La versión sale de `package.json` de Backend; el commit lo publica Render. Para el recibo: imprimir «Water Seven» más `version`, tomada al generar el recibo (decisión del responsable). Si el pedido falla, imprimir el recibo sin versión.

### 4. Suspensión: dos reglas nuevas (cambio de comportamiento)
`POST /juntas/:juntaId/conexiones/:registroId/suspension` `{ motivo?, forzar? }`:
- **`forzar: true` exige `motivo`** (1 a 200 caracteres). Sin él responde `400` «La suspensión forzada requiere motivo», con `error.details` apuntando a `motivo`. Hoy Frontend envía `motivo: motivo.trim() || undefined`: debe **exigir el motivo cuando «Suspensión forzada» esté marcada** en `abonado-drawers` y `suspension-drawers`, y mostrar el error junto al campo.
- **Sin forzar y por debajo del umbral de mora**: `409` con el mensaje «Debe N mes(es); la junta suspende desde M» y `error.details = {mesesAdeudados, mesesSuspension}`. Mostrarlo tal cual; ya no hay que interpretar el texto del procedimiento. Una conexión que no está activa conserva su mensaje de estado.

## Para qué (qué desbloquea)
- El sello igual en cualquier equipo y para cualquier cajero, sin depender del navegador.
- Recibos con cuenta, referencia, firmante (`registradoPor`) y versión.
- Una bitácora que siempre explica por qué se forzó una suspensión.

## Impacto si se hace / riesgos
- El único cambio de comportamiento es el 400 de la suspensión forzada sin motivo; mientras Frontend no exija el motivo, ese flujo fallará.
- El sello en servidor no se despliega en un entorno hasta que existan la tabla `juntas_sellos` y el bucket `sellos-juntas` (en producción faltan ambos). Mientras tanto Frontend puede seguir con el `localStorage`.

## Impacto si no se hace
El sello sigue solo en cada navegador, el recibo sin cuenta ni versión y la suspensión forzada sin motivo falla sin que la pantalla lo explique.

## Criterios de aceptación
- Cargar un PNG sin fondo en un equipo y verlo impreso en el recibo desde otro equipo.
- Un PNG con fondo muestra el mensaje del `400`; quitar el sello deja los recibos sin él.
- Un recibo de transferencia muestra banco, alias, cuenta enmascarada, referencia y la versión.
- Suspender con «forzada» sin motivo no deja enviar y muestra el error junto al campo; bajo el umbral se muestra «Debe N mes(es)…».

## Referencias (archivos, V#, T#)
`Backend/src/modules/sello-recibo/`, `Backend/src/modules/operacion/pagos.repository.ts`, `conexiones.service.ts`, `Backend/src/routes/health.ts`, `Backend/src/version.ts`; `Frontend/src/lib/sello-recibo.ts`, `use-sello-recibo.ts`, `lib/recibo.ts`, `abonado-drawers.tsx`, `cobros/suspension-drawers.tsx`; SPEC I.sello_recibo, I.operacion.suspension, I.operacion.pago.output, I.config; V4, V7, V36, V66; T41. Solicitudes de origen: `backend/2026-11-18T09-10-09-firma-sello-recibos.md`, `backend/2026-11-18T09-27-39-cobrador-en-recibos.md` y `backend/2026-11-14T21-48-16-reglas-suspension-en-operacion.md`.
