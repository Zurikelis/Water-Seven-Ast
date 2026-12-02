# Water 7 — Gestión de juntas de agua

Proyecto universitario de Seminario de Vinculación. Contiene frontend React, API Fastify y acceso a PostgreSQL en Neon. El plan de entregas Water 7 sigue siendo la referencia del equipo.

## Documentación

| Documento | Para qué sirve |
| --- | --- |
| **Este README** | Instalación, inicio rápido y estado general |
| **[RULES.md](RULES.md)** | Reglas de trabajo del equipo: carriles por área, permisos, pull requests, QA. **Leer antes de contribuir** |
| **[Backend: guía de archivos para QA](Backend/README.md)** | Propósito de cada archivo de código, pruebas, scripts, configuración y referencias del Backend |
| **[Guía técnica](docs/GUIA_TECNICA.md)** | API, seguridad, BD, pruebas, pendientes y despliegue |
| **[Diccionario de datos](docs/base-de-datos/)** | Tablas, columnas, reglas, vistas, funciones y triggers de la base, documento del DBA (v8, 23 de noviembre) |
| **[SPEC.md](SPEC.md)** | Contrato del producto: objetivo, restricciones, interfaces, invariantes y bugs |
| **[Bitácora](docs/BITACORA.md)** | Historial de cambios, lo más reciente arriba |
| **[docs/solicitudes/](docs/solicitudes/)** | Solicitudes de traspaso entre áreas, una carpeta por área destino |
| **[docs/analisis/](docs/analisis/)** | Análisis completos, una carpeta por área, con timestamp en el nombre |

`CLAUDE.md`, `AGENTS.md`, `FORMAT.md`, `Frontend/CLAUDE.md` y las carpetas de skills son instrucciones para herramientas de IA.

La documentación propia de [Frontend](Frontend/README.md) y sus lineamientos se conservan por separado. El [README de Backend](Backend/README.md) contiene el catálogo de archivos para QA, con tres líneas por archivo.

## Estado del proyecto

Resumen actualizado al **23 de noviembre de 2026**, contrastado con el código local y la [bitácora](docs/BITACORA.md). El Backend integra los bloques de los sprints 1 a 3. La presencia de una funcionalidad en el repositorio no implica que esté desplegada en todos los entornos ni aceptada por QA.

| Bloque | Estado registrado |
| --- | --- |
| API base | Fastify, Zod, CORS, errores estándar y OpenAPI integrados |
| Seguridad y administración | Login/logout, refresh, recuperación, cambio inicial, perfil, usuarios, roles y permisos dinámicos por junta |
| Juntas y catálogos | Juntas, configuración, sectores, calles, tipos y tarifas; corrección y cancelación de tarifas con protección del historial |
| Distribución de agua | Calendario por fecha, configuración del ciclo y generación de turnos; el calendario semanal heredado no es el flujo vigente |
| Operación y cobros | Abonados, conexiones, cargos, mensualidades, caja, pagos, verificación, anulación, morosos, suspensiones y reconexiones |
| Consultas y reintentos de cobro | Previa de emisión, talonario anual, tarifa por conexión y sus excepciones, e idempotencia del registro de pagos |
| Finanzas | Cuentas, categorías, mapeos, movimientos, saldos de corte e informes; conciliación de saldos existente separada del nuevo módulo de conciliaciones |
| Servicio y reclamos | Interrupciones, mantenimientos, reclamos, respuestas y fotografías con permisos y validaciones |
| Dashboard | Indicadores mensuales, pagos por día y principales conexiones morosas |
| Registro e invitaciones | Solicitud pública de nuevas juntas con aprobación supervisada; invitaciones para ingresar a juntas existentes |
| Fotos y recibos | Foto de perfil privada, sello de junta y datos de cuenta en el recibo; requieren esquema y almacenamiento configurados por entorno |
| Auditoría | Operación y bitácora en la misma transacción; filtros por módulo, persona y categoría, resumen por actor y detalle antes/después en operaciones cubiertas |
| Frontend | Pantallas de administración, operación, cobros, finanzas, servicio y reclamos; avances de UX y reportes registrados por módulo en la bitácora |
| Conciliaciones | API y pantallas conectadas sobre el SQL 028 (PR #53): historial, asistente de 6 pasos (cuenta, caja con arqueo o banco), detalle con auxiliar de bancos, reemplazo explícito, idempotencia y reportes con dato no disponible en lugar de ceros. Reglas V69–V73. SQL 026–028 en development, QA y producción (comprobado el 24 de noviembre) |
| Base de referencia | `Backend/src/db/generated-development/` y `Backend/database/reference/development-behavior.sql`; actualización 028 registrada el 23 de noviembre. Los fixtures reconstruyen esta referencia en bases desechables |
| Última verificación Backend registrada | 23 de noviembre: 756 pruebas pasadas y 13 omitidas con el módulo de conciliaciones; después, la suite SQL de conciliaciones 11/11 tras B63–B64. E2E: 241 pasadas y 9 fallidas en reportes de Frontend (aviso enviado). No se ejecutaron nuevamente al actualizar este README |

**La aceptación de QA sigue pendiente.** Las verificaciones locales y las pruebas de humo históricas tienen alcances distintos. Las pruebas E2E recientes están registradas por módulo en la bitácora; no se atribuye aquí un resultado único de toda la suite actual ni un estado de CI remoto sin comprobarlo.

Para identificar cada archivo y su utilidad al reproducir defectos, consultar el [catálogo de Backend para QA](Backend/README.md).

### Pendientes principales

- **Conciliaciones:** el DBA debe confirmar el orden de bloqueos frente a pagos y gastos (D5); 026–028 ya están en los tres entornos; falta la aceptación de QA. La solicitud vigente está en el [índice de traspasos](docs/solicitudes/INDICE.md).
- **Rendimiento de pagos (B7):** medición coordinada en Render/Neon, diferida por el responsable; no se considera resuelta por las pruebas funcionales locales.
- **Entornos:** verificar que cada despliegue tenga el esquema DBA requerido y la configuración de correo y almacenamiento de su propio entorno.
- **Aceptación:** revisar con QA recorridos, permisos negativos, aislamiento, errores y evidencia de concurrencia real. La suite `operacion-concurrencia.test.ts` se omite sin PostgreSQL local configurado mediante `TEST_DATABASE_URL`.

El detalle de tareas y restricciones vive en [SPEC.md](SPEC.md), los acuerdos entre áreas en [docs/solicitudes/](docs/solicitudes/) y los resultados de cada entrega en la [bitácora](docs/BITACORA.md).

## Cómo trabajamos

- **Carriles:** Frontend, Backend, DBA, QA y Docs/CI. Cada quien modifica solo su área; si necesita algo de otra, abre una solicitud en `docs/solicitudes/<area>/`.
- **Ramas y PR:** todo desarrollo entra por pull request a `develop`, aceptado por el coordinador de Backend o Frontend. Solo la coordinadora de QA abre y acepta el PR de `develop` a `main`, tras validar. Nadie hace push directo.
- **IA:** no hace commits, PR ni cambios de infraestructura; pregunta ante la duda y planea antes de ejecutar. Detalle en [RULES.md](RULES.md).

## Stack

| Capa | Tecnologías |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| Backend | Node.js 24, TypeScript, Fastify 5, Zod, OpenAPI/Swagger |
| Datos | PostgreSQL en Neon, Drizzle ORM/Kit, pg y SQL parametrizado |
| Seguridad | JWT con jose, Argon2id, refresh HttpOnly y rate limiting |
| Correo | Nodemailer y SMTP |
| Archivos privados | Almacenamiento compatible con S3, enlaces temporales para fotos y entrega binaria de sellos |
| Pruebas y automatización | Vitest, PGlite, Playwright/Chromium, Oxlint, Husky y GitHub Actions |

## Instalar

Con Node.js 24, npm y Git, ejecutar desde la raíz:

```sh
npm ci
npm run setup
```

En PowerShell se puede usar `npm.cmd` si una política bloquea `npm.ps1`. Crear archivos de entorno desde los ejemplos solo si no existen; no sobrescribir credenciales locales. No versionar `.env`, `.env.local` ni `Backend/.local/`.

## Iniciar con Neon development

Configurar `Backend/.env` desde `Backend/.env.example`, con `DATABASE_URL_DEV`, `DATABASE_URL_DIRECT_DEV` y `JWT_SECRET` privados. Usar `NODE_ENV=development`, `DB_TARGET=dev`, `CORS_ORIGINS=http://localhost:5174,http://localhost:3000` y `AUTH_FRONTEND_URL=http://localhost:5174`. La [guía](docs/GUIA_TECNICA.md#configuracion) amplía las variables de configuración.

`DB_TARGET=dev|qa|prod` selecciona las variables `DATABASE_URL_DEV|QA|PROD` y sus variantes `DATABASE_URL_DIRECT_DEV|QA|PROD`. Si se omite, se deriva de `NODE_ENV`; una conexión faltante no se sustituye por la de otro destino. La introspección `db:pull` está restringida a development.

En `Frontend/.env.local`:

```dotenv
VITE_API_URL=http://localhost:3000
```

Iniciar cada servicio en una terminal:

```sh
npm --prefix Backend run dev
```

```sh
npm --prefix Frontend run dev -- --host localhost --port 5174 --strictPort
```

| Servicio | URL |
| --- | --- |
| Login | http://localhost:5174/login |
| Swagger | http://localhost:3000/docs/ |
| OpenAPI JSON | http://localhost:3000/docs/json |
| Health | http://localhost:3000/health |

Usar una cuenta de aplicación autorizada; no confundirla con las credenciales de conexión a PostgreSQL. Sin `FRONTEND_DIST`, la API no sirve la web en `/`: un 404 allí no significa que esté apagada. Si se configura `API_PREFIX`, Swagger y las rutas de negocio usan ese prefijo; `/health` permanece en la raíz.

El registro público en `/registro` solicita la creación de una nueva junta y requiere aprobación del superadmin. No permite entrar libremente a una junta existente: ese ingreso se realiza por invitación; las cuentas también pueden crearse desde la administración autorizada.

## Iniciar demo sin Neon

Cambiar `VITE_API_URL` a `http://localhost:3001` y ejecutar `npm --prefix Backend run dev:security-demo`. Iniciar el frontend igual que arriba. Swagger queda en el puerto 3001.

La primera ejecución genera `Backend/.local/security-demo-development/credentials.json`. Copiar solo `password` para ingresar con `demo.root`, `demo.admin_a`, `demo.admin_b` o `demo.tesorero`; `jwtSecret` es interno. Esas cuentas pertenecen únicamente a la demo local. Ver [recorridos manuales](docs/GUIA_TECNICA.md#pruebas-manuales).

## Verificar

```sh
npm run check
npm run test:e2e
```

`npm run check` ejecuta tipos, pruebas y compilación de Backend, más lint y compilación de Frontend. Las E2E se ejecutan por separado. Para comprobar únicamente Backend: `npm run check:backend`.

Para E2E, instalar Chromium una vez con `npx playwright install chromium` desde `Frontend/`. Playwright inicia API 3101 y frontend 5184 con una base embebida aislada por ejecución; no utiliza Neon ni los datos de la demo manual. Los puertos deben estar disponibles.

Las pruebas de integración Backend usan PGlite por defecto. Para las pruebas de concurrencia entre conexiones reales, `TEST_DATABASE_URL` debe apuntar exclusivamente al servidor PostgreSQL local permitido en `localhost:55432/postgres`; no se utilizan credenciales cloud. Los resultados omitidos deben distinguirse de los aprobados.

Husky verifica Backend y Frontend antes del commit. [GitHub Actions](.github/workflows/ci.yml) ejecuta Backend, Frontend y E2E en push/PR; las E2E se dividen en tres fragmentos y un check final `E2E` reúne sus resultados. Bloquear merges requiere reglas de protección activas. [Detalle de pruebas y CI](docs/GUIA_TECNICA.md#pruebas).

## Despliegue y entornos

La bitácora del **14 de noviembre de 2026** registra la reconfiguración de la API de producción en Render y una prueba de humo de **22/22** contra `https://api.water-7.site`, con API y web como servicios separados. Es evidencia histórica de ese despliegue; no confirma que el código local actual esté publicado ni sustituye la aceptación de QA.

La relación de entrega es `develop` para QA y `main` para la versión estable. Antes de desplegar un módulo, el DBA debe haber aplicado su esquema requerido en la rama Neon correspondiente. Cada servicio debe seleccionar su `DB_TARGET` y disponer de sus propios secretos, correo y almacenamiento. El código también permite servir Frontend compilado desde Fastify con `FRONTEND_DIST` y `API_PREFIX`; esa capacidad no implica que sea la configuración remota activa.

El estado remoto no se consultó al actualizar este README. Ver [guía técnica de despliegue](docs/GUIA_TECNICA.md#despliegue) para las alternativas documentadas y la [bitácora](docs/BITACORA.md) para cambios y verificaciones realizados.

## Estructura

```text
Backend/src/                    API, seguridad, módulos y auditoría
Backend/README.md               Catálogo de archivos y orientación para QA
Backend/scripts/                Diagnósticos, introspección y demo local
Backend/test/                   Pruebas unitarias y SQL/HTTP
Backend/src/db/generated-development/  Contrato DBA vigente
Backend/database/reference/     Comportamiento SQL para fixtures
Frontend/src/                   Interfaz React
Frontend/e2e/                   Pruebas Playwright
.github/workflows/              CI
.husky/                         Verificación antes del commit
RULES.md                        Reglas de trabajo del equipo
SPEC.md                         Contrato del producto: invariantes, tareas pendientes y bugs
docs/GUIA_TECNICA.md            Referencia técnica central
docs/BITACORA.md                Historial de cambios
docs/solicitudes/<area>/        Traspasos entre áreas
docs/analisis/<area>/           Análisis completos con timestamp
```
