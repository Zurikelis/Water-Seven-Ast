# Tablas para invitaciones de usuarios
- Fecha y hora (ISO completo): 2026-11-13T12:55:34-06:00
- De (área / persona): Frontend
- Para (área): DBA
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-15 — reemplazada por dba/2026-11-15T13-06-45-solicitud-unica-dba.md (punto 5; la pregunta 1 ya la responde el esquema).

> Acompaña a `backend/2026-11-13T12-55-33-invitaciones-de-usuarios.md`, donde están las reglas del flujo. Aquí solo se pide el esquema. El Frontend no escribe SQL ni aplica nada (RULES §2.3); lo siguiente es una **propuesta** para que el DBA la ajuste a sus convenciones.

## Qué se necesita

Dos tablas (nombres tentativos):

**`invitaciones`**
| Columna | Tipo | Notas |
|---|---|---|
| `invitacion_id` | `bigint` identity PK | |
| `junta_id` | FK → `juntas` | `NOT NULL` |
| `email` | `text` | Guardado en minúsculas y normalizado; tipo o índice insensible a mayúsculas |
| `token_hash` | `bytea`/`text` | SHA-256 del token, `UNIQUE`, `NOT NULL` (mismo criterio que `auth_recuperaciones`) |
| `estado` | `text` con `CHECK` | `pendiente` \| `aceptada` \| `revocada` (`vencida` se calcula con `expira_en`) |
| `mensaje` | `text` NULL | ≤ 300 caracteres |
| `creada_por` | FK → `usuarios` | quien invita |
| `creada_en` | `timestamptz` | default `now()` |
| `expira_en` | `timestamptz` | `CHECK (expira_en > creada_en)` |
| `envios` | `int` | default 1, `CHECK (envios BETWEEN 1 AND 6)` |
| `ultimo_envio_en` | `timestamptz` | |
| `aceptada_en` | `timestamptz` NULL | |
| `usuario_id` | FK → `usuarios` NULL | cuenta creada al aceptar |
| `revocada_en` / `revocada_por` | `timestamptz` / FK NULL | |

Restricciones sugeridas: índice único **parcial** `(junta_id, email) WHERE estado = 'pendiente'` (una pendiente por correo y junta); `CHECK` de coherencia entre `estado` y las fechas/columnas de aceptación o revocación; índices por `(junta_id, estado)` y `expira_en`.

**`invitaciones_roles`** (roles que recibirá la cuenta): `(invitacion_id, junta_id, rol_id)` con **FK compuesta** a `roles(junta_id, rol_id)` igual que `usuarios_roles`, para que un rol de otra junta no pueda entrar (V5/V10); `PK (invitacion_id, rol_id)`.

## Preguntas para el DBA

1. ¿`usuarios.email` es único globalmente (sin distinguir mayúsculas)? La regla de negocio es que un correo registrado **no** se puede invitar; conviene que lo garantice la base.
2. ¿Debe impedirse en la base que una invitación incluya el rol `superadmin` (trigger/CHECK), o basta con la validación del servidor? Se prefiere en ambos.
3. ¿Quién ejecuta la aceptación atómica (crear `usuarios` + `usuarios_roles` + cerrar la invitación)? Se propone que lo haga Backend en una transacción; si prefieres una función `sp_invitacion_aceptar`, indícalo.
4. Retención: ¿cuánto tiempo se conservan las invitaciones vencidas/revocadas? (Sugerencia: indefinido mientras no haya política de purga, sin borrado físico, RULES §7.4.)
5. Los triggers que invalidan credenciales por cambios externos (V12) ¿deben considerar esta tabla? Probablemente no, pero se pregunta por completitud.

## Para qué (qué desbloquea)

El flujo de invitación por correo (Backend) y las pantallas de Frontend: pestaña «Invitaciones» y página pública `/invitacion/:token`.

## Impacto si se hace / riesgos

Dos tablas nuevas y su referencia en `Backend/database/reference/`; Backend regenera `generated-development`. Riesgo bajo: no modifica tablas existentes. Hay un dato personal nuevo (correo de quien aún no tiene cuenta): se trata como el de `auth_recuperaciones`.

## Impacto si no se hace

El Frontend queda con datos de demostración y el alta de usuarios sigue siendo directa, con contraseña temporal entregada por el administrador.

## Criterios de aceptación

- Esquema aplicado por el DBA en development/qa y reflejado en la referencia; reconstruye en PostgreSQL embebido (V10/V11).
- Pruebas SQL: segunda invitación pendiente al mismo correo y junta falla; rol de otra junta falla; `token_hash` duplicado falla; fechas incoherentes fallan.

## Referencias

SPEC V5, V6, V10, V11, V12, V24; `Backend/src/db/generated-development/schema.ts` (`auth_recuperaciones`, `usuarios_roles`); solicitud a Backend `backend/2026-11-13T12-55-33-invitaciones-de-usuarios.md`.
