# Invitaciones de usuarios a una junta
- Fecha y hora (ISO completo): 2026-11-13T12:55:33-06:00
- De (área / persona): Frontend
- Para (área): Backend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-16 — API implementada localmente con contrato final en frontend/2026-11-16T01-28-43-contrato-invitaciones.md; cambia permisos, acciones, DNI y correo después del commit por decisión del responsable. Integración Frontend y QA pendientes; 022 requerido antes del código en cada rama.

> Va junto con la solicitud al DBA `dba/2026-11-13T12-55-34-tabla-invitaciones.md` (esquema). Backend no puede implementar nada de esto hasta que el DBA entregue la tabla.

## Qué se necesita

Reemplazar el alta directa («Nuevo usuario», en la que el administrador escribe la contraseña de otra persona) por un **flujo de invitación**: el administrador de la junta invita por correo; la persona abre el enlace, completa sus datos y **elige su propia contraseña**. El administrador nunca conoce ni transmite una contraseña.

### Reglas del flujo (propuestas)

1. Invita quien tenga `usuarios.crear` **y** `usuarios.asignar_roles` en esa junta (los mismos permisos que hoy exige «Nuevo usuario»; no se crea un slug nuevo). Superadmin puede invitar a cualquier junta.
2. La invitación fija el **correo** y los **roles** (activos de esa junta; nunca `superadmin`; el admin no se invita a sí mismo con más acceso, V5). Opcionales: `mensaje` (≤ 300 caracteres) y `diasVigencia` (1–30, por defecto 7).
3. El correo **no puede pertenecer a una cuenta existente** (las cuentas no se trasladan entre juntas, V5/V24): responder `409` con causa legible. No puede haber dos invitaciones **pendientes** para el mismo correo y junta (`409`).
4. El token es aleatorio de ≥ 256 bits, se envía solo por correo en el enlace `{AUTH_FRONTEND_URL}/invitacion/{token}` y **se guarda como SHA-256**; un solo uso; vence. Nunca aparece en respuestas de lectura, logs ni auditoría (V1, V6, V7).
5. Aceptar crea la cuenta (nombres separados, usuario, contraseña 12–128 con la política vigente), le asigna los roles de la invitación y marca la invitación `aceptada`, **todo en una transacción**; el cambio inicial de contraseña **no** es obligatorio porque la persona la eligió (`debe_cambiar_password = false`). Si algo falla se revierte todo.
6. Estados: `pendiente`, `aceptada`, `vencida`, `revocada`. `vencida` puede calcularse por fecha al leer (no hace falta un proceso).
7. **Reenviar** genera un token nuevo, invalida el anterior, renueva el vencimiento y vuelve a enviar el correo (límite sugerido: 5 reenvíos por invitación). **Revocar** deja la invitación inutilizable; solo aplica a `pendiente`.
8. Seguridad: respuestas públicas genéricas (un token inexistente, vencido, usado o revocado responde igual: `404`/`410` sin distinguir); límites de tasa en `GET`/`POST /invitaciones/:token` y en el envío de correos; mutaciones por cookie validan `Origin` (V9); `no-store`. Sin registro público (V16).
9. Auditoría en la misma transacción (V7): `CREAR_INVITACION`, `REENVIAR_INVITACION`, `REVOCAR_INVITACION`, `ACEPTAR_INVITACION` con actor, junta, ID y correo enmascarado; sin token ni contraseña.

### Rutas

| Método y ruta | Acceso | Descripción |
|---|---|---|
| `GET /juntas/:juntaId/invitaciones?estado&q&limit&offset&orden&dir` | permiso de administrar usuarios de la junta | Lista paginada. Respuesta `{ items, total, resumen }` |
| `POST /juntas/:juntaId/invitaciones` | idem + `usuarios.asignar_roles` | Cuerpo `{ email, roleIds: number[], mensaje?, diasVigencia? }` → `201` con el ítem |
| `POST /juntas/:juntaId/invitaciones/:invitacionId/reenviar` | idem | Rota el token y reenvía; `409` si no está `pendiente` |
| `POST /juntas/:juntaId/invitaciones/:invitacionId/revocar` | idem | `409` si no está `pendiente` |
| `GET /invitaciones/:token` | **pública** (token) | Datos mínimos para la pantalla de aceptación: `{ juntaNombre, correoEnmascarado, roles: string[], expiraEn }` |
| `POST /invitaciones/:token/aceptar` | **pública** (token) | Cuerpo `{ firstName, middleName?, lastName, secondLastName?, username, password }` → crea la cuenta; **no** abre sesión: la persona entra por `/login` |

**Ítem de lista:** `{ invitacionId, email, roleIds, estado, creadaEn, expiraEn, aceptadaEn|null, revocadaEn|null, invitadaPor: { usuarioId, nombre }, envios, ultimoEnvioEn|null, usuarioId|null }` (`usuarioId` es la cuenta creada al aceptar).

**`resumen`** (sobre todas las invitaciones de la junta, sin depender de filtros ni paginación): `{ pendientes, aceptadas, vencidas, revocadas, total }`. `estado` filtra por uno; `q` busca por correo; orden por `creadaEn` descendente por defecto, con `orden` = `email` | `creadaEn` | `expiraEn` | `estado`.

Errores en el formato vigente `{error:{code,message,details?}}`. Códigos que el Frontend mostrará: `INVITACION_EMAIL_EXISTENTE` (409), `INVITACION_PENDIENTE_EXISTENTE` (409), `INVITACION_NO_PENDIENTE` (409), `INVITACION_INVALIDA` (404/410, genérico), `USERNAME_EN_USO` (409).

### Correo

Plantilla en español con nombre de la junta, quién invita, vigencia y el enlace; sin la contraseña de nadie. En development, sin SMTP, se escribe en `Backend/.local/mail/` como ya ocurre con la recuperación.

## Para qué (qué desbloquea)

Frontend ya tiene la pestaña **Invitaciones** en `/usuarios` (con datos de demostración solo en desarrollo) y quitó el botón «Nuevo usuario». Con estas rutas se conecta a la API real y se construye la pantalla pública `/invitacion/:token`.

## Impacto si se hace / riesgos

- Elimina el manejo de contraseñas ajenas por parte de administradores.
- Riesgos: enlace reenviado o filtrado (mitigado por uso único, vencimiento y hash), abuso de envíos (límites de tasa) y enumeración de correos (respuestas genéricas en las rutas públicas).
- **`POST /juntas/:juntaId/usuarios` (alta directa) no se elimina en esta solicitud:** Backend decide con QA si se conserva solo para superadmin o se retira cuando el flujo nuevo esté aceptado. Los E2E actuales de «Nuevo usuario» (`security.spec.ts`) dependen de él y se ajustan con QA.

## Impacto si no se hace

La pestaña queda con datos de demostración y los usuarios nuevos solo pueden crearse por el flujo anterior (alta administrativa con contraseña temporal).

## Criterios de aceptación

- Invitar con correo nuevo y roles válidos crea una invitación `pendiente` y deja el correo en `.local/mail/`; el token no aparece en ninguna respuesta de lectura ni en logs.
- Aceptar crea la cuenta con los roles indicados, la invitación pasa a `aceptada` y la persona entra sin cambio de contraseña obligatorio; reutilizar el enlace falla.
- Un enlace vencido, revocado o inventado responde igual; reenviar invalida el enlace anterior.
- Pruebas negativas: sin permiso, otra junta, rol de otra junta, rol `superadmin`, correo ya registrado, invitación pendiente duplicada, doble envío del formulario (idempotencia: una sola cuenta), límites de tasa y rollback si falla el correo o la auditoría.
- Aislamiento: ninguna lectura devuelve invitaciones de otra junta.

## Referencias

SPEC V1, V4, V5, V6, V7, V8, V9, V16, V24; `docs/GUIA_TECNICA.md` (registro público pendiente de decidir invitación); RULES §6; solicitud al DBA `dba/2026-11-13T12-55-34-tabla-invitaciones.md`.
