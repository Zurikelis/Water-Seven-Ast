# Almacenamiento para la foto de perfil de usuario
- Fecha y hora (ISO completo): 2026-11-13T12:48:41-06:00
- De (área / persona): Frontend
- Para (área): DBA
- Urgencia: baja
- Estado: atendida
- Resolución: 2026-11-15 — reemplazada por dba/2026-11-15T13-06-45-solicitud-unica-dba.md (punto 6). 2026-11-16: Backend implementado localmente con almacenamiento en memoria y contrato frontend/2026-11-16T01-45-50-contrato-foto-perfil.md; se conserva esta sustitución. Script 021 confirmado en development/qa; production y configuración AWS_* por servicio en Render pendientes de responsables.

## Qué se necesita

Un lugar donde guardar **una imagen de perfil por cuenta de usuario** (avatar que hoy se reemplaza por las iniciales en `/mi-perfil`, en el menú del usuario y en la tabla de Usuarios). Hoy `usuarios` no tiene ninguna columna ni tabla para esto; las únicas columnas de imagen del esquema vigente son `reclamos.foto` y `mantenimientos.foto` (`bytea`), que no sirven para el perfil.

Se pide al DBA que **decida y proponga** una de estas opciones (el Frontend no tiene preferencia fuerte; la recomendación es la A):

| Opción | Descripción | A favor | En contra |
|---|---|---|---|
| **A (recomendada)** | Almacenamiento de objetos (bucket privado, p. ej. el de Neon/proveedor que el equipo ya use o equivalente) y en BD solo la **referencia**: `usuarios.foto_clave` (texto, ruta/clave del objeto), `usuarios.foto_tipo` (MIME) y `usuarios.foto_actualizada_en` (timestamptz). | La BD no crece con binarios; entrega con URL firmada y caché; backups más baratos. | Requiere un servicio externo y credenciales (se tramita aparte, RULES §2.2). |
| **B** | Tabla `usuarios_fotos(usuario_id PK/FK, imagen bytea, tipo text, actualizada_en timestamptz)`, separada de `usuarios` para que las consultas del listado no arrastren los bytes. | Sin servicio externo; coherente con `reclamos.foto`. | Crece la BD y los respaldos; sirve las imágenes a través de la API. |

## Reglas que el Frontend asume (a confirmar)

- Una sola foto por cuenta (la cuenta es global; no depende de la junta).
- **Tipos permitidos:** JPEG, PNG y WebP. **Tamaño máximo:** 2 MB. El Frontend redimensiona a 512×512 antes de enviar, pero el servidor valida tipo, tamaño y firma del archivo (no se confía en el cliente).
- Solo la propia persona cambia o quita su foto; el superadmin puede quitarla. La foto **no se incluye** en el listado de usuarios: se pide por separado o llega como URL.
- Quitar la foto la elimina o la deja sin referencia (decisión del DBA); sin foto el Frontend muestra las iniciales, como hoy.
- Cambios en la foto se auditan (actor, cuenta, acción), sin guardar el contenido de la imagen.
- Una cuenta inactiva no obtiene su foto de otras juntas distintas a las que comparte con quien consulta (V4).

## Para qué (qué desbloquea)

Avatar real en perfil, menú de usuario y listado de Usuarios. Después de la decisión del DBA, Backend expondrá, por ejemplo, `PUT/DELETE /auth/me/foto` y `GET /usuarios/:usuarioId/foto` (se pedirá en una solicitud a Backend con el contrato final).

## Impacto si se hace / riesgos

- Opción A: nueva dependencia externa, credenciales y política de acceso (privado + URL firmada). Riesgo de imágenes huérfanas si falla el borrado: conviene una limpieza periódica.
- Opción B: riesgo de crecimiento y de lecturas lentas si se sirve sin caché.
- En ambos casos hay datos personales (imagen de una persona): definir retención al desactivar la cuenta.
- No se aplica nada contra Neon desde Frontend ni desde la IA (RULES §2.3); el DBA revisa y aplica.

## Impacto si no se hace

El perfil sigue mostrando solo las iniciales; no se pierde funcionalidad existente.

## Criterios de aceptación

- Esquema (columnas o tabla) entregado por el DBA y reflejado en `Backend/database/reference/`.
- Definidos tipos, tamaño máximo, retención y política de borrado.
- Pruebas negativas acordadas: cuenta ajena no puede cambiar la foto; archivo de tipo o tamaño no permitido se rechaza; consulta entre juntas sin relación no entrega la foto.

## Referencias

`Frontend/src/pages/mi-perfil.tsx`, `Frontend/src/components/nav-user.tsx`, `Frontend/src/pages/usuarios.tsx`; `Backend/src/db/generated-development/schema.ts` (`reclamos.foto`, `mantenimientos.foto`); SPEC V4, V7, V24; RULES §6.6 y §7.
