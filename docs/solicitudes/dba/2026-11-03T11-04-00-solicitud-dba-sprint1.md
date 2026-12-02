- Fecha: 2026-11-03 11:04 (hora de modificación del archivo original)
- De: Backend
- Para: DBA
- Estado: rechazada
- Resolución: histórica — el DBA entregó un esquema distinto (31 tablas, ver `Backend/database/reference/`); el SQL adjunto no debe aplicarse al modelo vigente.
- SQL adjunto: `2026-11-03T10-46-00-001_security.sql` (en esta misma carpeta; el texto de abajo lo llama `proposals/001_security.sql`)

---

# Solicitud a DBA — seguridad y usuarios, sprint 1

Equipo, para avanzar con autenticación, autorización y administración de usuarios necesitamos estos cambios en la base. Les dejo la propuesta en `proposals/001_security.sql` para que la revisen y la incorporen a sus scripts versionados.

## Objetivo de los cambios

El sprint 1 requiere que una persona pueda iniciar sesión, mantenerla vigente, cerrarla, recuperar su contraseña y administrar únicamente lo autorizado en su junta. El esquema actual ya tiene usuarios, contraseñas protegidas, roles, permisos y membresías. Los cambios propuestos agregan el estado que necesita el backend para controlar el ciclo de vida de las sesiones y reforzar las asignaciones por junta.

Por ejemplo, validar la firma y el vencimiento de un JWT no permite saber por sí solo si el usuario ya cerró sesión. Tampoco una relación entre usuario, junta y rol expresa cuáles de los roles globales está permitido asignar dentro de esa junta. Necesitamos representar esas decisiones y consultarlas desde el servidor.

Esta propuesta respalda los flujos de inicio/cierre de sesión, expiración, recuperación y permisos que deben verificarse en QA. Los nombres de tablas y campos corresponden al contrato que ya implementamos y probamos localmente. Si proponen otra estructura que cubra los mismos casos, coordinemos el ajuste del SQL y del backend antes de aplicarla.

## 1. Roles y permisos por junta

Para este sprint proponemos mantener `roles`, `permisos` y `rol_permiso` como catálogos globales. Su modificación queda reservada al superadministrador. Los administradores de junta podrán asignar roles habilitados dentro de su propia junta, respetando los permisos que ellos tienen.

Para reforzarlo en la base, necesitamos `junta_roles_asignables(junta_id, rol_id)` y una FK compuesta desde `usuario_junta_rol`. Así una membresía no puede usar un rol que esa junta no tiene habilitado. El SQL conserva las combinaciones ya existentes; para nuevas juntas hace falta cargar la lista explícitamente. El backend comprobará además actor, junta activa, membresía activa y ausencia de elevación de privilegios.

**Para qué lo necesitamos:** al ser globales los roles, modificar los permisos de un rol compartido afecta a todas las juntas que lo utilizan. Por eso reservamos esa modificación al superadministrador y damos al administrador de junta la capacidad de asignar roles previamente habilitados, sin conceder permisos superiores a los suyos.

La tabla nueva expresa la lista permitida por organización; la FK la respalda incluso si otro proceso intenta insertar directamente una membresía. Por ejemplo, si el rol 3 solo está habilitado para la Junta A, una asignación de ese rol en la Junta B será rechazada por PostgreSQL. La FK comprueba esa relación; la autorización de la persona que realiza la operación sigue siendo responsabilidad del backend.

Sin esta tabla podríamos validar la lista solo en la API, pero esa regla no quedaría respaldada como integridad referencial en la base. Proponemos agregarla para que ambas capas trabajen con la misma lista explícita.

No estamos agregando roles personalizados por junta en esta entrega. Si los requieren, habrá que revisar la propiedad de cada rol y sus referencias antes de habilitar su edición por administradores de junta.

La baja de una membresía debe ser local a la junta. Desactivar la cuenta global o cambiar sus datos identificatorios corresponde al propio usuario o al superadministrador; una junta no debe afectar las demás membresías.

## 2. Sesiones y contraseñas

La cuenta del usuario es global, pero cada inicio de sesión necesita su propio estado. Proponemos separar sesiones, refresh y recuperación porque tienen ciclos de vida diferentes:

| Cambio | Para qué se necesita | Caso que resuelve |
| --- | --- | --- |
| `usuarios.debe_cambiar_password` | Registrar que la contraseña entregada al crear una cuenta es temporal. Los usuarios existentes conservan `false`; las cuentas nuevas usan `true`. | El backend permite completar el cambio, pero bloquea las operaciones administrativas hasta que el titular establezca una contraseña nueva. Ocultar botones en frontend no sería suficiente. |
| `usuarios.auth_version` + trigger | Vincular sesiones y recuperaciones a la versión vigente de las credenciales. El trigger incrementa la versión si cambian contraseña, estado global, condición de superadmin o requisito de cambio. | Una contraseña cambiada directamente por DBA también invalida los accesos y enlaces anteriores. La comprobación no depende de que el cambio haya pasado por nuestra API. |
| `auth_sesiones` | Registrar cada inicio de sesión, su usuario, versión de credenciales, último uso, vencimiento absoluto y revocación. | Logout puede invalidar inmediatamente esa sesión, aunque su JWT todavía no haya vencido. También permite aplicar límites de inactividad y cerrar todas las sesiones al cambiar la contraseña. |
| `auth_refresh_tokens` | Conservar el hash de cada refresh token y registrar cuándo fue consumido. Cada refresco sustituye el token anterior dentro de una transacción. | Si se vuelve a presentar un token que ya fue consumido, el backend detecta la reutilización y revoca la sesión. Guardar únicamente el último token impediría reconocer uno anterior como auténtico y ya utilizado. |
| `auth_recuperaciones` | Guardar el hash del token de recuperación, su usuario, versión de credenciales, vencimiento y fecha de uso. | El enlace permite cambiar la contraseña una sola vez, vence y deja de ser válido si las credenciales cambiaron después de emitirlo. Un token de sesión no debe servir también para recuperar la cuenta. |
| Índices únicos normalizados de usuario/correo | Hacer que la unicidad coincida con la búsqueda del login, que ignora mayúsculas y espacios externos. | Impide crear cuentas como `usuario` y ` USUARIO `, que el login trataría como la misma identidad. El índice también resuelve intentos de creación simultáneos que una comprobación previa en la API no puede evitar por sí sola. |

Las contraseñas se guardan como Argon2id; los tokens aleatorios se guardan como SHA-256. No se guardarán contraseñas ni tokens originales en bitácora. Las sesiones pertenecen al usuario global; la autorización por junta se consulta en cada operación.

Guardar el hash de un token permite comprobar el valor presentado sin conservar el token original en las tablas. Los índices por usuario, sesión y vencimiento permiten buscar los registros necesarios y ejecutar después la limpieza acordada, sin recorrer todas las sesiones o recuperaciones.

**Dependencia para integrar:** el backend ya utiliza estos campos y tablas. Hasta que la propuesta esté aplicada y verificada, los flujos completos se pueden ejecutar en la demo local aislada; la API configurada para Neon detecta que falta la estructura y detiene su inicio con un diagnóstico. No corresponde dar por aprobados los casos de QA de sesión y recuperación contra Neon antes de esa integración.

## 3. Semillas y acceso para desarrollar/probar

- Dos juntas activas, con sectores y datos diferenciados.
- Un superadministrador y usuarios con permisos de administración, lectura y sin permisos; al menos una cuenta con membresías en ambas juntas.
- Una cuenta inactiva, una membresía inactiva y una junta inactiva para pruebas negativas.
- Permisos del contrato: `usuarios.ver`, `usuarios.crear`, `usuarios.editar`, `usuarios.asignar_roles`, `roles.ver`. Confirmar códigos si ya tienen otros para acordar un único catálogo.
- Definir `rol_permiso` y `junta_roles_asignables` explícitamente para esas semillas. Evitar conceder permisos a todos los roles de forma automática.
- Datos sintéticos y contraseñas temporales; no copiar credenciales reales. Backend puede generar el hash Argon2id para las semillas.
- Rol de conexión de aplicación con permisos de datos/secuencias necesarios y sin privilegios DDL ni administración del proyecto.

**Para qué necesitamos estas semillas:** dos juntas permiten demostrar el aislamiento, intentando leer o modificar datos de la otra organización con una cuenta no autorizada. Los usuarios con diferentes permisos permiten verificar que poder consultar no equivale a poder crear, editar o asignar roles. Los casos inactivos prueban que un JWT existente no evita las comprobaciones de estado, y la cuenta compartida permite confirmar que una baja local no afecta su acceso a la otra junta.

Los códigos de permisos deben coincidir entre DBA, backend y QA: tener un rol asignado no habilita un endpoint si su catálogo no contiene el permiso que ese endpoint exige. La conexión con permisos de datos permite ejecutar los flujos; la administración del esquema queda en el circuito de DBA.

## 4. Aplicación y confirmación

1. Revisar duplicados normalizados de usuario/correo y resolverlos antes de aplicar los índices.
2. Revisar y aplicar la propuesta en `development`; confirmar después de sus comprobaciones.
3. Replicar en `qa` y cargar semillas separadas. Confirmar el identificador del cambio aplicado.
4. Compartir la lista de roles, permisos y asignaciones habilitadas, sin contraseñas en el repositorio.
5. Backend vuelve a ejecutar la introspección de Drizzle contra el esquema actualizado.

El agente no aplicó esta migración a Neon. La propuesta SQL y los flujos de seguridad ya se probaron en PostgreSQL embebido aislado; queda pendiente verificarlos con el esquema y los datos de prueba de Neon. Coordinar con Miguel el registro transversal de bitácora; el módulo de seguridad utiliza la tabla actual y registra sus cambios dentro de la misma transacción. Si falla la bitácora, también se revierte el cambio sensible para evitar operaciones sin trazabilidad.

También necesitamos acordar retención de sesiones/tokens vencidos. Los refresh consumidos deben conservarse hasta vencer la sesión para poder detectar reutilización; eliminarlos antes quitaría la evidencia que utiliza esa comprobación. La limpieza posterior evita que estas tablas crezcan indefinidamente.

Durante las pruebas encontramos que la introspección inicial de Drizzle desordenaba algunas FK compuestas e índices. Ya corregimos los artefactos locales contrastándolos con `pg_constraint` y `pg_index`. Por favor mantengan como referencia sus scripts SQL originales y compartan cualquier cambio de restricciones; la exportación de columnas por sí sola no representa todos esos detalles.
