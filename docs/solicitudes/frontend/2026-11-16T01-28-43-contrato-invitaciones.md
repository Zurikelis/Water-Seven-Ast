# Contrato final de invitaciones a una junta
- Fecha y hora (ISO completo): 2026-11-16T01:28:43-06:00
- De (área / persona): Backend / ejecución del plan del responsable
- Para (área): Frontend
- Urgencia: alta
- Estado: atendida
- Resolución: 2026-11-16T08:24:44-06:00. Panel existente integrado sobre cambios de Joshi; lista/resumen, creación, reenvío/revocación y permisos. Página pública con aceptación, DNI y contraseña; enlace desde correo local hasta login y negativos comprobados. 3/3 E2E y 13/13 Backend; A2 excluida. Implementado y verificado localmente; CI remoto, despliegue y aceptación QA pendientes.

## Qué se necesita

Conectar la pestaña Invitaciones y la página pública `/invitacion/:token`. Diferencias con la solicitud original:

- Permisos propios `invitaciones.ver`, `invitaciones.crear`, `invitaciones.revocar`, en lugar de `usuarios.*`. Catálogo total 35.
- Acciones `reenvio`, `revocacion` y `aceptacion`, en lugar de `reenviar`, `revocar` y `aceptar`.
- La aceptación exige `dni` de 13 dígitos, escrito por la persona. No se fija DNI al invitar; A2 queda fuera.
- Crear/reenvío incluyen `correoEnviado`; false significa que la transacción quedó guardada y falta reenviar, sin volver a crear otra invitación.
- Reenvío: 60 segundos mínimos (429), cinco reenvíos (envios máximo 6); mantiene la duración original, 1–30 días.
- Orden fijo creadaEn DESC/id DESC; no admite `orden` ni `dir`.
- Código de usuario duplicado `USUARIO_EN_USO`. Fallo de correo no revierte datos, conforme a correo posterior al commit.

| Ruta bajo API_PREFIX | Permiso / resultado |
|---|---|
| GET `/juntas/:juntaId/invitaciones?estado&q&limit&offset` | invitaciones.ver; 200 lista |
| POST `/juntas/:juntaId/invitaciones` | invitaciones.crear; 201 ítem + correoEnviado |
| POST `/juntas/:juntaId/invitaciones/:registroId/reenvio` con `{}` | invitaciones.crear; 200 ítem + correoEnviado |
| POST `/juntas/:juntaId/invitaciones/:registroId/revocacion` con `{}` | invitaciones.revocar; 200 ítem |
| GET `/invitaciones/:token` | público; 200 datos mínimos |
| POST `/invitaciones/:token/aceptacion` | público; 201 `{aceptada:true}`, sin sesión ni cookie |

Crear: `{email,roleIds:number[],mensaje?,diasVigencia?}`. Roles 1–10 sin repetidos, activos de la junta y sin superadmin; no se permite conceder privilegios que el actor no tiene. Mensaje hasta 300 caracteres; vigencia 1–30 días, defecto 7. Correo normalizado. Pendiente vigente duplicada → 409; pendiente vencida se revoca y reemplaza atómicamente.

Ítem: `{invitacionId,email,roleIds,estado,creadaEn,expiraEn,aceptadaEn,revocadaEn,invitadaPor:{usuarioId,nombre},envios,ultimoEnvioEn,usuarioId,mensaje}`. Fechas ISO con zona, nulos explícitos; nunca token/hash. Estado `pendiente|aceptada|vencida|revocada`. Lista `{items,total,resumen:{pendientes,aceptadas,vencidas,revocadas,total}}`: total filtrado incluso página vacía; resumen de toda la junta; q literal por correo; limit 1–100, offset no negativo.

GET público: `{juntaNombre,correoEnmascarado,roles:string[],expiraEn}`. Aceptar cuerpo estricto `{dni,firstName,middleName?,lastName,secondLastName?,username,password}`; nombres separados hasta 150, usuario hasta 50, contraseña 12–128. Tras aceptar dirigir al login. Doble envío crea una cuenta; segundo intento devuelve 404 genérico.

Formato de errores habitual. Enlace inexistente, vencido, usado, revocado o junta inactiva → mismo 404 `INVITACION_INVALIDA`. Correo registrado `INVITACION_EMAIL_EXISTENTE` 409; pendiente vigente `INVITACION_PENDIENTE_EXISTENTE` 409; acción en final `INVITACION_NO_PENDIENTE` 409; username duplicado `USUARIO_EN_USO` 409; DNI duplicado o rol ya inactivo → 409 seguro sin titular. Público: GET 20/hora/IP y aceptación 10/hora/IP; siguiente devuelve 429. Todo no-store.

No guardar tokens en telemetría, logs ni auditoría del cliente. El enlace solo viaja por correo; no se incluye en respuestas administrativas. Conservar formularios al fallar y descartar datos al cambiar junta.

## Para qué (qué desbloquea)

La persona elige su contraseña; el administrador deja de transmitirla. La alta directa existente se conserva por decisión del responsable con QA.

## Impacto si se hace / riesgos

Actualizar permisos, nombres de acciones y formulario de DNI. Probar correo pendiente y reenvío, estados completos, teclado/foco y cambio de junta. El script 022 debe aplicarse en cada rama antes del código; hoy confirmado solo en development. Sin ello V56 impide arrancar.

## Impacto si no se hace

La pestaña mantiene demostración y no permite usar el nuevo flujo.

## Criterios de aceptación

- Crear, listar, reenviar, revocar y aceptar; login sin cambio obligatorio y sin iniciar sesión automáticamente.
- Negativas 400/401/403/404/409/429, cuenta ajena, rol inválido, token usado/vencido y doble envío.
- No mostrar token/hash, no perder edición ante errores, no mezclar juntas.
- Integración y QA pendientes del carril Frontend; Backend solo verifica localmente con PGlite.

## Referencias (archivos, V#, T#)

- `Backend/src/modules/invitaciones/`, `Backend/test/invitaciones-integration.test.ts`.
- SPEC I.invitaciones, V16, V56, V65, T37.
- [Solicitud original](../backend/2026-11-13T12-55-33-invitaciones-de-usuarios.md).
