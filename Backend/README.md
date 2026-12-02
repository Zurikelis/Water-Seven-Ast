# Backend de Water 7 — guía de archivos para QA

Guía del Backend local revisada el **23 de noviembre de 2026**. Cada archivo tiene tres líneas: propósito, responsabilidad y utilidad para QA. Los nombres de archivo enlazan al archivo correspondiente.

## Inicio y comprobación

- API: Node.js 24, TypeScript y Fastify; validación Zod y PostgreSQL con pg/Drizzle.
- Desde la raíz: `npm --prefix Backend run dev` inicia el servidor con la configuración local existente.
- Swagger: `http://localhost:3000/docs/`; OpenAPI: `http://localhost:3000/docs/json`. Adaptar host, puerto y `API_PREFIX` al entorno; `/health` permanece en la raíz.
- Comprobaciones locales: `npm --prefix Backend run typecheck`, `npm --prefix Backend test` y `npm --prefix Backend run build`. En PowerShell se puede usar `npm.cmd`.
- Vitest utiliza bases desechables. La suite de concurrencia real requiere `TEST_DATABASE_URL` apuntando al servidor local permitido; sin esa variable queda omitida.

La existencia de un archivo o una suite no acredita aprobación QA ni despliegue en otro entorno. Esta actualización documenta archivos; no ejecuta los comandos anteriores. El historial está en la [bitácora](../docs/BITACORA.md) y los contratos del producto en [SPEC.md](../SPEC.md).

## Cómo seguir una petición

`server.ts` inicia el proceso → `app.ts` construye Fastify → las rutas validan y autorizan → los servicios aplican reglas → los repositorios consultan PostgreSQL. Algunas consultas van directamente de ruta a repositorio. La auditoría de cambios comparte la transacción de negocio; errores y esquemas mantienen el contrato público.

Para reportar un defecto: indicar entorno y versión (`/health`), ruta y método HTTP, rol y junta utilizados, pasos, resultado esperado y obtenido. Se puede citar el archivo de ruta, esquema o prueba relacionado, evitando contraseñas, tokens y datos personales.

## Alcance del inventario

Incluye código, pruebas, utilidades, configuración y referencias generadas. Se excluyen dependencias instaladas (`node_modules/`), compilados (`dist/`), cobertura, logs y datos locales de ejecución (`.local/`). Los archivos privados `.env` y sus respaldos quedan fuera: no se leyó ni se reproduce su contenido. `.env.example` sí se documenta como plantilla.

La referencia activa es `src/db/generated-development/` con `database/reference/development-behavior.sql`; `src/db/generated/` es histórica. El calendario vigente está en `distribucion.*`; `calendario.*` conserva el contrato semanal anterior. Las nuevas tareas de conciliaciones no se presentan como implementadas: el módulo financiero existente y los artefactos 027 son piezas diferentes.

## Índice

- [Configuración y guía](#configuración-y-guía)
- [Arranque, soporte HTTP y auditoría](#arranque-soporte-http-y-auditoría)
- [Seguridad](#seguridad)
- [Módulos de negocio](#módulos-de-negocio)
- [Referencias de base de datos](#referencias-de-base-de-datos)
- [Scripts y utilidades](#scripts-y-utilidades)
- [Pruebas y sus datos de apoyo](#pruebas-y-sus-datos-de-apoyo)

Inventario: **278 archivos**, tres líneas por archivo. Las rutas son relativas a `Backend/`.

## Configuración y guía

### [.env.example](.env.example)

- Plantilla de variables para API, autenticación, correo y almacenamiento.
- Documenta nombres y ejemplos, sin representar la configuración privada efectiva.
- Sirve para preparar el entorno junto con la guía técnica y el responsable del despliegue.

### [.gitignore](.gitignore)

- Define qué archivos locales excluye Git en Backend.
- Ignora dependencias, compilados, logs, entornos y datos de demo.
- Ayuda a evitar que una entrega incluya secretos o resultados locales.

### [README.md](README.md)

- Guía de entrada y catálogo de archivos del Backend para QA.
- Explica estructura, responsabilidades y comandos de comprobación.
- Permite localizar código, contratos y pruebas al reportar un defecto.

### [drizzle.config.ts](drizzle.config.ts)

- Configura la introspección PostgreSQL de Drizzle sobre el esquema public.
- Restringe db:pull a development y escribe la referencia local generada.
- Documenta la estructura DBA; no autoriza aplicar migraciones en Neon.

### [package-lock.json](package-lock.json)

- Registra las versiones resueltas y la integridad de las dependencias.
- Permite reproducir la instalación definida por package.json mediante npm ci.
- Ayuda a comparar entornos cuando una incidencia depende de versiones instaladas.

### [package.json](package.json)

- Declara versión, dependencias y comandos npm del Backend.
- Separa desarrollo, compilación, pruebas e inspección de esquema.
- Es la referencia para identificar comandos disponibles y versión del paquete.

### [tsconfig.json](tsconfig.json)

- Configura TypeScript estricto para src con NodeNext y ES2023.
- Genera JavaScript y mapas de código en dist.
- Permite localizar diferencias entre desarrollo y compilación.

### [tsconfig.tools.json](tsconfig.tools.json)

- Amplía TypeScript a scripts, pruebas y configuraciones además de src.
- Se usa en typecheck sin generar archivos de salida.
- Detecta incompatibilidades que una compilación limitada a src dejaría fuera.

### [vitest.config.ts](vitest.config.ts)

- Configura las suites test/**/*.test.ts para Vitest en Node.
- Registra la preparación global de integración y los tiempos máximos.
- Es la referencia para descubrir pruebas y entender sus condiciones de ejecución.

## Arranque, soporte HTTP y auditoría

### [src/app.ts](src/app.ts)

- Construye Fastify con seguridad, correo y almacenamiento inyectables.
- Registra validación, errores, CORS, OpenAPI, módulos y Frontend opcional.
- Permite revisar qué componentes se montan en el servidor y en las pruebas.

### [src/audit/cambios.ts](src/audit/cambios.ts)

- Calcula diferencias entre valores anteriores y posteriores.
- Usa campos permitidos y normaliza dinero sin copiar objetos completos.
- Permite verificar el detalle antes/después y la exclusión de datos sensibles.

### [src/audit/write-audit.ts](src/audit/write-audit.ts)

- Escribe eventos con actor, junta, acción, recurso y detalle permitido.
- Utiliza la conexión transaccional recibida de la operación.
- Es la referencia para comprobar que cambio y bitácora se confirmen o reviertan juntos.

### [src/config/env.ts](src/config/env.ts)

- Valida y normaliza variables de la aplicación con Zod.
- Resuelve puerto, CORS, límites, prefijo, proxy y almacenamiento opcional.
- Ayuda a reproducir errores de configuración sin compartir valores privados.

### [src/db/client.ts](src/db/client.ts)

- Crea el pool PostgreSQL y el cliente Drizzle.
- Importa el modelo de generated-development para los consumidores de este cliente.
- Permite ubicar el esquema y la configuración de conexiones utilizados.

### [src/errors/app-error.ts](src/errors/app-error.ts)

- Define AppError y los códigos de error con su estado HTTP.
- Comparte la representación de fallos de negocio entre módulos.
- Sirve para comparar códigos y estados esperados al reportar una respuesta.

### [src/errors/duplicados.ts](src/errors/duplicados.ts)

- Traduce restricciones únicas conocidas a conflictos seguros.
- Asocia restricciones autorizadas con mensajes y campos permitidos.
- Ayuda a verificar respuestas 409 sin exponer SQL o detalles privados.

### [src/errors/error-handler.ts](src/errors/error-handler.ts)

- Convierte errores y validaciones al formato público de la API.
- Maneja rutas inexistentes y fallos inesperados según la configuración.
- Permite comprobar mensajes uniformes y ausencia de filtraciones internas.

### [src/errors/error-schema.ts](src/errors/error-schema.ts)

- Define con Zod la estructura pública de los errores.
- Comparte error.code, error.message y detalles opcionales.
- Sirve para contrastar respuestas reales con pruebas y OpenAPI.

### [src/plugins/cors.ts](src/plugins/cors.ts)

- Configura orígenes permitidos y cabeceras CORS.
- Incluye credenciales, preflight y cabeceras usadas por idempotencia.
- Permite investigar bloqueos del navegador y orígenes rechazados.

### [src/plugins/frontend.ts](src/plugins/frontend.ts)

- Sirve opcionalmente el Frontend compilado desde Fastify.
- Controla navegación SPA, caché y rutas reservadas de API.
- Ayuda a reproducir errores de navegación directa y archivos estáticos.

### [src/plugins/openapi.ts](src/plugins/openapi.ts)

- Registra Swagger y transforma esquemas Zod a OpenAPI.
- Publica <API_PREFIX>/docs y <API_PREFIX>/docs/json.
- Permite revisar el contrato HTTP generado y su prefijo.

### [src/routes/health.ts](src/routes/health.ts)

- Expone GET /health con estado, versión y commit disponible.
- Responde sin consultar la base ni comprobar recorridos de negocio.
- Permite verificar que el proceso responde e identificar la versión probada.

### [src/server.ts](src/server.ts)

- Arranca el servidor con la configuración y seguridad del entorno.
- Programa purgas y cierra conexiones al detener el proceso.
- Ayuda a investigar fallos de inicio, puerto ocupado y cierre de recursos.

### [src/version.ts](src/version.ts)

- Obtiene la versión de package.json y el commit disponible de Render.
- Publica los valores utilizados por el endpoint de salud.
- Permite identificar la versión desplegada sin consultar datos de negocio.

## Seguridad

### [src/security/crypto.ts](src/security/crypto.ts)

- Implementa hash de contraseñas y generación o verificación de tokens.
- Encapsula la criptografía de autenticación y recuperación.
- Ayuda a ubicar problemas de compatibilidad de contraseñas o tokens.

### [src/security/dni.ts](src/security/dni.ts)

- Enmascara el DNI antes de publicarlo en respuestas.
- Comparte la presentación protegida entre distintos módulos.
- Permite revisar que listados y consultas no revelen el documento completo.

### [src/security/policy.ts](src/security/policy.ts)

- Define el catálogo de permisos administrativos y operativos conocidos.
- Los permisos efectivos se resuelven en base y no por nombre del rol.
- Sirve para revisar códigos inexistentes y accesos esperados.

### [src/security/repository.ts](src/security/repository.ts)

- Centraliza SQL de usuarios, sesiones, roles y autorización.
- Proporciona transacciones y proyecciones públicas de cuentas.
- Es la referencia de persistencia para aislamiento, revocación y cambios atómicos.

### [src/security/role-code.ts](src/security/role-code.ts)

- Deriva códigos internos de roles y reconoce códigos protegidos.
- Evita depender de un código enviado libremente por el cliente.
- Ayuda a probar nombres repetidos y códigos reservados por junta.

### [src/security/role-management.ts](src/security/role-management.ts)

- Aplica restricciones al administrar roles y permisos.
- Comprueba roles protegidos, mínimos y límites de asignación del actor.
- Permite investigar escalada de privilegios y cambios sobre roles propios.

### [src/security/routes.ts](src/security/routes.ts)

- Publica autenticación, perfil, usuarios, roles y permisos.
- Conecta módulos integrados, cookies, límites y servicio de seguridad.
- Permite localizar el montaje real de rutas y sus restricciones HTTP.

### [src/security/runtime.ts](src/security/runtime.ts)

- Construye la seguridad real con configuración validada y PostgreSQL.
- Comprueba el esquema y configura tokens, cookies y recuperación por correo.
- Ayuda a investigar fallos de arranque, HTTPS o SMTP sin revelar credenciales.

### [src/security/schema-readiness.ts](src/security/schema-readiness.ts)

- Inspecciona esquema y catálogo requeridos por seguridad.
- Devuelve faltantes para impedir un arranque con una base incompatible.
- Permite distinguir un problema del esquema DBA de un fallo de login.

### [src/security/service.ts](src/security/service.ts)

- Implementa sesiones, recuperación y administración de cuentas y roles.
- Revalida identidad, estado y permisos y coordina cambios transaccionales.
- Es la referencia principal de reglas de autenticación y acceso por junta.

## Módulos de negocio

### bitacora

#### [src/modules/bitacora/bitacora.repository.ts](src/modules/bitacora/bitacora.repository.ts)

- Implementa el acceso a datos de eventos auditados, filtros, actor, junta y resumen de actividad.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/bitacora/bitacora.schema.ts](src/modules/bitacora/bitacora.schema.ts)

- Define esquemas y tipos del contrato de eventos auditados, filtros, actor, junta y resumen de actividad.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

### cobros

#### [src/modules/cobros/cobros.routes.ts](src/modules/cobros/cobros.routes.ts)

- Expone los endpoints HTTP de consultas de morosidad e historial de suspensiones.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/cobros/cobros.schema.ts](src/modules/cobros/cobros.schema.ts)

- Define esquemas y tipos del contrato de consultas de morosidad e historial de suspensiones.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/cobros/morosos.repository.ts](src/modules/cobros/morosos.repository.ts)

- Implementa el acceso a datos de reporte de morosos con filtros y resumen por junta.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/cobros/suspensiones.repository.ts](src/modules/cobros/suspensiones.repository.ts)

- Implementa el acceso a datos de historial de suspensiones y reconexiones de una junta.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

### conciliaciones

Módulo sobre el SQL 027/028 del DBA (PR #50 lecturas, #51 generación). Reglas V69–V73; rutas y códigos en `docs/GUIA_TECNICA.md` § Conciliaciones.

#### [src/modules/conciliaciones/conciliaciones.contrato.ts](src/modules/conciliaciones/conciliaciones.contrato.ts)

- Define el puerto `ObtenerCabecera` que conecta la generación con la lectura de la cabecera.
- Evita que la generación importe el repositorio de lecturas directamente.
- Sirve para sustituir el lector en pruebas de generación y verificar la integración real aparte.

#### [src/modules/conciliaciones/conciliaciones.errores.ts](src/modules/conciliaciones/conciliaciones.errores.ts)

- Traduce los códigos CO001–CO013 del SQL a errores HTTP seguros con mensaje propio.
- Deja pasar a `details` solo `vigenteId`, `pagoIds` y `motivo` con formato validado; nunca el texto interno del SQL.
- Es el primer lugar a revisar cuando una generación responde 400/404/409 inesperado.

#### [src/modules/conciliaciones/conciliaciones.generacion.repository.ts](src/modules/conciliaciones/conciliaciones.generacion.repository.ts)

- Invoca `fn_generar_conciliacion` (9 parámetros) con saldos reales en jsonb, `reemplazaId` y la clave de idempotencia.
- Devuelve el id generado y si la petición era repetida, sin convertir el bigint a Number.
- Permite reproducir una generación con los mismos argumentos que envía la API.

#### [src/modules/conciliaciones/conciliaciones.generacion.routes.ts](src/modules/conciliaciones/conciliaciones.generacion.routes.ts)

- Expone `POST /juntas/:juntaId/conciliaciones` (finanzas.editar, superadmin 403).
- Exige `Idempotency-Key`, audita `CREAR_CONCILIACION` en la misma transacción y responde 201 o 200 con `Idempotent-Replayed`.
- Permite seguir el camino completo de una generación: autorización, SQL, auditoría y cabecera.

#### [src/modules/conciliaciones/conciliaciones.guard.ts](src/modules/conciliaciones/conciliaciones.guard.ts)

- Construye las rutas protegidas del módulo con params de ID bigint en texto y UUID obligatorio en POST.
- Abre lecturas en REPEATABLE READ con un reintento ante 40001 y escrituras con `lock_timeout`.
- Ayuda a diagnosticar 401/403, conflictos reintentables y respuestas inconsistentes entre consultas.

#### [src/modules/conciliaciones/conciliaciones.lecturas.repository.ts](src/modules/conciliaciones/conciliaciones.lecturas.repository.ts)

- Implementa historial con filtros, total y resumen de la junta, cabecera con cuentas y detalle paginado por línea.
- Filtra por `junta_id` en cada consulta; conciliación ajena o inexistente → 404.
- Permite rastrear estados vigente, desactualizada y reemplazada y el auxiliar de bancos.

#### [src/modules/conciliaciones/conciliaciones.lecturas.routes.ts](src/modules/conciliaciones/conciliaciones.lecturas.routes.ts)

- Expone historial, previa, reportes, cabecera y detalle (finanzas.ver).
- Valida query y respuesta con los esquemas compartidos.
- Permite localizar qué repositorio atiende cada lectura.

#### [src/modules/conciliaciones/conciliaciones.previa.repository.ts](src/modules/conciliaciones/conciliaciones.previa.repository.ts)

- Lee `fn_conciliacion_previa` y `fn_conciliacion_problemas` para el asistente, con origen cuenta o banco.
- Entrega pagos por verificar, problemas que bloquean o avisan y la versión reemplazable; la caja llega con banco null (B63).
- Sirve para comparar lo que ve el asistente con lo que revalida la generación.

#### [src/modules/conciliaciones/conciliaciones.reportes.repository.ts](src/modules/conciliaciones/conciliaciones.reportes.repository.ts)

- Arma la serie de 12 meses, categorías, indicadores y cuentas al cierre desde las vistas 028.
- Devuelve null con causa cuando falta cobertura o dato verificable; nunca cero inferido.
- Ayuda a explicar por qué un indicador sale «No disponible».

#### [src/modules/conciliaciones/conciliaciones.schema.ts](src/modules/conciliaciones/conciliaciones.schema.ts)

- Define los esquemas Zod de entrada y salida: dinero texto, fechas civiles e IDs bigint texto.
- Es el contrato que replica Frontend en `src/lib/modulos/contratos-conciliaciones.ts`.
- Sirve para comprobar compatibilidad con Frontend antes de cambiar un campo.

#### [src/modules/conciliaciones/index.ts](src/modules/conciliaciones/index.ts)

- Registra las rutas de generación y de lectura bajo el prefijo de la API.
- Conecta el lector real de cabecera con la generación.
- Permite confirmar que el módulo está montado en `security/routes.ts`.

### correo

#### [src/modules/correo/plantillas.ts](src/modules/correo/plantillas.ts)

- Genera HTML y texto de aprobación de junta, recuperación e invitación (diseño de referencia en docs/plantillas-correo/).
- Escapa valores dinámicos e incorpora enlaces del flujo correspondiente.
- Permite revisar el contenido del correo separado del transporte SMTP.

### dashboard

#### [src/modules/dashboard/dashboard.repository.ts](src/modules/dashboard/dashboard.repository.ts)

- Implementa el acceso a datos de indicadores mensuales, pagos por día y principales morosos.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/dashboard/dashboard.routes.ts](src/modules/dashboard/dashboard.routes.ts)

- Expone los endpoints HTTP de indicadores mensuales, pagos por día y principales morosos.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/dashboard/dashboard.schema.ts](src/modules/dashboard/dashboard.schema.ts)

- Define esquemas y tipos del contrato de indicadores mensuales, pagos por día y principales morosos.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

### finanzas

#### [src/modules/finanzas/finanzas.repository.ts](src/modules/finanzas/finanzas.repository.ts)

- Implementa el acceso a datos de cuentas, categorías, mapeos, movimientos, saldos e informes financieros.
- Consulta saldos e informes y persiste operaciones financieras con importes calculados en SQL.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/finanzas/finanzas.routes.ts](src/modules/finanzas/finanzas.routes.ts)

- Expone los endpoints HTTP de cuentas, categorías, mapeos, movimientos, saldos e informes financieros.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/finanzas/finanzas.schema.ts](src/modules/finanzas/finanzas.schema.ts)

- Define esquemas y tipos del contrato de cuentas, categorías, mapeos, movimientos, saldos e informes financieros.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/finanzas/finanzas.service.ts](src/modules/finanzas/finanzas.service.ts)

- Aplica reglas de negocio de cuentas, categorías, mapeos, movimientos, saldos e informes financieros.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

#### [src/modules/finanzas/index.ts](src/modules/finanzas/index.ts)

- Reexporta componentes e interfaces del módulo finanzas.
- Facilita importar el módulo desde un punto común sin repetir rutas internas.
- No atiende peticiones por sí solo; la ejecución depende del registro de rutas.

### foto-perfil

#### [src/modules/foto-perfil/almacenamiento.ts](src/modules/foto-perfil/almacenamiento.ts)

- Define almacenamiento de fotografías e implementación S3.
- Permite guardar, eliminar y firmar enlaces temporales de objetos privados.
- Ayuda a diferenciar fallos del bucket de errores de autorización de API.

#### [src/modules/foto-perfil/foto-perfil.routes.ts](src/modules/foto-perfil/foto-perfil.routes.ts)

- Registra consulta, carga y eliminación de fotos de perfil.
- Gestiona contenido binario y delega las operaciones al servicio.
- Permite revisar límites y acceso al perfil propio o ajeno.

#### [src/modules/foto-perfil/foto-perfil.service.ts](src/modules/foto-perfil/foto-perfil.service.ts)

- Coordina permisos y persistencia de la foto del usuario.
- Integra auditoría, almacenamiento y compensación ante errores.
- Ayuda a probar reemplazos, rollback y limpieza posterior al commit.

### invitaciones

#### [src/modules/invitaciones/invitaciones.mailer.ts](src/modules/invitaciones/invitaciones.mailer.ts)

- Envía la invitación en HTML y texto con la plantilla común; en desarrollo sin SMTP guarda ambos en .local/mail/.
- Utiliza la configuración del entorno y el enlace de aceptación.
- Permite investigar entrega y destino del enlace sin publicar tokens.

#### [src/modules/invitaciones/invitaciones.repository.ts](src/modules/invitaciones/invitaciones.repository.ts)

- Implementa el acceso a datos de invitaciones a una junta, reenvío, revocación y aceptación.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/invitaciones/invitaciones.routes.ts](src/modules/invitaciones/invitaciones.routes.ts)

- Expone los endpoints HTTP de invitaciones a una junta, reenvío, revocación y aceptación.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/invitaciones/invitaciones.schema.ts](src/modules/invitaciones/invitaciones.schema.ts)

- Define esquemas y tipos del contrato de invitaciones a una junta, reenvío, revocación y aceptación.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/invitaciones/invitaciones.service.ts](src/modules/invitaciones/invitaciones.service.ts)

- Aplica reglas de negocio de invitaciones a una junta, reenvío, revocación y aceptación.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

#### [src/modules/invitaciones/purge.ts](src/modules/invitaciones/purge.ts)

- Limpia información de tokens de invitación según su retención.
- Expone la purga y su programación periódica con cierre controlado.
- Su ejecución modifica la base conectada y requiere datos de prueba preparados.

### juntas

#### [src/modules/juntas/calendario.repository.ts](src/modules/juntas/calendario.repository.ts)

- Conserva la interfaz del repositorio del calendario semanal anterior.
- Sus métodos responden CONFLICT sin simular persistencia en la tabla retirada.
- Para el calendario vigente deben revisarse distribucion.* e integrated.routes.ts.

#### [src/modules/juntas/calendario.schema.ts](src/modules/juntas/calendario.schema.ts)

- Define entradas y horarios del calendario semanal heredado.
- Describe creación, edición y estado de esa interfaz anterior.
- El contrato vigente por fecha está en distribucion.schema.ts.

#### [src/modules/juntas/calendario.service.ts](src/modules/juntas/calendario.service.ts)

- Conserva las reglas del calendario semanal anterior.
- Valida días y orden de horas contra una interfaz de repositorio.
- Sus pruebas unitarias no demuestran la persistencia del calendario por fecha vigente.

#### [src/modules/juntas/catalogos.repository.ts](src/modules/juntas/catalogos.repository.ts)

- Implementa el acceso a datos de sectores, calles, tipos de tarifa y vigencias de tarifas.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/juntas/catalogos.routes.ts](src/modules/juntas/catalogos.routes.ts)

- Define el plugin aislado de sectores, calles, tipos y tarifas.
- Utiliza servicios y callbacks de autorización inyectados.
- Para el montaje autenticado vigente deben revisarse las rutas integradas.

#### [src/modules/juntas/catalogos.schema.ts](src/modules/juntas/catalogos.schema.ts)

- Define esquemas y tipos del contrato de sectores, calles, tipos de tarifa y vigencias de tarifas.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/juntas/catalogos.service.ts](src/modules/juntas/catalogos.service.ts)

- Aplica reglas de negocio de sectores, calles, tipos de tarifa y vigencias de tarifas.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

#### [src/modules/juntas/configuracion.repository.ts](src/modules/juntas/configuracion.repository.ts)

- Implementa el acceso a datos de configuración de junta, moneda, vencimiento e importes operativos.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/juntas/configuracion.schema.ts](src/modules/juntas/configuracion.schema.ts)

- Define esquemas y tipos del contrato de configuración de junta, moneda, vencimiento e importes operativos.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/juntas/configuracion.service.ts](src/modules/juntas/configuracion.service.ts)

- Aplica reglas de negocio de configuración de junta, moneda, vencimiento e importes operativos.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

#### [src/modules/juntas/distribucion.repository.ts](src/modules/juntas/distribucion.repository.ts)

- Implementa el acceso a datos de turnos por fecha, ciclo de distribución y generación de programación.
- Consulta distribucion_programada e invoca la generación del ciclo definida por el DBA.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/juntas/distribucion.schema.ts](src/modules/juntas/distribucion.schema.ts)

- Define esquemas y tipos del contrato de turnos por fecha, ciclo de distribución y generación de programación.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/juntas/distribucion.service.ts](src/modules/juntas/distribucion.service.ts)

- Aplica reglas de negocio de turnos por fecha, ciclo de distribución y generación de programación.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

#### [src/modules/juntas/index.ts](src/modules/juntas/index.ts)

- Reexporta componentes e interfaces del módulo juntas.
- Facilita importar el módulo desde un punto común sin repetir rutas internas.
- No atiende peticiones por sí solo; la ejecución depende del registro de rutas.

#### [src/modules/juntas/integrated.routes.ts](src/modules/juntas/integrated.routes.ts)

- Registra juntas, configuración, catálogos, distribución y bitácora del runtime.
- Integra validaciones, autorización y auditoría con servicios vigentes.
- Es la referencia HTTP principal del bloque frente a los plugins aislados.

#### [src/modules/juntas/juntas.repository.ts](src/modules/juntas/juntas.repository.ts)

- Implementa el acceso a datos de datos generales y estado de juntas de agua.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/juntas/juntas.routes.ts](src/modules/juntas/juntas.routes.ts)

- Define un plugin aislado de juntas y configuración.
- Recibe servicios y callbacks de autorización para su montaje.
- La autorización del servidor real se revisa en integrated.routes.ts.

#### [src/modules/juntas/juntas.schema.ts](src/modules/juntas/juntas.schema.ts)

- Define esquemas y tipos del contrato de datos generales y estado de juntas de agua.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/juntas/juntas.service.ts](src/modules/juntas/juntas.service.ts)

- Aplica reglas de negocio de datos generales y estado de juntas de agua.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

#### [src/modules/juntas/tarifa-correccion.ts](src/modules/juntas/tarifa-correccion.ts)

- Valida correcciones y cancelaciones de tarifas según sus cargos.
- Protege monto, tipo, vigencias e historial al modificar una tarifa.
- Permite probar conflictos con cargos emitidos y correcciones sin estado parcial.

### operacion

#### [src/modules/operacion/abonados.repository.ts](src/modules/operacion/abonados.repository.ts)

- Implementa el acceso a datos de abonados, sus datos de contacto y su estado.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/operacion/abonados.routes.ts](src/modules/operacion/abonados.routes.ts)

- Expone los endpoints HTTP de abonados, sus datos de contacto y su estado.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/operacion/abonados.schema.ts](src/modules/operacion/abonados.schema.ts)

- Define esquemas y tipos del contrato de abonados, sus datos de contacto y su estado.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/operacion/abonados.service.ts](src/modules/operacion/abonados.service.ts)

- Aplica reglas de negocio de abonados, sus datos de contacto y su estado.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

#### [src/modules/operacion/caja-conexiones.repository.ts](src/modules/operacion/caja-conexiones.repository.ts)

- Implementa el acceso a datos de búsqueda de conexiones para caja con deuda, tarifa y DNI enmascarado.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/operacion/caja-conexiones.routes.ts](src/modules/operacion/caja-conexiones.routes.ts)

- Expone los endpoints HTTP de búsqueda de conexiones para caja con deuda, tarifa y DNI enmascarado.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/operacion/caja-conexiones.schema.ts](src/modules/operacion/caja-conexiones.schema.ts)

- Define esquemas y tipos del contrato de búsqueda de conexiones para caja con deuda, tarifa y DNI enmascarado.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/operacion/cargos.repository.ts](src/modules/operacion/cargos.repository.ts)

- Implementa el acceso a datos de cargos, mensualidades, pegue, anticipos y anulaciones.
- Consulta cargos e invoca rutinas DBA de generación y anulación sin calcular dinero con Number.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/operacion/cargos.routes.ts](src/modules/operacion/cargos.routes.ts)

- Expone los endpoints HTTP de cargos, mensualidades, pegue, anticipos y anulaciones.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/operacion/cargos.schema.ts](src/modules/operacion/cargos.schema.ts)

- Define esquemas y tipos del contrato de cargos, mensualidades, pegue, anticipos y anulaciones.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/operacion/cargos.service.ts](src/modules/operacion/cargos.service.ts)

- Aplica reglas de negocio de cargos, mensualidades, pegue, anticipos y anulaciones.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

#### [src/modules/operacion/conexiones.repository.ts](src/modules/operacion/conexiones.repository.ts)

- Implementa el acceso a datos de conexiones, activación, suspensión, cancelación y reconexión.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/operacion/conexiones.routes.ts](src/modules/operacion/conexiones.routes.ts)

- Expone los endpoints HTTP de conexiones, activación, suspensión, cancelación y reconexión.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/operacion/conexiones.schema.ts](src/modules/operacion/conexiones.schema.ts)

- Define esquemas y tipos del contrato de conexiones, activación, suspensión, cancelación y reconexión.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/operacion/conexiones.service.ts](src/modules/operacion/conexiones.service.ts)

- Aplica reglas de negocio de conexiones, activación, suspensión, cancelación y reconexión.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

#### [src/modules/operacion/emision-previa.repository.ts](src/modules/operacion/emision-previa.repository.ts)

- Implementa el acceso a datos de vista previa de mensualidades y elegibilidad sin emitir cargos.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/operacion/emision-previa.routes.ts](src/modules/operacion/emision-previa.routes.ts)

- Expone los endpoints HTTP de vista previa de mensualidades y elegibilidad sin emitir cargos.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/operacion/emision-previa.schema.ts](src/modules/operacion/emision-previa.schema.ts)

- Define esquemas y tipos del contrato de vista previa de mensualidades y elegibilidad sin emitir cargos.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/operacion/index.ts](src/modules/operacion/index.ts)

- Reexporta componentes e interfaces del módulo operacion.
- Facilita importar el módulo desde un punto común sin repetir rutas internas.
- No atiende peticiones por sí solo; la ejecución depende del registro de rutas.

#### [src/modules/operacion/operacion.route.ts](src/modules/operacion/operacion.route.ts)

- Proporciona la fábrica de rutas protegidas y registra módulos operativos.
- Valida, autoriza junta y permiso y coordina trabajo y auditoría transaccionales.
- Es clave para probar aislamiento, rollback e idempotencia donde se habilite.

#### [src/modules/operacion/operacion.schema.ts](src/modules/operacion/operacion.schema.ts)

- Comparte validaciones de dinero textual, fechas civiles, IDs y paginación.
- Mantiene formatos comunes entre operaciones del módulo.
- Permite reproducir rechazo de importes numéricos, fechas y límites inválidos.

#### [src/modules/operacion/operacion.sql.ts](src/modules/operacion/operacion.sql.ts)

- Construye actualizaciones parametrizadas y ejecuta llamadas SQL.
- Acepta columnas controladas y traduce las excepciones de negocio previstas.
- Ayuda a revisar parches vacíos, campos ajenos y seguridad de consultas.

#### [src/modules/operacion/pagos.repository.ts](src/modules/operacion/pagos.repository.ts)

- Implementa el acceso a datos de pagos, recibos, aplicación a cargos, pendientes y verificación.
- Invoca las rutinas DBA de registro, verificación y anulación y consulta los resultados del pago.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/operacion/pagos.routes.ts](src/modules/operacion/pagos.routes.ts)

- Expone los endpoints HTTP de pagos, recibos, aplicación a cargos, pendientes y verificación.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/operacion/pagos.schema.ts](src/modules/operacion/pagos.schema.ts)

- Define esquemas y tipos del contrato de pagos, recibos, aplicación a cargos, pendientes y verificación.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/operacion/pagos.service.ts](src/modules/operacion/pagos.service.ts)

- Aplica reglas de negocio de pagos, recibos, aplicación a cargos, pendientes y verificación.
- Coordina validaciones, repositorio y reintentos idempotentes del registro de pagos.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

#### [src/modules/operacion/talonario.repository.ts](src/modules/operacion/talonario.repository.ts)

- Implementa el acceso a datos de talonario anual con cargos, pagos y meses estimados.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/operacion/talonario.routes.ts](src/modules/operacion/talonario.routes.ts)

- Expone los endpoints HTTP de talonario anual con cargos, pagos y meses estimados.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/operacion/talonario.schema.ts](src/modules/operacion/talonario.schema.ts)

- Define esquemas y tipos del contrato de talonario anual con cargos, pagos y meses estimados.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/operacion/tarifa-conexion.repository.ts](src/modules/operacion/tarifa-conexion.repository.ts)

- Implementa el acceso a datos de tarifa aplicable por conexión y sus excepciones.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/operacion/tarifa-conexion.routes.ts](src/modules/operacion/tarifa-conexion.routes.ts)

- Expone los endpoints HTTP de tarifa aplicable por conexión y sus excepciones.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/operacion/tarifa-conexion.schema.ts](src/modules/operacion/tarifa-conexion.schema.ts)

- Define esquemas y tipos del contrato de tarifa aplicable por conexión y sus excepciones.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/operacion/tarifa-conexion.service.ts](src/modules/operacion/tarifa-conexion.service.ts)

- Aplica reglas de negocio de tarifa aplicable por conexión y sus excepciones.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

### reclamos

#### [src/modules/reclamos/foto.routes.ts](src/modules/reclamos/foto.routes.ts)

- Publica carga y lectura binaria de fotos de reclamos.
- Comprueba permisos, pertenencia y condiciones del reclamo.
- Ayuda a probar estados que impiden editar fotos y archivos ajenos o inválidos.

#### [src/modules/reclamos/reclamos.repository.ts](src/modules/reclamos/reclamos.repository.ts)

- Implementa el acceso a datos de reclamos, filtros, edición y respuestas según estado.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/reclamos/reclamos.routes.ts](src/modules/reclamos/reclamos.routes.ts)

- Expone los endpoints HTTP de reclamos, filtros, edición y respuestas según estado.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/reclamos/reclamos.schema.ts](src/modules/reclamos/reclamos.schema.ts)

- Define esquemas y tipos del contrato de reclamos, filtros, edición y respuestas según estado.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/reclamos/reclamos.service.ts](src/modules/reclamos/reclamos.service.ts)

- Aplica reglas de negocio de reclamos, filtros, edición y respuestas según estado.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

### registro

#### [src/modules/registro/ip-purge.ts](src/modules/registro/ip-purge.ts)

- Controla la retención y limpieza de IP en solicitudes de juntas.
- Valida días configurados y programa ciclos sin solapamiento.
- Permite revisar privacidad, continuidad tras errores y cierre del proceso.

#### [src/modules/registro/registro.repository.ts](src/modules/registro/registro.repository.ts)

- Implementa el acceso a datos de solicitudes públicas de nuevas juntas y aprobación o rechazo.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/registro/registro.routes.ts](src/modules/registro/registro.routes.ts)

- Expone los endpoints HTTP de solicitudes públicas de nuevas juntas y aprobación o rechazo.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/registro/registro.schema.ts](src/modules/registro/registro.schema.ts)

- Define esquemas y tipos del contrato de solicitudes públicas de nuevas juntas y aprobación o rechazo.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/registro/registro.service.ts](src/modules/registro/registro.service.ts)

- Aplica reglas de negocio de solicitudes públicas de nuevas juntas y aprobación o rechazo.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

### sello-recibo

#### [src/modules/sello-recibo/almacenamiento.ts](src/modules/sello-recibo/almacenamiento.ts)

- Define almacenamiento de sellos e implementación privada S3.
- Proporciona lectura, escritura y eliminación de objetos.
- Permite aislar problemas del bucket al reemplazar o quitar un sello.

#### [src/modules/sello-recibo/png.ts](src/modules/sello-recibo/png.ts)

- Valida estrictamente estructura y características del sello PNG.
- Comprueba integridad y contenido contra las restricciones del sello.
- Es la referencia para probar archivos corruptos o de formato no permitido.

#### [src/modules/sello-recibo/sello-recibo.routes.ts](src/modules/sello-recibo/sello-recibo.routes.ts)

- Publica estado, imagen, carga y eliminación del sello por junta.
- Separa JSON de contenido binario y maneja cabeceras como ETag.
- Permite revisar contratos, caché y permisos de lectura o modificación.

#### [src/modules/sello-recibo/sello-recibo.service.ts](src/modules/sello-recibo/sello-recibo.service.ts)

- Coordina reglas del sello, almacenamiento y referencia en la junta.
- Integra validación PNG, auditoría y compensación ante fallos.
- Ayuda a probar ausencia, reemplazo, eliminación idempotente y rollback.

### servicio

#### [src/modules/servicio/foto.routes.ts](src/modules/servicio/foto.routes.ts)

- Publica carga y lectura binaria de fotos de mantenimientos.
- Aplica sesión, permisos y pertenencia antes de acceder a la imagen.
- Permite comprobar bytes y rechazos sin incluir la foto dentro del JSON.

#### [src/modules/servicio/foto.ts](src/modules/servicio/foto.ts)

- Reconoce firmas JPEG, PNG y WebP y define límites de fotos.
- Comparte validaciones de contenido binario entre módulos.
- Permite probar extensión engañosa, contenido inválido y tamaño excesivo.

#### [src/modules/servicio/interrupciones.repository.ts](src/modules/servicio/interrupciones.repository.ts)

- Implementa el acceso a datos de interrupciones, calle afectada, fechas y cierre del evento.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/servicio/interrupciones.service.ts](src/modules/servicio/interrupciones.service.ts)

- Aplica reglas de negocio de interrupciones, calle afectada, fechas y cierre del evento.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

#### [src/modules/servicio/mantenimientos.repository.ts](src/modules/servicio/mantenimientos.repository.ts)

- Implementa el acceso a datos de mantenimientos, costos y transiciones de estado.
- Encapsula SQL parametrizado y transforma los resultados usando la conexión recibida.
- Ayuda a rastrear persistencia, filtros y pertenencia a la junta ante resultados incorrectos.

#### [src/modules/servicio/mantenimientos.service.ts](src/modules/servicio/mantenimientos.service.ts)

- Aplica reglas de negocio de mantenimientos, costos y transiciones de estado.
- Coordina validaciones de estado y llamadas al repositorio antes de devolver el resultado.
- Es el punto para revisar por qué una operación se permite, se rechaza o requiere un estado previo.

#### [src/modules/servicio/servicio.routes.ts](src/modules/servicio/servicio.routes.ts)

- Expone los endpoints HTTP de interrupciones y mantenimientos del servicio de agua.
- Asocia validaciones y permisos con las operaciones que ejecuta el módulo.
- Permite localizar la ruta a reproducir y relacionarla con su contrato y acceso requerido.

#### [src/modules/servicio/servicio.schema.ts](src/modules/servicio/servicio.schema.ts)

- Define esquemas y tipos del contrato de interrupciones y mantenimientos del servicio de agua.
- Establece formatos de entradas, filtros o respuestas compartidos por el módulo.
- Sirve para comparar datos enviados y recibidos al probar validación y compatibilidad con Frontend.

#### [src/modules/servicio/servicio.sql.ts](src/modules/servicio/servicio.sql.ts)

- Comparte utilidades SQL de fechas, búsquedas literales y condiciones.
- Construye filtros parametrizados para consultas del módulo de servicio.
- Es la referencia para caracteres especiales y fechas civiles de Honduras.

## Referencias de base de datos

Para entender qué significa cada tabla, estado o regla, consultar el [diccionario de datos del DBA](../docs/base-de-datos/) (v8, 23 de noviembre). Si no coincide con los archivos de esta sección, mandan estos: son los que reconstruyen las bases de prueba.

### [database/reference/development-behavior.sql](database/reference/development-behavior.sql)

- Referencia local de funciones, procedimientos y triggers de development.
- Completa el comportamiento SQL al reconstruir bases desechables.
- No acredita despliegue en QA o producción ni autoriza ejecutar el SQL en Neon.

### [src/db/generated-development/0000_skinny_black_tarantula.sql](src/db/generated-development/0000_skinny_black_tarantula.sql)

- Snapshot estructural generado de la referencia development utilizada por código y fixtures.
- Conserva SQL de introspección; los fixtures vigentes lo completan con metadatos y comportamiento.
- No acredita despliegue en QA o producción ni debe ejecutarse como migración sin revisión DBA.

### [src/db/generated-development/catalog-constraints.json](src/db/generated-development/catalog-constraints.json)

- Catálogo de restricciones capturadas de la referencia development utilizada por código y fixtures.
- Complementa los metadatos disponibles para reconstrucción local.
- Sirve para investigar diferencias entre el snapshot SQL y la estructura esperada.

### [src/db/generated-development/meta/0000_snapshot.json](src/db/generated-development/meta/0000_snapshot.json)

- Snapshot JSON de metadatos Drizzle de la referencia development utilizada por código y fixtures.
- Describe la estructura utilizada por la herramienta al comparar esquemas.
- Permite rastrear cambios generados; no es un endpoint ni una prueba funcional.

### [src/db/generated-development/meta/_journal.json](src/db/generated-development/meta/_journal.json)

- Índice interno de snapshots Drizzle de la referencia development utilizada por código y fixtures.
- Registra orden e identificadores de los artefactos generados.
- Es metadato de herramienta y no prueba ejecución de migraciones externas.

### [src/db/generated-development/relations.ts](src/db/generated-development/relations.ts)

- Relaciones Drizzle entre entidades de la referencia development utilizada por código y fixtures.
- Describe enlaces entre entidades del modelo de datos.
- Ayuda a rastrear claves foráneas y asociaciones al investigar consultas.

### [src/db/generated-development/schema.ts](src/db/generated-development/schema.ts)

- Modelo Drizzle de tablas, columnas, restricciones y vistas de la referencia development utilizada por código y fixtures.
- Se obtiene mediante introspección del esquema definido por el DBA.
- Sirve para contrastar consultas y tipos; no acredita migración aplicada en todos los entornos.

### [src/db/generated/0000_eager_dragon_lord.sql](src/db/generated/0000_eager_dragon_lord.sql)

- Snapshot estructural generado de la referencia histórica de generated; el cliente actual usa generated-development.
- Conserva SQL de introspección; los fixtures vigentes lo completan con metadatos y comportamiento.
- No acredita despliegue en QA o producción ni debe ejecutarse como migración sin revisión DBA.

### [src/db/generated/catalog-constraints.json](src/db/generated/catalog-constraints.json)

- Catálogo de restricciones capturadas de la referencia histórica de generated; el cliente actual usa generated-development.
- Complementa los metadatos disponibles para reconstrucción local.
- Sirve para investigar diferencias entre el snapshot SQL y la estructura esperada.

### [src/db/generated/meta/0000_snapshot.json](src/db/generated/meta/0000_snapshot.json)

- Snapshot JSON de metadatos Drizzle de la referencia histórica de generated; el cliente actual usa generated-development.
- Describe la estructura utilizada por la herramienta al comparar esquemas.
- Permite rastrear cambios generados; no es un endpoint ni una prueba funcional.

### [src/db/generated/meta/_journal.json](src/db/generated/meta/_journal.json)

- Índice interno de snapshots Drizzle de la referencia histórica de generated; el cliente actual usa generated-development.
- Registra orden e identificadores de los artefactos generados.
- Es metadato de herramienta y no prueba ejecución de migraciones externas.

### [src/db/generated/relations.ts](src/db/generated/relations.ts)

- Relaciones Drizzle entre entidades de la referencia histórica de generated; el cliente actual usa generated-development.
- Describe enlaces entre entidades del modelo de datos.
- Ayuda a rastrear claves foráneas y asociaciones al investigar consultas.

### [src/db/generated/schema.ts](src/db/generated/schema.ts)

- Modelo Drizzle de tablas, columnas, restricciones y vistas de la referencia histórica de generated; el cliente actual usa generated-development.
- Se obtiene mediante introspección del esquema definido por el DBA.
- Sirve para contrastar consultas y tipos; no acredita migración aplicada en todos los entornos.

## Scripts y utilidades

### [scripts/check-db.ts](scripts/check-db.ts)

- Comprueba conexión y cuenta tablas y columnas del esquema public.
- Consulta dentro de una transacción declarada de solo lectura.
- Diagnostica conectividad y metadatos sin certificar recorridos de negocio.

### [scripts/check-security-schema.ts](scripts/check-security-schema.ts)

- Comprueba compatibilidad del esquema de seguridad.
- Reporta componentes requeridos por el runtime que aún faltan.
- Permite distinguir un faltante DBA de un fallo de login de la aplicación.

### [scripts/create-local-secret.mjs](scripts/create-local-secret.mjs)

- Genera un secreto aleatorio para seguridad local.
- El valor generado debe manejarse como credencial privada del entorno.
- No debe copiarse a evidencia QA ni archivos versionados.

### [scripts/database-target.d.mts](scripts/database-target.d.mts)

- Declara tipos TypeScript de database-target.mjs.
- Describe destinos y selección de URL para scripts y runtime.
- Apoya el chequeo de tipos sin ejecutar conexiones por sí mismo.

### [scripts/database-target.mjs](scripts/database-target.mjs)

- Selecciona development, QA o producción mediante DB_TARGET y NODE_ENV.
- Resuelve la conexión agrupada o directa sin sustituir destinos ausentes.
- Ayuda a confirmar el entorno elegido sin mostrar el valor de la conexión.

### [scripts/development-fixture.ts](scripts/development-fixture.ts)

- Reconstruye la referencia y carga datos de demo en bases locales preparadas.
- Combina snapshot, metadatos y comportamiento SQL del DBA.
- Crea estructura y datos para pruebas o demo y no debe apuntarse a Neon.

### [scripts/local-security-db.ts](scripts/local-security-db.ts)

- Adapta una base embebida a la interfaz de pool de seguridad.
- Serializa transacciones sobre una única conexión para pruebas y demo.
- No demuestra contención entre conexiones PostgreSQL reales.

### [scripts/normalize-db-schema.mjs](scripts/normalize-db-schema.mjs)

- Normaliza archivos producidos por la introspección de Drizzle.
- Ajusta la representación generada para consumirla desde código y fixtures.
- Forma parte de db:pull y modifica archivos locales generados.

### [scripts/purge-solicitudes-ip.ts](scripts/purge-solicitudes-ip.ts)

- Ejecuta manualmente la limpieza de IP antiguas de solicitudes.
- Utiliza el destino seleccionado y la retención PURGE_IP_DAYS.
- Modifica datos del entorno elegido y no es un diagnóstico de solo lectura.

### [scripts/restore-development-metadata.ts](scripts/restore-development-metadata.ts)

- Completa metadatos y restaura vistas en bases desechables; crea las vistas por rondas cuando una depende de otra aún no creada (B64).
- Utiliza schema.ts y restricciones capturadas para reconstruir el esquema.
- Permite investigar diferencias de fixtures sin aplicar SQL a entornos compartidos.

### [scripts/security-demo.ts](scripts/security-demo.ts)

- Arranca una API de demostración con PostgreSQL embebido.
- Carga cuentas de prueba y guarda recursos privados bajo .local.
- Permite recorridos manuales sin Neon con datos exclusivos de la demo.

### [scripts/smoke-qa.ts](scripts/smoke-qa.ts)

- Ejecuta una prueba de humo HTTP contra SMOKE_API_URL.
- Revisa salud, CORS, sesión y opciones de aislamiento o correo.
- Cambia sesiones y puede enviar correo real; requiere una cuenta de prueba autorizada.

### [scripts/smoke-security-demo.ts](scripts/smoke-security-demo.ts)

- Ejecuta comprobaciones HTTP de seguridad sobre la demo local.
- Revisa autenticación y acceso con las cuentas preparadas.
- Sirve como comprobación rápida sin reemplazar aceptación funcional QA.

### [scripts/snapshot-development-behavior.mjs](scripts/snapshot-development-behavior.mjs)

- Captura rutinas, triggers y restricciones de development.
- Actualiza referencias locales utilizadas en pruebas de integración.
- Forma parte de db:pull y no aplica esos cambios DBA a otros entornos.

## Pruebas y sus datos de apoyo

### [test/almacenamiento-fotos-memoria.ts](test/almacenamiento-fotos-memoria.ts)

- Implementa almacenamiento simulado de fotos para pruebas.
- Permite verificar operaciones de objetos sin solicitar servicios S3.
- Aísla API y compensación respecto de la disponibilidad del almacenamiento externo.

### [test/auditoria-cobertura.test.ts](test/auditoria-cobertura.test.ts)

- Pruebas automatizadas sobre clasificación de auditoría de rutas publicadas.
- Contrasta rutas mutadoras con el inventario explícito.
- Detecta rutas nuevas sin responsable o evidencia asociada.

### [test/auditoria-cobertura.ts](test/auditoria-cobertura.ts)

- Relaciona rutas mutadoras con acciones, tablas y pruebas de auditoría.
- Indica origen API, DBA, mixto o excepción documentada.
- Es cobertura declarada y no demuestra por sí sola ejecución de cada mutación.

### [test/bitacora-cambios.test.ts](test/bitacora-cambios.test.ts)

- Pruebas automatizadas sobre detalle antes y después en auditoría.
- Comprueba lista blanca, dinero y exclusión de datos sensibles.
- Permite validar cambios reales y operaciones sin diferencias.

### [test/bitacora-consulta.test.ts](test/bitacora-consulta.test.ts)

- Pruebas automatizadas sobre consulta y resumen de bitácora.
- Comprueba filtros, bigint, totales, paginación y autorización.
- Ayuda a reproducir diferencias entre listado y resumen.

### [test/bitacora-persona.test.ts](test/bitacora-persona.test.ts)

- Pruebas automatizadas sobre actor y junta en bitácora.
- Comprueba nombre, correo, roles activos y eventos de sistema.
- Permite revisar privacidad y búsqueda por persona o categoría.

### [test/calendario-service.test.ts](test/calendario-service.test.ts)

- Pruebas automatizadas sobre servicio del calendario semanal heredado.
- Comprueba días, horas y modificaciones con un repositorio de prueba.
- No valida el calendario vigente por fecha ni su persistencia integrada.

### [test/catalogos-service.test.ts](test/catalogos-service.test.ts)

- Pruebas automatizadas sobre reglas unitarias de catálogos.
- Comprueba sectores, calles, tipos, pertenencia y operaciones inválidas.
- Permite aislar fallos del servicio antes de revisar HTTP.

### [test/cobros-fixture.ts](test/cobros-fixture.ts)

- Prepara catálogos, conexiones y deuda para pruebas de cobros.
- Comparte utilidades de preparación de morosidad y suspensión.
- Permite identificar las precondiciones antes de interpretar un resultado.

### [test/cobros-nuevos.test.ts](test/cobros-nuevos.test.ts)

- Pruebas automatizadas sobre consultas adicionales de caja y cobros.
- Comprueba cargos globales, previa, pagos por verificar y búsqueda.
- Permite revisar totales, DNI enmascarado y aislamiento entre juntas.

### [test/cobros-schema.test.ts](test/cobros-schema.test.ts)

- Pruebas automatizadas sobre contratos básicos de cobros.
- Comprueba DNI, paginación y dinero con dos decimales.
- Sirve para identificar formatos no admitidos.

### [test/cobros-suspensiones-integration.test.ts](test/cobros-suspensiones-integration.test.ts)

- Pruebas automatizadas sobre morosos y suspensiones por HTTP.
- Comprueba filtros, resumen, paginación, reconexión y acceso.
- Permite reproducir diferencias de deuda y recursos de otra junta.

### [test/conciliaciones-concurrencia.test.ts](test/conciliaciones-concurrencia.test.ts)

- Pruebas en PostgreSQL local real con dos conexiones y actores distintos; se omiten si no hay PostgreSQL.
- Comprueba UUID repetida, generaciones simultáneas, reemplazo obsoleto, rollback y espera agotada.
- Es la evidencia de concurrencia; PGlite no la sustituye.

### [test/conciliaciones-errores.test.ts](test/conciliaciones-errores.test.ts)

- Pruebas del mapeo CO001–CO013 a errores HTTP.
- Comprueba que `details` solo lleve claves de la lista blanca con formato válido.
- Detecta fugas del texto interno del SQL.

### [test/conciliaciones-fixture.ts](test/conciliaciones-fixture.ts)

- Crea cuentas de banco y movimientos para las pruebas del módulo.
- Usa SQL parametrizado sobre la base desechable.
- Evita repetir datos de apoyo entre suites.

### [test/conciliaciones-generacion.test.ts](test/conciliaciones-generacion.test.ts)

- Pruebas de la ruta de generación con el lector de cabecera sustituido.
- Comprueba superadmin 403, permisos, validación estricta, auditoría y rollback.
- Aísla la generación del repositorio de lecturas.

### [test/conciliaciones-guard.test.ts](test/conciliaciones-guard.test.ts)

- Pruebas de la guardia del módulo.
- Comprueba IDs bigint en texto, UUID obligatorio, aislamiento REPEATABLE READ y reintento ante 40001.
- Permite reproducir conflictos de lectura sin datos reales.

### [test/conciliaciones-lecturas-integration.test.ts](test/conciliaciones-lecturas-integration.test.ts)

- Pruebas de integración del historial, la cabecera y el detalle.
- Comprueba filtros, total con página vacía, resumen independiente, estados, paginación, permisos y aislamiento.
- Ayuda a reproducir diferencias entre historial y detalle.

### [test/conciliaciones-reportes-integration.test.ts](test/conciliaciones-reportes-integration.test.ts)

- Pruebas de integración de los reportes anuales.
- Comprueba cobertura, null con causa, denominador cero y que no se dupliquen montos.
- Explica por qué un indicador queda no disponible.

### [test/conciliaciones-routes.test.ts](test/conciliaciones-routes.test.ts)

- Pruebas del registro de rutas y del OpenAPI del módulo.
- Comprueba que las seis rutas estén publicadas con su permiso.
- Detecta rutas perdidas al reorganizar el registro.

### [test/conciliaciones-schema.test.ts](test/conciliaciones-schema.test.ts)

- Pruebas de los esquemas Zod del módulo.
- Comprueba origen exclusivo, saldos sin repetidos, dinero, fechas e IDs bigint.
- Sirve para validar cambios de contrato antes de integrarlos.

### [test/conciliaciones-sql-integration.test.ts](test/conciliaciones-sql-integration.test.ts)

- Pruebas de punta a punta contra el SQL 028 real en PGlite.
- Comprueba generación, replay, clave reutilizada, reemplazo, pendientes, CO012, rollback y la caja con banco null (B63).
- Es la referencia para reproducir el comportamiento del DBA desde la API.

### [test/configuracion-service.test.ts](test/configuracion-service.test.ts)

- Pruebas automatizadas sobre reglas de configuración de junta.
- Comprueba consulta, inexistencia y cambios completos o parciales.
- Permite verificar que un parche conserve valores no modificados.

### [test/contratos-conciliaciones-frontend.test.ts](test/contratos-conciliaciones-frontend.test.ts)

- Contrasta respuestas reales de la API con el contrato de Frontend del módulo.
- Comprueba nombres, nulos, dinero e IDs en texto.
- Detecta cambios de contrato que romperían las pantallas.

### [test/contratos-finanzas-servicio-frontend.test.ts](test/contratos-finanzas-servicio-frontend.test.ts)

- Pruebas automatizadas sobre compatibilidad de Finanzas, Servicio y Cobros con Frontend.
- Contrasta respuestas reales con esquemas esperados por el cliente.
- Permite localizar diferencias de estructura, nulos, fechas e importes.

### [test/contratos-frontend.test.ts](test/contratos-frontend.test.ts)

- Pruebas automatizadas sobre lecturas compartidas con Frontend.
- Comprueba listas vacías y consultas con cargos y transferencias.
- Detecta respuestas que el cliente no puede interpretar.

### [test/contratos-operacion-frontend.test.ts](test/contratos-operacion-frontend.test.ts)

- Pruebas automatizadas sobre contratos HTTP de abonados y conexiones.
- Comprueba altas, listas, detalle y acciones creadas mediante API.
- Permite revisar compatibilidad junto con permisos y aislamiento.

### [test/contratos-reclamos-frontend.test.ts](test/contratos-reclamos-frontend.test.ts)

- Pruebas automatizadas sobre contratos de reclamos y sus fotos.
- Comprueba edición, respuesta, tipo de distribución y bytes.
- Detecta truncamientos y diferencias entre JSON e imagen.

### [test/correo-plantillas.test.ts](test/correo-plantillas.test.ts)

- Pruebas automatizadas sobre plantillas de correo.
- Comprueba aprobación, recuperación, invitación (enlace solo en botón y respaldo, vence en hora de Honduras), texto alternativo y escape HTML.
- Permite revisar contenido separado del envío SMTP.

### [test/cors.test.ts](test/cors.test.ts)

- Pruebas automatizadas sobre comportamiento CORS.
- Comprueba orígenes, credenciales, preflight e idempotencia.
- Sirve para reproducir solicitudes bloqueadas en el navegador.

### [test/dashboard-integration.test.ts](test/dashboard-integration.test.ts)

- Pruebas automatizadas sobre dashboard por HTTP.
- Comprueba indicadores, pagos del mes, orden y permisos.
- Permite revisar meses sin datos y rechazo de meses futuros.

### [test/dashboard-schema.test.ts](test/dashboard-schema.test.ts)

- Pruebas automatizadas sobre contrato del dashboard.
- Comprueba mes AAAA-MM e importes de respuesta.
- Distingue un error de validación de uno de cálculo.

### [test/database-target.test.ts](test/database-target.test.ts)

- Pruebas automatizadas sobre selección de conexión por entorno.
- Comprueba DEV, QA, PROD y rechazo de configuración incompleta.
- Permite verificar que no exista sustitución silenciosa entre bases.

### [test/dba-020-021.test.ts](test/dba-020-021.test.ts)

- Pruebas automatizadas sobre reglas de scripts DBA 020 y 021.
- Comprueba transferencias rechazadas, mora y trimestres sin datos.
- Detecta regresiones en los módulos que consumen esas reglas.

### [test/despliegue.test.ts](test/despliegue.test.ts)

- Pruebas automatizadas sobre comportamiento HTTP de despliegue.
- Comprueba prefijo, cookies, proxy, archivos y navegación SPA.
- Permite reproducir fallos detrás del dominio o proxy.

### [test/dinero-frontend.test.ts](test/dinero-frontend.test.ts)

- Pruebas automatizadas sobre manejo de importes del cliente.
- Comprueba centavos y montos superiores al límite seguro de Number.
- Detecta pérdida de precisión al intercambiar dinero como texto.

### [test/duplicados.test.ts](test/duplicados.test.ts)

- Pruebas automatizadas sobre traducción de restricciones únicas.
- Comprueba restricciones, conflictos y detalle según contexto.
- Permite verificar que un duplicado no filtre SQL ni información privada.

### [test/env.test.ts](test/env.test.ts)

- Pruebas automatizadas sobre validación de variables del servidor.
- Comprueba predeterminados, tipos, orígenes y almacenamiento opcional.
- Sirve para reproducir fallos de configuración.

### [test/errors-edge.test.ts](test/errors-edge.test.ts)

- Pruebas automatizadas sobre casos límite del manejo de errores.
- Comprueba URL mal codificada, errores de librerías y códigos inesperados.
- Permite revisar respuestas seguras ante entradas anómalas.

### [test/errors.test.ts](test/errors.test.ts)

- Pruebas automatizadas sobre respuestas estándar de error.
- Comprueba 404, AppError y exposición configurable de detalles.
- Es referencia del cuerpo y estado HTTP esperado.

### [test/fase1-contratos.test.ts](test/fase1-contratos.test.ts)

- Pruebas automatizadas sobre contratos revisados de operación y permisos.
- Comprueba catálogo, pagos, suspensión, reconexión y listas.
- Detecta regresiones en formato, nulos y orden de resultados.

### [test/finanzas-auditoria.test.ts](test/finanzas-auditoria.test.ts)

- Pruebas automatizadas sobre auditoría de operaciones financieras.
- Comprueba IDs, actor, junta, mapeos textuales y rollback.
- Verifica que un fallo de bitácora revierta la modificación.

### [test/finanzas-cuentas-co012.test.ts](test/finanzas-cuentas-co012.test.ts)

- Pruebas de edición de cuentas bancarias con conciliaciones.
- Comprueba que cambiar el banco de una cuenta conciliada responda 409 (CO012) sin cambios.
- Protege la identidad del origen de las conciliaciones.

### [test/finanzas-fechas.test.ts](test/finanzas-fechas.test.ts)

- Pruebas automatizadas sobre fin del mes anterior.
- Comprueba límites de mes y año usando fechas civiles.
- Permite revisar cortes sin conversiones horarias inesperadas.

### [test/finanzas-fixture.ts](test/finanzas-fixture.ts)

- Prepara recursos financieros para las pruebas de integración.
- Organiza cuentas, categorías y datos necesarios para cada escenario.
- Permite reproducir cálculos y estados con datos locales conocidos.

### [test/finanzas-integration.test.ts](test/finanzas-integration.test.ts)

- Pruebas automatizadas sobre operaciones financieras integradas.
- Comprueba contratos, saldo calculado e ingresos protegidos.
- Permite reproducir reglas financieras contra la referencia local.

### [test/finanzas-saldos-informes.test.ts](test/finanzas-saldos-informes.test.ts)

- Pruebas automatizadas sobre saldos registrados e informes trimestrales.
- Comprueba cierres, nulos, filtros, duplicados y permisos.
- Distingue un trimestre abierto de un cierre sin información.

### [test/finanzas-service.test.ts](test/finanzas-service.test.ts)

- Pruebas automatizadas sobre contratos y reglas del servicio financiero.
- Comprueba esquemas de cuentas, movimientos y conciliación existente.
- No acredita las nuevas tareas pendientes de conciliaciones.

### [test/foto-perfil-storage.test.ts](test/foto-perfil-storage.test.ts)

- Pruebas automatizadas sobre firma privada de fotos.
- Comprueba credenciales explícitas y vigencia de enlaces sin red.
- Permite revisar la firma sin depender de S3.

### [test/foto-perfil.test.ts](test/foto-perfil.test.ts)

- Pruebas automatizadas sobre operaciones de fotografía de perfil.
- Comprueba formato, permisos, reemplazo y compensación ante fallos.
- Verifica que un rollback conserve la foto anterior.

### [test/health.test.ts](test/health.test.ts)

- Pruebas automatizadas sobre endpoint de salud.
- Comprueba la respuesta HTTP básica y su estado.
- No certifica conexión a base ni recorridos de negocio.

### [test/helpers-integration.test.ts](test/helpers-integration.test.ts)

- Pruebas automatizadas sobre reconstrucción y reinicio del fixture.
- Comprueba que no se conserven datos de un caso anterior.
- Permite investigar contaminación entre pruebas.

### [test/helpers-integration.ts](test/helpers-integration.ts)

- Prepara API integrada, usuarios y acceso a una base desechable.
- Ofrece sesión, peticiones HTTP, reinicio y cierre de cada fixture.
- Es el punto de partida para reproducir casos sin datos ni cuentas de Neon.

### [test/helpers.ts](test/helpers.ts)

- Construye configuración y aplicaciones de prueba controladas.
- Incluye reinicio con omisión temporal de triggers solo en bases desechables.
- Permite casos repetibles y no debe utilizarse para reiniciar bases compartidas.

### [test/integration-database.test.ts](test/integration-database.test.ts)

- Pruebas automatizadas sobre aislamiento de bases de prueba.
- Comprueba destino local, bases independientes y limpieza ante fallos.
- Verifica que el soporte de pruebas no alcance entornos ajenos.

### [test/integration-database.ts](test/integration-database.ts)

- Crea bases aisladas en PGlite o PostgreSQL local según TEST_DATABASE_URL.
- Restringe el servidor permitido a localhost:55432 y elimina su base temporal.
- Permite pruebas entre conexiones reales sin conectar las suites a Neon.

### [test/invitaciones-integration.test.ts](test/invitaciones-integration.test.ts)

- Pruebas automatizadas sobre ciclo de invitaciones.
- Comprueba aceptación única, reenvío, revocación, roles y privacidad.
- Permite revisar vencimiento, límites y escalada de permisos.

### [test/juntas-catalogos-routes.test.ts](test/juntas-catalogos-routes.test.ts)

- Pruebas automatizadas sobre plugins aislados de juntas y catálogos.
- Comprueba HTTP con servicios y autorización preparados por la prueba.
- No sustituye las pruebas del montaje real de sprint1-integration.

### [test/juntas-schema.test.ts](test/juntas-schema.test.ts)

- Pruebas automatizadas sobre entradas de juntas y configuración.
- Comprueba campos obligatorios y rangos admitidos.
- Sirve para identificar rechazo previo a las reglas de negocio.

### [test/juntas-service.test.ts](test/juntas-service.test.ts)

- Pruebas automatizadas sobre operaciones unitarias de juntas.
- Comprueba listado, detalle, alta, actualización e inexistencia.
- Aísla reglas del servicio respecto de HTTP y PostgreSQL.

### [test/openapi.test.ts](test/openapi.test.ts)

- Pruebas automatizadas sobre publicación de Swagger y OpenAPI.
- Comprueba HTML, JSON y exclusión de rutas de documentación.
- Verifica que QA pueda consultar el contrato generado.

### [test/operacion-abonados.test.ts](test/operacion-abonados.test.ts)

- Pruebas automatizadas sobre flujo de abonados.
- Comprueba datos obligatorios, conflictos, conexiones y estado.
- Permite revisar privacidad y efectos de edad o tarifa.

### [test/operacion-cargos.test.ts](test/operacion-cargos.test.ts)

- Pruebas automatizadas sobre generación y anulación de cargos.
- Comprueba mensualidades, pegue, anticipos y auditoría.
- Permite revisar vigencias y generación sin duplicados.

### [test/operacion-concurrencia.test.ts](test/operacion-concurrencia.test.ts)

- Pruebas automatizadas sobre operaciones simultáneas en PostgreSQL real.
- Comprueba recibos, numeración, mensualidades y anulaciones.
- Se omite sin TEST_DATABASE_URL y no se certifica con PGlite.

### [test/operacion-conexiones.test.ts](test/operacion-conexiones.test.ts)

- Pruebas automatizadas sobre ciclo de conexiones.
- Comprueba alta, edición, activación, pertenencia y deuda.
- Permite reproducir precondiciones de suspensión y reconexión.

### [test/operacion-flujo.test.ts](test/operacion-flujo.test.ts)

- Pruebas automatizadas sobre recorrido completo de operación.
- Comprueba abonado, conexión, deuda, suspensión, pago y reconexión.
- Revisa integración, mapa de permisos y aislamiento.

### [test/operacion-pagos.test.ts](test/operacion-pagos.test.ts)

- Pruebas automatizadas sobre registro y gestión de pagos.
- Comprueba aplicación a cargos, pendientes, verificación y anulación.
- Permite revisar rechazos de monto y reversión de deuda.

### [test/operacion-route.test.ts](test/operacion-route.test.ts)

- Pruebas automatizadas sobre fábrica de rutas protegidas.
- Comprueba sesión, permiso, junta, validación y auditoría.
- Detecta fallos transversales antes de revisar cada módulo.

### [test/operacion-schema.test.ts](test/operacion-schema.test.ts)

- Pruebas automatizadas sobre validaciones compartidas de operación.
- Comprueba dinero textual, fechas civiles, IDs y paginación.
- Permite reproducir formatos inválidos sin datos de negocio.

### [test/operacion-sql.test.ts](test/operacion-sql.test.ts)

- Pruebas automatizadas sobre utilidades SQL operativas.
- Comprueba columnas permitidas, parámetros y traducción de errores.
- Permite revisar seguridad SQL y parches vacíos.

### [test/operacion-tarifa-conexion.test.ts](test/operacion-tarifa-conexion.test.ts)

- Pruebas automatizadas sobre tarifas y excepciones por conexión.
- Comprueba lista, detalle, vigencias, filtros y cambios atómicos.
- Permite revisar perfiles, conexiones ajenas y rollback.

### [test/pagos-idempotencia.test.ts](test/pagos-idempotencia.test.ts)

- Pruebas automatizadas sobre reintentos del registro de pagos.
- Comprueba misma clave, contenido distinto y efectos únicos.
- Valida pagos y no implementa idempotencia de la nueva conciliación.

### [test/pagos-registrado-por.test.ts](test/pagos-registrado-por.test.ts)

- Pruebas automatizadas sobre autor del registro de un pago.
- Comprueba nombre, apellido y rol vigente en respuestas.
- Revisa privacidad sin exigir administración de usuarios.

### [test/pendientes.test.ts](test/pendientes.test.ts)

- Pruebas automatizadas sobre regresiones HTTP agrupadas.
- Comprueba URL mal formada, CORS y rutas inexistentes.
- Permite revisar casos de borde que no pertenecen a un solo módulo.

### [test/permissions-catalog.test.ts](test/permissions-catalog.test.ts)

- Pruebas automatizadas sobre catálogo de permisos frente a referencia DBA.
- Comprueba los códigos acordados y sus fuentes de referencia.
- Detecta desajustes entre política Backend y catálogo esperado.

### [test/pg-tipos.ts](test/pg-tipos.ts)

- Adapta PGlite a los tipos habituales del cliente pg.
- Representa bigint y numeric como texto para detectar incompatibilidades.
- Evita pruebas que pasan solo porque la base embebida entrega otros tipos.

### [test/pglite-template.test.ts](test/pglite-template.test.ts)

- Pruebas automatizadas sobre plantilla de integración reutilizada.
- Comprueba disponibilidad e independencia de instancias.
- Verifica que acelerar el setup no comparta datos entre casos.

### [test/png-sello.ts](test/png-sello.ts)

- Genera imágenes PNG controladas para pruebas del sello.
- Prepara variantes válidas e inválidas para la validación binaria.
- Facilita reproducir fallos de integridad sin utilizar archivos privados.

### [test/purge-solicitudes.test.ts](test/purge-solicitudes.test.ts)

- Pruebas automatizadas sobre programación de limpieza de IP.
- Comprueba inicio, periodicidad, no solapamiento y cierre.
- Permite revisar continuidad después de un fallo.

### [test/rbac-dinamico.test.ts](test/rbac-dinamico.test.ts)

- Pruebas automatizadas sobre administración dinámica de permisos.
- Comprueba unión de roles, revocación, mínimos y rollback.
- Permite reproducir escalada y restricciones de roles propios.

### [test/rbac-roles-acceso.test.ts](test/rbac-roles-acceso.test.ts)

- Pruebas automatizadas sobre separación entre Cobros y Finanzas.
- Comprueba permisos efectivos y acceso financiero del cobrador.
- Verifica que cobros.ver no conceda finanzas.ver.

### [test/recibo-cuenta-y-version.test.ts](test/recibo-cuenta-y-version.test.ts)

- Pruebas automatizadas sobre cuenta del recibo y versión de la API.
- Comprueba banco, alias, últimos dígitos, nulos y health.
- Permite revisar privacidad bancaria y versión probada.

### [test/reclamos-integration.test.ts](test/reclamos-integration.test.ts)

- Pruebas automatizadas sobre flujo integrado de reclamos.
- Comprueba altas, filtros, respuestas y pertenencia.
- Permite reproducir transiciones y respuestas simultáneas.

### [test/reclamos-schema.test.ts](test/reclamos-schema.test.ts)

- Pruebas automatizadas sobre entradas y transiciones de reclamos.
- Comprueba filtros, fechas, formulario y respuesta obligatoria.
- Sirve para identificar cuerpos y cambios de estado inválidos.

### [test/reference-inventory.ts](test/reference-inventory.ts)

- Obtiene el inventario esperado desde archivos de referencia DBA.
- Enumera tablas, vistas, rutinas y triggers para contrastar la reconstrucción.
- Detecta referencias incompletas sin fijar cifras que quedan obsoletas.

### [test/registro-juntas.test.ts](test/registro-juntas.test.ts)

- Pruebas automatizadas sobre registro supervisado de nuevas juntas.
- Comprueba solicitud pública, límites, duplicados y aprobación.
- Verifica que solicitar registro no cree directamente cuentas o juntas.

### [test/rol-codigo-automatico.test.ts](test/rol-codigo-automatico.test.ts)

- Pruebas automatizadas sobre códigos automáticos de rol.
- Comprueba nombres, códigos protegidos y resultados por junta.
- Detecta conflictos al crear o renombrar roles.

### [test/s1-cierre.test.ts](test/s1-cierre.test.ts)

- Pruebas automatizadas sobre operaciones administrativas de cierre del sprint 1.
- Comprueba detalle de cuenta, estado y restablecimiento administrativo.
- Permite revisar acceso y exclusión de hashes en respuestas.

### [test/security-policy.test.ts](test/security-policy.test.ts)

- Pruebas automatizadas sobre catálogo conocido de permisos.
- Comprueba códigos sin duplicados y formato modulo.accion.
- Detecta grupos retirados y divergencias de nombres.

### [test/security-runtime.test.ts](test/security-runtime.test.ts)

- Pruebas automatizadas sobre configuración del runtime de seguridad.
- Comprueba autenticación obligatoria, HTTPS, SMTP y destino.
- Permite reproducir fallos de arranque sin revelar secretos.

### [test/security.test.ts](test/security.test.ts)

- Pruebas automatizadas sobre seguridad integrada de la API.
- Comprueba sesiones, recuperación, cuentas, roles y aislamiento.
- Sirve de base para reproducir fallos de autenticación y acceso.

### [test/sello-recibo.test.ts](test/sello-recibo.test.ts)

- Pruebas automatizadas sobre ciclo del sello de junta.
- Comprueba PNG, permisos, ausencia, reemplazo y auditoría.
- Permite revisar caché de imagen y compensación ante fallos.

### [test/servicio-fixture.ts](test/servicio-fixture.ts)

- Prepara datos para pruebas de interrupciones y mantenimientos.
- Comparte recursos y operaciones de preparación del módulo.
- Ayuda a distinguir errores de negocio de precondiciones ausentes.

### [test/servicio-integration.test.ts](test/servicio-integration.test.ts)

- Pruebas automatizadas sobre interrupciones y mantenimientos integrados.
- Comprueba fechas de Honduras, filtros, estados y permisos.
- Permite reproducir el flujo real con referencia local.

### [test/servicio-schema.test.ts](test/servicio-schema.test.ts)

- Pruebas automatizadas sobre entradas y fotos del módulo Servicio.
- Comprueba firmas, dinero, fechas, filtros y parches.
- Detecta formatos inválidos antes de guardar un evento.

### [test/servicio-service.test.ts](test/servicio-service.test.ts)

- Pruebas automatizadas sobre reglas unitarias del servicio de agua.
- Comprueba calle, fechas, cierres y transiciones.
- Permite revisar por qué una modificación debe rechazarse.

### [test/setup-integration-template.ts](test/setup-integration-template.ts)

- Prepara una plantilla temporal del esquema DBA para integración.
- Comparte la ruta con workers para reducir reconstrucciones de PGlite.
- Ayuda a investigar fallos del setup global y diferencias entre instancias.

### [test/sprint1-integration.test.ts](test/sprint1-integration.test.ts)

- Pruebas automatizadas sobre montaje real de juntas, catálogos y distribución.
- Comprueba autorización, persistencia vigente y auditoría.
- Distingue runtime real de plugins aislados y calendario heredado.

### [test/suspension-reglas.test.ts](test/suspension-reglas.test.ts)

- Pruebas automatizadas sobre condiciones de suspensión.
- Comprueba mora mínima, suspensión forzada, motivo y estado.
- Permite revisar mensajes y marca de suspensión forzada.

### [test/talonario.test.ts](test/talonario.test.ts)

- Pruebas automatizadas sobre contrato del talonario anual.
- Comprueba meses pagados, parciales, pendientes y estimados.
- Permite revisar nulos, año, permisos y aislamiento.

### [test/tarifa-sin-excepcion.test.ts](test/tarifa-sin-excepcion.test.ts)

- Pruebas automatizadas sobre tarifa de perfil sin excepción.
- Comprueba cisterna, tercera edad, vigencia y tipo aplicable.
- Permite comparar una excepción con el resultado del perfil.

### [test/tarifas-cancelacion.test.ts](test/tarifas-cancelacion.test.ts)

- Pruebas automatizadas sobre cancelación de tarifas.
- Comprueba historial, vigencias y bloqueo por cargos vigentes.
- Verifica que una tarifa cancelada no se edite o cancele nuevamente.

### [test/tarifas-correccion.test.ts](test/tarifas-correccion.test.ts)

- Pruebas automatizadas sobre corrección de tarifas existentes.
- Comprueba monto, tipo y fechas cuando hay cargos emitidos.
- Permite reproducir cambios seguros y conflictos sin estado parcial.

### [test/tipos-pg.test.ts](test/tipos-pg.test.ts)

- Pruebas automatizadas sobre compatibilidad de tipos PostgreSQL.
- Comprueba lecturas de bigint y numeric como texto.
- Detecta casos que pasan en PGlite y fallan con pg.

### [test/transaction-options.test.ts](test/transaction-options.test.ts)

- Pruebas de las opciones de transacción de `withActor` (aislamiento y `lock_timeout`).
- Comprueba que se apliquen antes del primer query y que el comportamiento por defecto no cambie.
- Protege a los módulos existentes que no piden opciones.

### [test/validation.test.ts](test/validation.test.ts)

- Pruebas automatizadas sobre validación y serialización Zod HTTP.
- Comprueba cuerpos, consultas y omisión de campos ajenos.
- Permite comparar rutas de error y contrato recibido por el cliente.

