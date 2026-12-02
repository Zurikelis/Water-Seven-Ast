# Water 7 — Guía técnica del proyecto

Documento de consulta de Backend y operación. Reúne API, seguridad, base de datos, configuración, pruebas, cierre del sprint y propuesta de despliegue. El [README](../README.md) contiene la instalación rápida y el estado resumido. Actualización de integración Frontend y evidencias locales: 16 de noviembre de 2026.

## Índice

- [Configuración y comandos](#configuracion)
- [API y contratos](#api)
- [Seguridad y autorización](#seguridad)
- [Base de datos y coordinación DBA](#base-de-datos)
- [Pruebas automáticas y CI](#pruebas)
- [Pruebas manuales](#pruebas-manuales)
- [Cierre del sprint y pendientes](#cierre)
- [Despliegue de develop y main](#despliegue)
- [Mantenimiento y antecedentes](#mantenimiento)

<a id="configuracion"></a>

## Configuración y comandos

Todos los comandos siguientes parten de la raíz del repositorio, salvo indicación contraria. Requisitos: Node.js 24, npm y Git. En PowerShell, si una política impide ejecutar `npm.ps1`, usar `npm.cmd`.

```sh
npm ci
npm run setup
```

`npm ci` instala las herramientas compartidas y activa Husky. `setup` instala Backend y Frontend desde sus archivos de bloqueo. Cada integrante debe ejecutar la instalación de la raíz para activar su hook local.

Crear `Backend/.env` a partir de [Backend/.env.example](../Backend/.env.example) únicamente si no existe; conservar las credenciales locales existentes. `Frontend/.env.local` contiene la URL pública de la API, nunca secretos. Ambos archivos están ignorados por Git.

| Variable de Backend | Uso o valor inicial |
| --- | --- |
| `NODE_ENV` | `development` por defecto; admite `test` y `production` |
| `HOST`, `PORT` | Por defecto `0.0.0.0` y `3000` |
| `DATABASE_URL_DEV`, `DATABASE_URL_DIRECT_DEV` | Conexiones con pooling y directa de Neon development |
| `DATABASE_URL_PROD`, `DATABASE_URL_DIRECT_PROD` | Conexiones con pooling y directa de Neon production |
| `JWT_SECRET` | Clave privada de al menos 32 caracteres; generar con `security:key` |
| `CORS_ORIGINS` | Orígenes exactos separados por comas; sin ruta ni barra final |
| `AUTH_FRONTEND_URL` | Origen del frontend, incluido en CORS; HTTPS en producción |
| `AUTH_COOKIE_SAME_SITE` | `lax` por defecto; admite `strict` y `none`; `none` exige ejecución de producción con HTTPS |
| `AUTH_ACCESS_SECONDS` | 900: acceso JWT de 15 minutos |
| `AUTH_SESSION_SECONDS` | 28800: sesión absoluta de 8 horas |
| `AUTH_IDLE_SECONDS` | 1800: inactividad de 30 minutos |
| `AUTH_RESET_SECONDS` | 900: recuperación de 15 minutos |
| `BODY_LIMIT` | 1048576 bytes por defecto |
| `EXPOSE_ERRORS` | `false`; no habilitar exposición interna en producción |
| `SMTP_HOST`, `SMTP_PORT` | Servidor de correo; puerto inicial 587 |
| `SMTP_USER`, `SMTP_PASSWORD` | Configurar ambos o ninguno, según el proveedor |
| `SMTP_FROM` | Remitente; producción exige uno válido y un servidor SMTP |

**Selección actual:** `DB_TARGET=dev|qa|prod` elige el destino de datos. Si se omite, `NODE_ENV=development/test` usa DEV y `production` usa PROD como antes. Nunca sustituye una conexión por la de otro destino, ni una agrupada por una directa. Las conexiones directa y con pooling deben corresponder a la misma base autorizada. Ver la configuración completa de despliegue más abajo.

Para la web local conectada a Neon development:

```dotenv
# Backend/.env: fragmento público de configuración; conservar conexiones y JWT privados.
NODE_ENV=development
HOST=127.0.0.1
PORT=3000
CORS_ORIGINS=http://localhost:5174,http://localhost:3000
AUTH_FRONTEND_URL=http://localhost:5174
```

```dotenv
# Frontend/.env.local
VITE_API_URL=http://localhost:3000
```

Iniciar cada servicio en una terminal:

```sh
npm --prefix Backend run dev
```

```sh
npm --prefix Frontend run dev -- --host localhost --port 5174 --strictPort
```

La API compilada se construye con `npm --prefix Backend run build` y se ejecuta con `npm --prefix Backend start`. Ese modo requiere recompilar y reiniciar después de cambiar código. El frontend usa `npm --prefix Frontend run build`; `preview` sirve para revisar localmente esa compilación.

| Herramienta | Comando desde la raíz |
| --- | --- |
| Generar JWT local si falta, sin imprimirlo | `npm --prefix Backend run security:key` |
| Comprobar conexión/tablas en solo lectura | `npm --prefix Backend run db:check` |
| Verificar contrato requerido, triggers, FK y exclusión de tarifas | `npm --prefix Backend run security:check` |
| Introspectar development y normalizar referencia local | `npm --prefix Backend run db:pull` |
| Iniciar demo PostgreSQL embebida en 3001 | `npm --prefix Backend run dev:security-demo` |
| Humo HTTP sobre demo ya iniciada | `npm --prefix Backend run smoke:security-demo` |
| Tipos de herramientas/backend | `npm --prefix Backend run typecheck` |
| Tipos, pruebas y build backend | `npm run check:backend` |
| Oxlint, tipos y build frontend | `npm run check:frontend` |
| Todas las verificaciones del hook | `npm run check` |
| Navegador con PostgreSQL aislado | `npm run test:e2e` |

<a id="api"></a>

## API y contratos

Development: [Swagger](http://localhost:3000/docs/), [OpenAPI JSON](http://localhost:3000/docs/json) y [health](http://localhost:3000/health). La demo utiliza las mismas rutas en el puerto 3001. La raíz `/` no tiene página y puede responder 404; `/health` no reemplaza una validación funcional de BD.

`src/app.ts` configura Fastify, Zod, errores, CORS y OpenAPI. `src/security/routes.ts` registra seguridad y el módulo integrado `src/modules/juntas/integrated.routes.ts`. Este último ejecuta los servicios y repositorios adaptados usando la conexión de la transacción autenticada. Las fábricas de rutas anteriores permanecen para pruebas aisladas/referencia y no se montan en el servidor principal.

Las rutas siguientes se muestran sin prefijo. `API_PREFIX` permite montarlas bajo `/api` u otro prefijo configurado; también mueve OpenAPI y el path de la cookie. `/health` permanece siempre en la raíz. Sin esa variable se conservan las rutas actuales.

### Autenticación, usuarios y roles

| Método y ruta | Contrato |
| --- | --- |
| `POST /auth/login` | `{login,password}`; access token, usuario y contexto de junta |
| `POST /auth/refresh` | Rota la cookie HttpOnly; exige Origin permitido |
| `POST /auth/logout` | Revoca sesión; exige bearer y Origin permitido |
| `GET /auth/me` | Cuenta, roles y capacidades vigentes |
| `PATCH /auth/me` | `firstName,lastName` y secundarios opcionales; conserva sesión |
| `POST /auth/change-password` | `{currentPassword,newPassword}`; revoca sesiones |
| `POST /auth/forgot-password` | `{email}`; respuesta genérica 202 |
| `POST /auth/reset-password` | `{token,newPassword}`; un uso y revocación |
| `GET /juntas` | `{id,name,active}[]`, filtrado por acceso; un solo contrato para el selector |
| `GET/POST /juntas/:juntaId/usuarios` | Listado paginado / creación administrativa con contraseña temporal |
| `PATCH /juntas/:juntaId/usuarios/:usuarioId` | Edición autorizada de la cuenta |
| `PATCH /juntas/:juntaId/usuarios/:usuarioId/estado` | `{active}`; estado y revocación de sesiones |
| `PUT /juntas/:juntaId/usuarios/:usuarioId/roles` | `{roleIds}`; roles activos de la misma junta |
| `GET /juntas/:juntaId/roles` | Catálogo local y capacidades |
| `GET /roles` | Catálogo global exclusivo de superadmin |
| `POST /roles`, `PUT /roles/:rolId`, `PATCH /roles/:rolId/estado` | Superadmin o administrador exacto de su junta, con el permiso correspondiente |
| `PUT /roles/:rolId/permisos` | Reemplazo idempotente de asignaciones sin escalada ni edición de roles propios |
| `GET /permisos` | Catálogo de BD de solo lectura; superadmin o cuenta con roles.ver |
| `GET /usuarios`, `PATCH /usuarios/:usuarioId` | Cuentas globales, exclusivo de superadmin |

Crear cuenta requiere `dni,username,email,firstName,lastName,password,roleIds`; `middleName` y `secondLastName` son opcionales. DNI exige 13 dígitos y las respuestas lo enmascaran. Las respuestas incluyen nombres separados, `name` compuesto y `juntaId`. No se acepta una bandera `superadmin` ni cambiar la junta de una cuenta.

Crear/editar un rol requiere `juntaId,code,name,description?`. Código y junta son inmutables al editar. No existen rutas de membresías compartidas ni de alta/edición de códigos del catálogo; sus asignaciones se reemplazan en `PUT /roles/:rolId/permisos` con `{permisos}`. Un rol nuevo nace sin permisos. Los listados paginados de usuarios usan `limit` (1–100; inicial 25) y `offset`.

### Juntas, configuración, catálogos y bitácora

Todas estas rutas requieren bearer. `:registroId` representa el ID del recurso nombrado en esa ruta.

| Método y ruta | Uso |
| --- | --- |
| `POST /juntas` | Crear junta, superadmin, 201 |
| `GET/PATCH /juntas/:juntaId` | Consultar/editar datos generales |
| `PATCH /juntas/:juntaId/estado` | `{activa:boolean}`, superadmin, 204 |
| `GET/PUT/PATCH /juntas/:juntaId/configuracion` | Consultar/reemplazar/editar configuración |
| `GET/POST /juntas/:juntaId/sectores` | Listar/crear sectores |
| `PATCH /juntas/:juntaId/sectores/:registroId` | Editar sector |
| `PATCH /juntas/:juntaId/sectores/:registroId/estado` | `{activo:boolean}`, 204 |
| `GET/POST /juntas/:juntaId/calles` | Listar/crear calles; GET admite `sectorId` |
| `PATCH /juntas/:juntaId/calles/:registroId` | Editar calle |
| `PATCH /juntas/:juntaId/calles/:registroId/estado` | `{activo:boolean}` o `{activa:boolean}`, 204 |
| `GET/POST /juntas/:juntaId/tipos-tarifa` | Listar/crear tipos |
| `PATCH /juntas/:juntaId/tipos-tarifa/:registroId` | Editar tipo |
| `PATCH /juntas/:juntaId/tipos-tarifa/:registroId/estado` | `{activo:boolean}`, 204 |
| `GET/POST /juntas/:juntaId/tarifas` | Listar/crear tarifas; GET admite `tipoTarifaId` |
| `GET /juntas/:juntaId/tipos-tarifa/:registroId/tarifas` | Historial del tipo |
| `PATCH /juntas/:juntaId/tarifas/:registroId` | Editar tarifa y/o vigencia |
| `GET /juntas/:juntaId/bitacora` | Consulta filtrada por junta |
| `GET /bitacora` | Consulta global exclusiva de superadmin |
| `GET /juntas/:juntaId/calendario` | Turnos por fecha; filtros y paginación |
| `POST /juntas/:juntaId/calendario` | Programar turno de un sector activo, 201 |
| `PATCH /juntas/:juntaId/calendario/:registroId` | Editar turno que sigue programado |
| `PATCH /juntas/:juntaId/calendario/:registroId/estado` | `{estado:"cancelada"}`; conserva historial |
| `GET/PUT /juntas/:juntaId/calendario/configuracion` | Consultar/guardar ciclo de distribución |
| `POST /juntas/:juntaId/calendario/generar` | `{desde,hasta}`; respuesta `{generados}` |

Altas de catálogos: 201. Cambios de estado: 204. El resto: 200. Swagger declara respuestas y errores por operación.

| Recurso | Campos y reglas de persistencia |
| --- | --- |
| Junta | `nombre`, `direccion`, `personeriaJuridica`, `telefono`, `correo`, `logoBase64`, `activa`. Logo base64 hasta 350000 caracteres, almacenado como `bytea`. Se rechazan `departamento`, `municipio` y `logoUrl`, ausentes de la BD vigente. |
| Configuración | `mesesSuspension` positivo, `diaVencimientoMes` de 1–28 y costos `costoReconexion,costoPegue`. Se guarda dentro de `juntas`; importes `numeric(12,2)`, respuestas como cadenas decimales. `moneda` es HNL fijo; USD se rechaza. DBA eliminó multa por inasistencia y reposición de talonario; el usuario confirmó su retiro el 5 de noviembre. Sus campos/alias se rechazan y ya no aparecen en el formulario. |
| Sector | `nombre`, `activo?`; pertenece a la junta de la ruta. |
| Calle | `nombre`, `sectorId` obligatorio, `activa?`. La junta se verifica mediante el sector; no existe `calles.junta_id`. |
| Tipo de tarifa | `nombre`, `codigo?`, `descripcion?`, `activo?`, `requiereTerceraEdad?`, `requiereCisterna?`. Los requisitos son booleanos, inicialmente false, y aparecen en el formulario. DBA permite solo un tipo activo por cada combinación de ambos requisitos dentro de una junta; duplicados devuelven 409. Código estable autogenerado si se omite. |
| Tarifa | `tipoTarifaId`, `montoMensual` positivo y de hasta dos decimales, `vigenteDesde`, `vigenteHasta?` o null. La junta se verifica mediante el tipo; fechas reales y ordenadas, sin periodos superpuestos. Los extremos de vigencia son inclusivos. |

Se normalizan alias antiguos de configuración (`mesesMora`, `diaVencimiento`) y tarifa (`tipoId`, `monto`, `desde`, `hasta`). Se rechaza mezclar alias y nombre canónico, campos desconocidos y PATCH vacío. Aunque sea superadmin, el actor no puede introducir relaciones entre recursos de distintas juntas ni otro `juntaId` en el cuerpo.

Bitácora: filtros `limit` (1–100; inicial 25), `offset`, `usuarioId`, `accion`, `tabla`, `desde`, `hasta`; fechas ISO con zona y rango ordenado. Orden descendente por ID; bigint como cadenas. `detalle` solo devuelve `module`, `fields`, `roleIds` y `active`. No hay API de edición/borrado de auditoría.

La pantalla de alta de tipo envía `tarifaInicial:{montoMensual,vigenteDesde}` opcional en el mismo POST: tipo, tarifa y auditoría se guardan en una transacción. Para una nueva tarifa, `reemplazarVigente:true` cierra la tarifa abierta del tipo el día anterior al nuevo inicio; exige una fecha posterior y la nueva tarifa sin fecha final. Si falla la creación o la auditoría, se revierte también el cierre. El POST sin esa opción conserva la validación habitual contra traslapes.

### Calendario de distribución del Sprint 1

El Plan de Sprints Water 7 incluye calendario dentro de catálogos del Sprint 1 (páginas 5–6). La integración usa `distribucion_programada` y `sp_distribucion_generar(integer,date,date)`, presentes en la referencia DBA actual; sustituye el contrato semanal antiguo sin crear tablas ni aplicar SQL a Neon.

- Permisos: `catalogos.ver` para consulta y `catalogos.editar` para programación; política administrativa vigente, sin conceder permisos nuevos a fontanero/tesorero.
- Turno: `sectorId`, `fecha` real `YYYY-MM-DD`, `horaInicio`, `horaFin` (`HH:MM` o `HH:MM:SS`) y `observaciones?` hasta 200 caracteres. Sector activo de la junta; final posterior al inicio dentro del mismo día. Fechas y horas civiles se mantienen sin convertirlas a UTC. Momentos de ejecución real conservan `timestamptz` de DBA, solo lectura aquí.
- Consulta: `desde`/`hasta` obligatorios, ordenados y hasta 366 días inclusivos; `sectorId?`, `estado?`, `limit` 1–100 (25 inicial) y `offset`. Estados consultables: programada, en_curso, completada, cancelada. UI pagina de 25 en 25.
- Edición/cancelación solo para estado `programada`. Cancelar no borra ni reactiva el registro. La combinación exacta sector/fecha/inicio permanece reservada por el índice DBA incluso después de cancelar.
- Ciclo: `cicloDias` entero 1–30, `horasTurno` decimal positivo hasta 24 y dos decimales, `fechaBase`, `horaInicio`. Guardar configuración no recalcula ni reemplaza turnos existentes.
- Generación: función DBA distribuye sectores activos en orden de ID, un turno por sector en cada ciclo, desde la fecha base. Repetir el mismo ciclo/rango no duplica turnos. Una configuración nueva puede generar horarios distintos: si se superponen con turnos no cancelados, se rechaza y revierte el lote completo.
- Los turnos generados deben terminar antes de medianoche; se valida este límite antes de llamar la función, porque el cast DBA de 24:00 a `time` daría 00:00 y violaría el orden de horas.
- Las rutas serializan cambios por junta y auditan dentro de la misma transacción: CONFIGURAR_DISTRIBUCION, CREAR_TURNO, EDITAR_TURNO, CANCELAR_TURNO y GENERAR_DISTRIBUCION. Las comprobaciones de arranque incluyen las columnas y función utilizadas.

Alcance completado: programación y administración del calendario. Registrar inicio/finalización real de suministro y conceder acceso a operadores requiere el bloque de operaciones; no se habilita automáticamente por existir funciones DBA para ello.

Frontend ofrece edición de datos/configuración desde Mis juntas y accesos Catálogos/Bitácora en el menú según permisos. Los formularios esperan la respuesta de guardado, conservan campos ante errores y ocultan datos del contexto anterior al cambiar junta. La bitácora muestra IDs de usuario reales, filtros, páginas de 25 y exportación de la página visible; no inventa nombres ni roles históricos. El logo sigue disponible mediante API, sin editor de imagen en esta pantalla.

### Reclamos, solicitudes y consultas

Módulo `src/modules/reclamos/`, registrado en `registerOperacion`: rutas JSON con `createGuardedRoute`, foto con plugin binario como Servicio. Usa la tabla DBA `reclamos` sin modificar el esquema. **No desplegar en ningún entorno hasta que el DBA aplique el script 019** (permisos `reclamos.*`, V56 y T36). El catálogo queda en 32 códigos, unión de las cargas 018 y 019.

Todas las rutas son relativas a `API_PREFIX`, bajo `/juntas/:juntaId`, con bearer y autorización por junta:

| Método y ruta | Permiso | Respuesta |
|---|---|---|
| `GET /reclamos` | `reclamos.ver` | 200 `{items,total,resumen}` |
| `GET /reclamos/:registroId` | `reclamos.ver` | 200 detalle |
| `POST /reclamos` | `reclamos.crear` | 201 detalle |
| `PATCH /reclamos/:registroId` | `reclamos.crear` | 200 detalle |
| `POST /reclamos/:registroId/respuesta` | `reclamos.responder` | 200 detalle |
| `GET /reclamos/:registroId/foto` | `reclamos.ver` | 200 binario o 404 sin foto |
| `PUT /reclamos/:registroId/foto` | `reclamos.crear` | 200 detalle |

Categorías `reclamo|solicitud|consulta`; tipos `fuga|sin_agua|calidad|cobro|derrame|valvula|distribucion|otro`. Alta estricta `{categoria,tipo,descripcion,conexionId?,datosFormulario?}`: descripción recortada 1–500, conexión de la junta o 404, sin conexión se usa la junta de la ruta. `datosFormulario` es objeto plano de hasta 20 claves con valores texto ≤200, número finito o booleano. Estado inicial abierto; actor y fecha fijados por servidor. PATCH parcial no vacío con esos mismos campos, solo en abierto; `conexionId:null` desvincula y `datosFormulario` reemplaza el objeto completo.

Lista con `categoria,tipo,estado,conexionId,q,desde,hasta,limit,offset`. `q` literal (1–100) en descripción, código y nombre de abonado; `%`, `_` y `\` escapados. Fechas civiles inclusivas de Honduras; rango invertido → 400. Páginas de 25 (máximo 100), offset inicial 0. Total con mismos filtros incluso página vacía; orden fecha DESC e ID DESC. Resumen `{abiertos,enProceso,resueltos,rechazados}` global de la junta, independiente de filtros.

Detalle con `{reclamoId,conexionId,conexionCodigo,abonadoNombre,categoria,tipo,descripcion,estado,fecha,respuesta,fechaRespuesta,respondidoPor,usuarioId,tieneFoto,datosFormulario}`: nulos explícitos e instantes ISO con zona. Nunca incluye la foto. Respuesta `{estado,respuesta?}`: abierto → en_proceso/resuelto/rechazado; en_proceso → resuelto/rechazado; repetir o reabrir finales → 409. Resolver/rechazar exige texto 1–500, fija actor y `now()`; en proceso con texto fija actor sin fecha, sin texto deja respuesta/actor/fecha nulos. Bloqueo `FOR UPDATE` antes de validar transición; edición fuera de abierto → 409.

Foto única, binario crudo JPEG/PNG/WebP hasta 2 MiB, MIME y firma comprobados (415/413/400). PUT solo en abierto/en_proceso, finales → 409. GET con `no-store`, `nosniff` y MIME detectado. Descarga autenticada para generar un Blob en Frontend. Cada cambio y su auditoría (`CREAR_RECLAMO`, `EDITAR_RECLAMO`, `RESPONDER_RECLAMO`, `FOTO_RECLAMO`) comparten transacción; detalle solo con nombres de campos, sin descripción/respuesta completas ni imagen.

Contrato y criterios Frontend: [solicitud de integración](solicitudes/frontend/2026-11-15T14-34-05-contrato-reclamos.md). Pestaña de conexión integrada: categoría y tipo separados, cuatro estados, edición abierta, respuesta y una foto binaria. Un alta persistida cuya foto falla conserva su ID y reintenta solo la foto; 409 conserva el formulario y refresca el estado. B49 resuelta con referencia regenerada por DBA (tipo varchar(500)); alta y edición de distribucion verificadas sin truncar. Aceptación QA pendiente. V62 confirmada por el responsable el 15 de noviembre.

### Conciliaciones

Módulo `src/modules/conciliaciones/` (PR #50 lecturas, #51 generación, integrados en #53), registrado con `registerConciliaciones` desde `security/routes.ts`. Usa el SQL 027/028 del DBA sin modificar el esquema: `fn_generar_conciliacion` (9 parámetros, idempotencia incluida), `fn_conciliacion_previa`, `fn_conciliacion_problemas`, `fn_conciliacion_vigente`, `fn_cuentas_del_mes`, `vw_conciliaciones*` y `vw_recaudacion_mensual*`. Reglas V69–V73 en SPEC.

**Requisito de despliegue:** desplegar en un entorno solo después de que el DBA aplique 026, 027 y 028 en esa rama de Neon. Al 23 de noviembre solo development los tiene.

Rutas relativas a `API_PREFIX`, bajo `/juntas/:juntaId`, con bearer y autorización por junta:

| Método y ruta | Permiso | Respuesta |
|---|---|---|
| `GET /conciliaciones?desde&hasta&cuentaId&estado&limit&offset` | `finanzas.ver` | 200 `{items,total,resumen}` |
| `GET /conciliaciones/previa?tipoOrigen=cuenta\|banco&cuentaId\|banco&desde&hasta` | `finanzas.ver` | 200 `{periodo,cuentas,pagosPorVerificar,problemas}` |
| `GET /conciliaciones/reportes?anio` | `finanzas.ver` | 200 `{anio,serieMensual[12],porCategoria,indicadores,cuentasAlCierre}` |
| `GET /conciliaciones/:registroId` | `finanzas.ver` | 200 cabecera con cuentas; ajena o inexistente 404 |
| `GET /conciliaciones/:registroId/detalle?cuentaId&limit≤500&offset` | `finanzas.ver` | 200 `{items,total}` por línea |
| `POST /conciliaciones` + `Idempotency-Key: UUID` | `finanzas.editar`; superadmin 403 | 201 cabecera; reintento 200 con `Idempotent-Replayed: true` |

Cuerpo del POST, estricto:

```json
{ "desde": "2026-11-01", "hasta": "2026-11-23",
  "origen": { "tipo": "cuenta", "cuentaId": 15 },
  "saldosReales": [{ "cuentaId": 15, "saldoReal": "1234.50", "nota": null }],
  "reemplazaId": null }
```

- **Origen:** una cuenta activa (la caja también; su saldo real es el arqueo) o `{ "tipo": "banco", "banco": "..." }`, que incluye todas las cuentas activas de ese banco y nunca la caja.
- **Saldos reales:** exactamente las cuentas del origen, sin repetir.
- **Reemplazo:** si ya hay una vigente para ese origen y fecha inicial, hay que enviar su id en `reemplazaId`; la previa lo da en `reemplazableId`.
- **Formatos:** IDs bigint como texto decimal, dinero texto con 2 decimales y fechas civiles de Honduras.

Códigos del SQL a HTTP (`conciliaciones.errores.ts`); `details` solo puede llevar `vigenteId`, `pagoIds` o `motivo`:

| SQL | Código API | HTTP |
|---|---|---|
| CO001 periodo inválido o futuro | `CONCILIACION_PERIODO_INVALIDO` | 400 |
| CO002 hueco, traslape o continuidad | `CONCILIACION_SIN_CONTINUIDAD` | 409 |
| CO003 cuenta o banco ajeno, inexistente o inactivo | `CONCILIACION_ORIGEN_NO_ENCONTRADO` | 404 |
| CO004 saldos reales faltantes, repetidos o ajenos | `CONCILIACION_SALDOS_INVALIDOS` | 400 |
| CO006 pagos pendientes de verificar (`pagoIds`) | `CONCILIACION_PAGOS_PENDIENTES` | 409 |
| CO007 ni cuenta ni banco, o ambos | `CONCILIACION_ORIGEN_INVALIDO` | 400 |
| CO008 superadmin | `FORBIDDEN` | 403 |
| CO009 intento de modificar el historial | `CONCILIACION_HISTORIAL_INMUTABLE` | 409 |
| CO010 hay vigente y falta `reemplazaId` (`vigenteId`) | `CONCILIACION_REQUIERE_REEMPLAZO` | 409 |
| CO011 `reemplazaId` obsoleto o de otro origen | `CONCILIACION_REEMPLAZO_INVALIDO` | 409 |
| CO012 cambiar el banco de una cuenta conciliada (en Finanzas) | `CUENTA_BANCO_CON_CONCILIACIONES` | 409 |
| CO013 clave usada con otra petición | `CONCILIACION_CLAVE_REUTILIZADA` | 409 |
| Espera de bloqueo agotada (5 s) o interbloqueo | `OPERACION_EN_CURSO` | 409, reintentar con la misma clave |
| Datos cambiaron durante una lectura (40001 dos veces) | `LECTURA_EN_CONFLICTO` | 409, reintentar |

**Transacciones:** la generación, el vínculo idempotente y la auditoría `CREAR_CONCILIACION` (id, periodo y número de cuentas, sin importes) comparten transacción; si algo falla, se revierte todo. Las lecturas usan REPEATABLE READ para que historial, totales y resumen salgan de una misma instantánea.

**Reportes:** un dato que no se puede verificar sale `null` con causa (`mes_en_curso`, `dias_sin_conciliar`, `cuentas_de_existencia_desconocida`, `cargos_anulados_sin_fecha`…). Los indicadores consolidados solo usan meses terminados con cobertura completa y vigente. Con los datos actuales, el por cobrar al cierre sale `null` en la mayoría de meses de las juntas 1 y 2: tienen cargos anulados sin fecha anteriores al 028.

**Frontend:** las pantallas `Frontend/src/pages/conciliacion*.tsx` consumen estas rutas con el contrato compartido `Frontend/src/lib/modulos/contratos-conciliaciones.ts`, que `test/contratos-conciliaciones-frontend.test.ts` contrasta con la API. El reintento de una generación fallida por red conserva la misma clave y los mismos datos.

**Pruebas:** `conciliaciones-sql-integration.test.ts` es el recorrido completo contra el SQL real en PGlite; `conciliaciones-concurrencia.test.ts` necesita PostgreSQL local (`TEST_DATABASE_URL`) y se omite sin él. Pendiente del DBA: el orden de bloqueos frente a los escritores de pagos y gastos (D5).

### Errores y desarrollo de rutas

```json
{"error":{"code":"VALIDATION_ERROR","message":"Datos de entrada inválidos","details":[]}}
```

| HTTP | Código y causa |
| --- | --- |
| 400 | `BAD_REQUEST` / `VALIDATION_ERROR`: JSON, valores, rangos o campos inválidos |
| 401 | `UNAUTHORIZED`: credencial/sesión no válida |
| 403 | `FORBIDDEN`: sin permiso o contexto no autorizado |
| 404 | `NOT_FOUND`: ruta o recurso inexistente en la junta |
| 409 | `CONFLICT`: duplicados, relación no disponible o vigencia superpuesta |
| 413 | `PAYLOAD_TOO_LARGE`: supera `BODY_LIMIT` |
| 415 | `UNSUPPORTED_MEDIA_TYPE`: tipo de contenido no admitido |
| 429 | `TOO_MANY_REQUESTS`: límite de intentos |
| 500 | `INTERNAL_ERROR`: fallo interno, sin SQL ni secretos para el cliente |

Para rutas nuevas, declarar esquemas Zod de entrada/respuesta, usar `AppError` y registrar después de OpenAPI. Las operaciones de negocio deben pasar por sesión/autorización, consultas parametrizadas y transacción con auditoría. No montar directamente las fábricas históricas con callbacks de autorización omitidos.

<a id="seguridad"></a>

## Seguridad y autorización

Una cuenta pertenece a una junta mediante `usuarios.junta_id`. Los roles pertenecen a una junta y `usuarios_roles` tiene FK compuestas para impedir asignaciones cruzadas. El catálogo `permisos` tiene códigos fijos y `roles_permisos` contiene las asignaciones editables autorizadas. No hay cuentas compartidas entre juntas.

| Operación | Superadmin exacto | `admin_jN` de su junta | Otros códigos |
| --- | --- | --- | --- |
| Perfil propio y cambio de contraseña | Sí | Sí | Sí |
| Usuarios y asignación de roles | Global | Su junta y permisos, sin escalada | Según permisos asignados, sin escalada |
| Crear/editar roles y sus permisos | Sí, con protecciones | Su junta y permiso correspondiente | No |
| Datos de juntas, configuración y catálogos | Juntas activas | Según permisos de su junta | Según permisos asignados |
| Crear/cambiar estado de juntas | Sí | No | No |
| Bitácora de junta | Juntas activas | Con bitacora.ver | Con bitacora.ver |
| Bitácora global | Sí | No | No |

El catálogo único de [policy.ts](../Backend/src/security/policy.ts) contiene los 32 códigos (scripts DBA 018 + 019). La guardia obtiene de BD la unión de permisos de roles activos en cada petición; un rol sin asignaciones concede cero. Solo `superadmin` exacto recibe todo el catálogo por su identidad. Las operaciones exclusivas de superadmin añaden esa comprobación en el servidor.

Crear o reasignar usuarios no permite conceder un rol con permisos superiores a los del actor ni delegar la identidad administrativa desde un rol delegado. Reiniciar contraseña, cambiar correo o modificar una cuenta superior también se rechaza; se consideran sus roles inactivos para impedir apropiación al reactivar. El administrador o superadmin exacto conserva las operaciones permitidas por su ámbito y capacidades.

Admin no modifica su propio acceso ni cuentas superadmin y no asigna superadmin. Superadmin no se desactiva a sí mismo ni retira su último rol superadmin por estas rutas, y no puede desactivar la junta de su propia cuenta. Para reactivar juntas se utiliza la ruta específica de estado.

Contraseñas nuevas: 12–128 caracteres; Argon2id, 19 MiB, dos iteraciones y paralelismo 1. Hashes bcrypt existentes se verifican y se actualizan al ingresar correctamente. Alta administrativa exige cambio inicial antes de operar. Registro de juntas implementado con revisión y aprobación de superadmin, DNI al aprobar y contraseña temporal por correo posterior al commit; el módulo está siempre activo cuando hay seguridad configurada, sin variable de entorno (el formulario público se limita a tres solicitudes por hora por IP y solo el superadmin aprueba).

JWT con firma, algoritmo, issuer, audience y vencimiento verificados. Cada operación vuelve a comprobar sesión, estado, versión y permisos. Access token solo en memoria del navegador; refresh HttpOnly, Secure en producción. Rotación transaccional; reutilizar un refresh consumido revoca la sesión. Web Locks serializa renovaciones entre pestañas y BroadcastChannel propaga logout.

Refresh y recuperación se almacenan como SHA-256. Recuperación usa respuesta genérica, token de un uso, versión de credenciales y vencimiento. Cambio/reset revoca sesiones y enlaces previos. Los triggers DBA invalidan credenciales por cambios externos relevantes, incluido ganar/perder superadmin. Login, refresh, cambio y recuperación tienen límite normal de 10 peticiones/minuto por IP y ruta. Respuestas de seguridad usan `Cache-Control: no-store`; mutaciones con cookie verifican Origin.

Seguridad y módulos integrados usan un escritor común de bitácora. Actor/junta/IP provienen del contexto servidor; no del cuerpo. Cambio y auditoría comparten conexión/transacción: fallo de auditoría revierte el cambio. Se registran identificadores, acción, módulo y nombres de campos, no contraseñas, tokens ni valores privados del formulario.

Sin SMTP, development escribe correos `.eml` en `Backend/.local/mail/`; la demo escribe JSON en su carpeta. Producción exige SMTP y remitente válido. SMTP usa TLS; 465 con conexión segura y otros puertos configurados con TLS requerido. La entrega real permanece pendiente de QA.

<a id="base-de-datos"></a>

## Base de datos y coordinación DBA

Referencia introspectada en Neon development el 5 de noviembre: **31 tablas, 291 columnas de tablas y 14 vistas**; 425 columnas contando vistas. El esquema local vigente está en [generated-development](../Backend/src/db/generated-development/schema.ts), con relaciones, SQL y `catalog-constraints.json`. Sustituye la referencia anterior de 28 tablas; obtener el modelo no significa implementar los módulos de sprints futuros que ya existan en la BD.

Actualización entregada por el responsable el 15 de noviembre: **35 tablas, 14 vistas, 43 funciones y 18 triggers**, con `usuarios_fotos`, permisos, solicitudes, idempotencia de pagos y restricciones de identidad. El fixture local completa tablas/restricciones desde los metadatos introspectados, toma las vistas vigentes de `schema.ts` y las rutinas/triggers de `development-behavior.sql`. El SQL inicial generado por Drizzle conserva definiciones antiguas de vistas y se usa para su orden de dependencias; no reemplaza las definiciones vigentes. No se editan los archivos de la reintrospección para adaptar pruebas.

Actualización del 16 de noviembre, entregada por el responsable: **37 tablas, 15 vistas, 50 rutinas (48 funciones y 2 procedimientos) y 23 triggers**. Incluye tablas de invitaciones del script 022 aplicado por el DBA en development; su API queda fuera de esta tanda. El SQL inicial vuelve a estar disponible como `0000_tired_richard_fisk.sql`: no se requirió cambiar el lector. Las pruebas de reconstrucción comparan conteos y nombres exactos de tablas/vistas con `schema.ts`, y de rutinas/triggers con `development-behavior.sql`, sin fijar cifras antiguas. B se retomó tras el aviso: sus regresiones pasan junto con seguridad, reconstrucción, finanzas y V56 (61 pruebas, 5 archivos). No se compensan diferencias de las vistas del DBA mediante consultas alternativas en Backend.

`db:pull` se limita a development y no aplica migraciones. El normalizador contrasta FK/índices con `pg_constraint`/`pg_index`, corrige `bytea` y ordena vistas por dependencias. [development-behavior.sql](../Backend/database/reference/development-behavior.sql) conserva funciones, procedimientos, triggers y exclusión de tarifas para reconstruir PostgreSQL local. Solo los fixtures ejecutan estos artefactos.

Seguridad y repositorios integrados usan `pg` con SQL parametrizado. [client.ts](../Backend/src/db/client.ts) exporta `{db,pool}` de Drizzle para otros consumidores del esquema. El runtime exige el contrato vigente; `security:check` lo verifica mediante metadatos en una transacción de solo lectura. La API base se puede probar mediante `buildApp` sin seguridad; producción exige seguridad.

La estructura anterior en `Backend/src/db/generated/` y la [solicitud original a DBA y su SQL](solicitudes/dba/2026-11-03T11-04-00-solicitud-dba-sprint1.md) son históricas. **No aplicar esa propuesta al modelo actual.** DBA adaptó el pedido original a cuentas/roles de una junta y capacidades fijas en backend, sin tablas globales de permisos ni membresías compartidas.

El pedido original buscaba sesiones revocables, refresh rotatorio, recuperación de un uso, cambio inicial, índices normalizados, integridad entre roles y juntas, semillas y un login de aplicación sin DDL. DBA implementó `auth_version`, `debe_cambiar_password`, `auth_sesiones`, `auth_refresh_tokens`, `auth_recuperaciones`, sus triggers e índices con nombres adaptados (`expira_en`, `creado_en`, `consumido_en`, `usado_en`). El backend ya fue adaptado; no corresponde repetir el SQL antiguo.

DBA administra cambios estructurales, réplica de QA/producción, semillas y respaldos. Falta confirmar el login de aplicación con permisos de datos/secuencias y sin DDL, y acordar retención/limpieza. Conservar refresh consumidos hasta que venza su sesión para detectar reutilización. No se incluyen scripts automáticos `db:push`/`db:migrate` ni migraciones cloud desde CI.

Las credenciales iniciales de development ya fueron entregadas al usuario; su primer acceso funcional sigue pendiente de confirmar. Solicitar por canal privado las cuentas/roles/juntas que falten para pruebas negativas. El agente no ejecutó DDL/DML en Neon.

<a id="pruebas"></a>

## Pruebas automáticas y CI

Última verificación local del 12 de noviembre: **248 pruebas backend aprobadas y 7 omitidas por requerir PostgreSQL real** (253 aprobadas contra PostgreSQL real); última ejecución registrada de E2E Chromium del 5 de noviembre: **20 aprobadas**; tipos, lint y compilaciones correctos. Hay advertencias existentes de frontend y tamaño de bundle. Tras adaptar el contrato DBA, la comprobación de metadatos de Neon respondió `ready:true,pending:[]`. Las pruebas usan datos locales; no acreditan escrituras, login o correo real en Neon/QA.

| Grupo | Qué comprueba |
| --- | --- |
| Backend | Vitest: validaciones, errores, CORS, OpenAPI, configuración, seguridad y módulos. Hay repositorios simulados y pruebas SQL/HTTP con PGlite y esquema/triggers DBA. |
| Integración Backend | 23 casos en [sprint1-integration.test.ts](../Backend/test/sprint1-integration.test.ts): app ensamblada, JWT, repositorios reales, persistencia, aislamiento, conflictos, rollback, bitácora, readiness/OpenAPI, tipos/tarifas y calendario por fecha con generación idempotente. |
| Frontend | Oxlint, tipos TypeScript y compilación. No abre navegador ni comprueba todos los botones. |

### Pruebas contra PostgreSQL real (opcional)

Por defecto las pruebas usan PostgreSQL embebido (PGlite). Para comprobar concurrencia entre conexiones reales hay un modo opcional contra un PostgreSQL 17 local y desechable. Solo acepta `localhost:55432` con usuario `postgres`; cualquier otro destino se rechaza antes de conectar, así que no puede apuntar a una base compartida. La contraseña `water7test` es sintética y solo sirve para ese contenedor.

Con Docker, desde la raíz del repositorio (Símbolo del sistema):

```
docker run -d --name water7-pg-test -e POSTGRES_PASSWORD=water7test -p 127.0.0.1:55432:5432 postgres:17-alpine
docker exec water7-pg-test pg_isready -U postgres
set TEST_DATABASE_URL=postgres://postgres:water7test@127.0.0.1:55432/postgres
npm --prefix Backend test
set TEST_DATABASE_URL=
docker stop water7-pg-test
docker rm water7-pg-test
```

Esperar a que `pg_isready` responda «accepting connections» antes de ejecutar las pruebas. En PowerShell, la variable se define con `$env:TEST_DATABASE_URL='…'` y se retira con `Remove-Item Env:TEST_DATABASE_URL`. Sin la variable, las 7 pruebas del modo real (incluidos los cinco escenarios de concurrencia de `operacion-concurrencia.test.ts`) se omiten.
| E2E | Playwright/Chromium: 12 recorridos de seguridad y 8 operativos. Incluye juntas/configuración/estado, catálogos, calendario manual/automático/cancelación, bitácora, error/reintento, persistencia tras recarga y aislamiento al cambiar junta. No cubre todos los botones ni sustituye QA. |

Instalar Chromium una vez:

```sh
cd Frontend
npx playwright install chromium
cd ..
npm run test:e2e
```

Para usar Chrome instalado, definir `$env:PLAYWRIGHT_CHANNEL="chrome"` en PowerShell. E2E gestiona API 3101 y frontend 5184; datos en `Backend/.local/security-e2e-<UUID>/`, sin compartir demo manual ni Neon. No iniciar esos servidores a mano. El modo CI rechaza `test.only` y genera HTML; capturas/trazas se conservan si hay fallo. Si `tsx` falla con `uv_os_get_passwd` dentro de un sandbox Windows, ejecutar desde una terminal normal; no cambiar el producto para eludir ese problema del entorno.

[Husky](../.husky/pre-commit) ejecuta `check:commit` antes del commit; un error cancela el commit. Revisa el árbol de trabajo completo, no solo lo seleccionado. E2E se ejecuta en CI y manualmente, no en ese hook.

[GitHub Actions](../.github/workflows/ci.yml) se activa por push, PR y ejecución manual; Node 24, Ubuntu, instalación desde lockfiles. Jobs `Backend`, `Frontend`, tres fragmentos `E2E fragmento n/3` (Playwright `--shard`, cada uno con su base y sus puertos en su propio runner, 20 min máximo) y el agregador `E2E`, que pasa solo si los tres fragmentos pasan y conserva el nombre que exige la regla de la rama; los fragmentos esperan a Backend y Frontend. Usa datos locales, sin secretos Neon/SMTP. En fallos conserva `playwright-failure-<n>` durante 7 días. La siguiente publicación debe verificar los checks remotos del commit final.

Playwright usa una carpeta `Backend/.local/security-e2e-<UUID>` nueva por ejecución; workers, API y lector de correos comparten su nombre mediante `WATER7_E2E_DATA_NAME`. Evita heredar catálogos únicos, cuentas o esquemas de una corrida anterior. Las carpetas ignoradas se conservan para diagnóstico; no se cambia la demo manual ni Neon.

El workflow no bloquea por sí solo un merge. La regla [main.json](../.github/rulesets/main.json) es una plantilla: un administrador debe importarla desde Settings → Rules → Rulesets, exigir Backend/Frontend/E2E y comprobar bloqueo de merge, force push y eliminación. El archivo actual apunta solo a `main`; proteger `develop` requiere configurar también su destino. La consulta remota del 3 de noviembre encontró limitación de permisos/plan para rulesets del repo privado; no se verificó nuevamente su estado. No asumir que esa configuración está activa por estar versionada.

<a id="pruebas-manuales"></a>

## Pruebas manuales

### Demo local aislada

Definir `VITE_API_URL=http://localhost:3001`, iniciar `dev:security-demo` y frontend en 5174. La primera ejecución genera `Backend/.local/security-demo-development/credentials.json`: copiar únicamente `password`; `jwtSecret` es interno. Las carpetas anteriores se conservan, sin conversión automática. La demo persiste entre reinicios; crear cuentas nuevas para pruebas destructivas y conservar las semillas.

| Cuenta | Uso |
| --- | --- |
| `demo.root` | Superadmin global |
| `demo.admin_a`, `demo.admin_b` | Administración de su junta |
| `demo.tesorero` | Perfil propio, sin administración |
| `demo.inactivo`, `demo.junta_inactiva` | Login negativo |

Para Neon usar `VITE_API_URL=http://localhost:3000` y credenciales DBA. Las cuentas `demo.*` no sirven allí. No ejecutar cambios cloud sin acordar cuentas/juntas sintéticas.

### Recorrido de seguridad desde la web

1. Ingresar como administrador de A y comprobar contexto propio.
2. Crear una cuenta con usuario/correo únicos, primer nombre y apellido, rol de esa junta y contraseña temporal de al menos 12 caracteres. Esperar confirmación; ante error se conservan los campos.
3. Ingresar con esa cuenta, completar el cambio inicial y volver a entrar. Comprobar ojito, cuatro niveles de seguridad y coincidencia de contraseñas.
4. Con tesorero, comprobar perfil y rechazo al abrir administración directamente. Con admin, editar datos/roles/estado de otra cuenta propia y comprobar revocación de sesiones de la afectada.
5. Con root, cambiar A/B y comprobar que los datos anteriores desaparecen durante carga. Revisar Todas las cuentas. Crear rol de código desconocido y editar su nombre/descripción; sin privilegios nuevos ni código/junta editables.
6. Guardar nombres del perfil y recargar; deben persistir sin cerrar la sesión.
7. Recuperar una cuenta nueva. En demo abrir el correo JSON en `Backend/.local/security-demo-development/mail/` y usar su `url`; en QA comprobar recepción real. Reset debe invalidar sesiones y no permitir reutilizar el enlace.
8. Abrir otra pestaña, recargar y cerrar sesión; ambas deben reflejar el cierre.

### Recorrido operativo desde la web

Las pantallas operativas consumen exclusivamente la API: se retiraron `lib/demo`, `DemoBadge`, métricas fijas y escrituras en memoria del navegador. El servidor local PGlite sigue siendo una herramienta de prueba persistente, distinta de ese respaldo retirado. Una ruta realmente ausente muestra «no disponible»; otros errores ofrecen reintento sin simular éxito. Dinero conservado como texto y cálculos de centavos con BigInt; Number solo para coordenadas del gráfico.

Dashboard muestra indicadores actuales, pagos del mes y morosos del servidor. Sin `cobros.ver` no consulta. Morosos e historial de suspensiones usan filtros/paginación del servidor y resumen global; el filtro antiguo por meses está deshabilitado porque no está soportado por el contrato. Finanzas distingue saldo desconocido de cero; Servicio conserva precisión de instantes al editar.

En la conexión, Reclamos permite alta/edición abierta, respuesta y foto según permisos; Talonarios muestra doce cupones del año con recibos, estimados y totales API. Imprimir utiliza el navegador, oculta navegación/acciones y evita cortar cupones. Asistencias y entrega física están retiradas. Caja y el cobro de conexión mantienen UUID y cuerpo ante resultado incierto para recuperar el mismo recibo; un 409 definitivo de negocio permite corregir campos, mientras los conflictos de clave conservan el intento.

Usuarios → Invitaciones conserva el panel existente conectado a la API y su catálogo de roles con recuperación. Los enlaces solo viajan por correo: `/invitacion/:token` acepta públicamente, valida DNI y contraseña y lleva a login sin crear sesión automática. Mi perfil permite previsualizar, guardar y quitar foto; menú y usuarios piden URL firmada bajo demanda y renuevan antes del vencimiento. Sin foto/configuración se muestran iniciales, sin bloquear otros módulos. Pruebas locales usan correo de archivo y almacenamiento en memoria; no acreditan correo ni AWS reales.

1. Ingresar con la cuenta DBA o una cuenta demo del rol adecuado. En Mis juntas, superadmin puede crear juntas y activar/desactivar otras; administrador puede editar datos y configuración de su junta activa. Guardar, recargar y comprobar los valores.
2. Entrar a la junta y abrir Catálogos desde el menú. Crear/editar sector y calle; elegir un sector es obligatorio. Cambiar estado y recargar para comprobar persistencia.
3. Crear un tipo con tarifa inicial. En Tarifas, seleccionar el tipo, agregar una vigencia posterior y comprobar que la anterior termina el día previo. Una tarifa futura se muestra como programada.
4. Abrir Bitácora: filtrar acción/usuario/tabla/fechas, recorrer páginas, consultar detalle y exportar la página visible. Superadmin puede cambiar al alcance global.
5. Cambiar de junta y comprobar que desaparecen los registros y formularios del contexto previo durante la carga. Con un rol sin administración no deben aparecer los accesos Catálogos/Bitácora y las URLs directas deben rechazarse.
6. Ante un error al guardar, comprobar que el formulario sigue abierto con sus campos y permite reintentar. Las pruebas automáticas simulan ese error en la base local; no provocar fallos en Neon para ensayarlo.
7. Abrir Calendario. Crear un turno para un sector activo, editar observaciones, recargar y verificar persistencia. Intentar otro horario superpuesto del mismo sector/fecha: debe rechazarse y conservar el formulario. Cancelar el turno; debe seguir visible como cancelado, con edición deshabilitada.
8. Configurar ciclo, horas por turno, fecha base y hora inicial. Generar un rango corto; revisar distribución por sector. Repetir el rango con el mismo ciclo: cero turnos nuevos. Cambiar de junta y verificar que no quedan registros o formularios del contexto anterior. Registrar ejecución real de turnos queda fuera de este recorrido.

### Recorrido operativo desde Swagger

1. Ejecutar login y pegar `accessToken` en Authorize sin agregar manualmente `Bearer`. Actualizarlo al cambiar cuenta o renovar acceso. Completar antes el cambio temporal si lo pide.
2. Consultar `GET /juntas` y usar IDs reales. En demo nueva los roles de A incluyen admin 2 y tesorero 3; no reutilizar IDs de carpetas antiguas o Neon.
3. Consultar datos/configuración de la junta. Modificar un costo y comprobar persistencia; día 29, USD, campos desconocidos y PATCH vacío deben rechazarse.
4. Crear sector y calle asociada; listar, editar y probar estado. Una calle necesita sector de la misma junta.
5. Crear tipo y tarifa con vigencia. Probar una vigencia superpuesta: 409 y sin escritura adicional. Listar historial.
6. Consultar bitácora: actor, acción, registro, junta e IP. Probar filtros/paginación y rechazo de consulta global para admin.
7. Con admin B/tesorero, intentar accesos de A y operaciones no permitidas directamente por API; deben rechazarse.

| Caso negativo | Esperado |
| --- | --- |
| Login incorrecto o cuenta/junta inactiva | 401 genérico |
| Ruta protegida sin token | 401 |
| Rol sin permiso o admin de otra junta | 403 |
| Admin asigna superadmin, cambia su propio acceso o edita superadmin | 403 |
| Asignación de rol de otra junta | 403 |
| Cuenta ajena a la junta de la ruta | 404; no hay traslado de cuentas |
| Recurso/relación de catálogo de otra junta, incluso con root | 404 o rechazo del contexto |
| Superadmin se desactiva, se retira último superadmin o desactiva su junta | 409 |
| Contraseña actual incorrecta al cambiarla | 401; permite corregirla |
| Duplicado normalizado de usuario/correo o vigencias superpuestas | 409 |
| Logout seguido de uso del JWT anterior | 200 y luego 401 |
| Alta/edición de códigos del catálogo de permisos | 404; asignación de roles vía PUT autorizada por roles.permisos |
| Calendario con contrato semanal antiguo, rango inválido o fin anterior al inicio | 400 |
| Calendario superpuesto o edición de turno cancelado/iniciado/completado | 409 |

La rotación, reutilización, vencimientos y rollback de bitácora tienen pruebas automáticas. La concurrencia con conexiones PostgreSQL independientes sigue pendiente. No incluir contraseñas, JWT, cookies, enlaces de recuperación o conexiones privadas en capturas/evidencia.

<a id="cierre"></a>

## Cierre del sprint y pendientes

El usuario asumió completar también los bloques de Astrid y Miguel. La integración local ya incluye API base, seguridad, juntas/configuración/catálogos y auditoría común. El código de backend está probado; **la aceptación del entorno compartido no está cerrada**.

| Orden | Pendiente | Evidencia para cerrarlo |
| --- | --- | --- |
| 1 | Primer login con las credenciales DBA ya entregadas | Acceso, rol y cambio temporal confirmados |
| 2 | Recorridos funcionales contra Neon con datos autorizados | Creación/edición/roles/estado, catálogos, persistencia, bitácora y aislamiento A/B |
| 3 | Confirmar login de aplicación sin DDL | Flujos aprobados con permisos de datos/secuencias acordados por DBA |
| 4 | Correo real y concurrencia | Mensaje recibido, token válido/único/vencido, revocación y refresh con conexiones independientes |
| 5 | Aceptación del equipo y QA | Contratos/permisos/bitácora revisados; casos y defectos registrados para una versión |
| 6 | Publicar conexión de pantallas | Integración anterior fusionada en develop; nuevos cambios locales requieren commit autorizado, publicación del usuario y checks remotos aprobados |
| 7 | Validar pantallas en el entorno compartido | Conexión local completada y probada; falta recorrido con cuentas/datos autorizados de Neon y aprobación de QA |
| 8 | Aprobar y preparar despliegues | Dos entornos, secretos/URLs, presupuesto y ensayo de la versión publicada |

**Decisiones de alcance:** calendario de programación incorporado el 5 de noviembre; la ejecución real de turnos queda para operaciones. Registro supervisado de juntas e invitaciones de usuarios integrados localmente, además del alta administrativa. Abonados, conexiones, cobros, finanzas, servicio y reclamos ya consumen la API. Talonarios físicos, asistencias, asambleas, justificaciones, multas por asamblea y portal del abonado están descartados. Rate limit compartido se prepara antes de varias réplicas.

Registrar cada caso con requisito, entorno, rol/cuenta sintética, precondición, pasos, esperado, obtenido, fecha, SHA, responsable y evidencia sin secretos. «Funcional» exige operaciones integradas, persistencia en el esquema vigente, permisos/auditoría comprobados y aceptación QA reproducible; los tests locales no sustituyen esas comprobaciones.

Commits, ramas, PR y operaciones de GitHub siguen [RULES.md](../RULES.md) (§2 y §11). No se crean servicios, se contratan planes ni se cambian datos/esquema Neon como parte de documentar o probar localmente.

<a id="despliegue"></a>

## Despliegue de develop y main

**Propuesta pendiente de aprobar y ejecutar.** Dos servicios Render independientes del mismo repositorio; cada uno entrega frontend React compilado y API Fastify bajo su propio origen HTTPS. PostgreSQL permanece en Neon.

| Rama | Servicio propuesto | BD | Publicación propuesta |
| --- | --- | --- | --- |
| `develop` | `water7-qa` | Neon QA, datos sintéticos | Después de CI aprobado; fijar versión antes de presentar |
| `main` | `water7-app` | Neon production | Manual después de revisión y aceptación inicial |

Cada servicio necesita sus conexiones, JWT, correo y URLs. Un merge publica código; no sincroniza esquema ni datos de ramas Neon. La habilitación de producción real requiere aprobación, no depende solo del nombre `main`.

Preparación Backend implementada localmente: selección DEV/QA/PROD separada del modo de ejecución, prefijo de API y cookies, documentación prefijada, entrega de Frontend compilado y fallback de SPA. Ver la sección siguiente para configurar un servicio por entorno. Render exige host `0.0.0.0`, su `PORT` y health check; la publicación y aceptación compartida siguen pendientes.

### Despliegue en un solo servicio (Render)

Cada entorno ejecuta un único proceso Node que entrega API y Frontend compilado desde el mismo origen HTTPS. QA y producción conservan servicios y secretos separados. Esta sección describe la preparación del código y su configuración; no acredita despliegue, CI verde ni aceptación QA.

`API_PREFIX=/api` evita la colisión entre pantallas como `/juntas` y la API `/api/juntas`. Todas las rutas de seguridad, negocio y documentación llevan ese prefijo; Swagger queda en `/api/docs/` y `/api/docs/json`. La cookie de refresco se emite, rota y borra con path `/api/auth`, HttpOnly y Secure cuando `NODE_ENV=production`, también en QA. `/health` queda siempre en la raíz.

Si `FRONTEND_DIST` existe se entregan sus archivos con `X-Content-Type-Options: nosniff`: assets con caché pública de un año e immutable; index.html sin almacenamiento en caché. GET/HEAD de pantallas que aceptan explícitamente HTML reciben index.html. Las rutas desconocidas de API, `/health`, `/docs` y peticiones de otros formatos/métodos conservan el 404 JSON y `Ruta no encontrada:`. Se rechazan segmentos de salida de carpeta incluso codificados. Sin carpeta compilada no se monta la entrega estática. El contenido compilado es público: solo debe contener artefactos del Frontend destinados a publicación.

Tabla de variables de Backend. Los dominios y nombres públicos siguientes son ejemplos; reemplazarlos por los orígenes aprobados, sin ruta ni barra final. «Secreto» indica que el valor se configura de forma privada; no se proporcionan valores de credenciales.

| Variable | Secreta | Ejemplo público / regla | QA | Producción |
|---|---|---|---|---|
| NODE_ENV | No | Modo de ejecución | production | production |
| DB_TARGET | No | dev, qa o prod; sin valor deriva de NODE_ENV | qa | prod |
| DATABASE_URL_DEV | Sí | Conexión agrupada DEV, sin valor de ejemplo | Sin definir | Sin definir |
| DATABASE_URL_DIRECT_DEV | Sí | Conexión directa DEV, sin valor de ejemplo | Sin definir | Sin definir |
| DATABASE_URL_QA | Sí | Conexión agrupada QA, sin valor de ejemplo | Secreto QA requerido | Sin definir |
| DATABASE_URL_DIRECT_QA | Sí | Conexión directa QA, sin valor de ejemplo | Secreto QA para herramientas autorizadas | Sin definir |
| DATABASE_URL_PROD | Sí | Conexión agrupada PROD, sin valor de ejemplo | Sin definir | Secreto PROD requerido |
| DATABASE_URL_DIRECT_PROD | Sí | Conexión directa PROD, sin valor de ejemplo | Sin definir | Secreto PROD para herramientas autorizadas |
| JWT_SECRET | Sí | Al menos 32 bytes, generado y guardado privadamente | Exclusivo de QA | Exclusivo de producción |
| API_PREFIX | No | Vacío o ruta que empieza por /, sin espacios ni barra final | /api | /api |
| FRONTEND_DIST | No | Relativa al directorio de trabajo del proceso | ../Frontend/dist | ../Frontend/dist |
| TRUST_PROXY | No | true/false; false por defecto | true detrás del proxy de Render | true detrás del proxy de Render |
| CORS_ORIGINS | No | Orígenes exactos separados por comas | https://qa.juntadeagua.site | https://juntadeagua.site |
| AUTH_FRONTEND_URL | No | Debe estar en CORS_ORIGINS; HTTPS en production | https://qa.juntadeagua.site | https://juntadeagua.site |
| AUTH_COOKIE_SAME_SITE | No | lax, strict o none; none exige HTTPS de production | lax | lax |
| AUTH_ACCESS_SECONDS | No | Acceso JWT, 60–3600 | 900 | 900 |
| AUTH_SESSION_SECONDS | No | Sesión absoluta, 300–604800 | 28800 | 28800 |
| AUTH_IDLE_SECONDS | No | Inactividad, 60–86400 | 1800 | 1800 |
| AUTH_RESET_SECONDS | No | Recuperación, 60–3600 | 900 | 900 |
| SMTP_HOST | No | smtp.example.test; proveedor autorizado | Servidor del proveedor QA | Servidor del proveedor de producción |
| SMTP_PORT | No | 587 con TLS requerido o 465 seguro | 587 según proveedor | 587 según proveedor |
| SMTP_USER | Sí | Usuario privado, sin valor de ejemplo | Credencial QA | Credencial de producción |
| SMTP_PASSWORD | Sí | Contraseña privada, sin valor de ejemplo | Credencial QA | Credencial de producción |
| SMTP_FROM | No | `Water 7 <no-reply@example.test>` | Remitente verificado QA | Remitente verificado de producción |
| HOST | No | Escucha requerida por la plataforma | 0.0.0.0 | 0.0.0.0 |
| PORT | No | Puerto inyectado por la plataforma; 3000 si se omite | Usar PORT de Render | Usar PORT de Render |
| BODY_LIMIT | No | Límite de bytes de cuerpo | 1048576 | 1048576 |
| EXPOSE_ERRORS | No | No exponer detalles internos al cliente | false | false |

`DB_TARGET` solo cambia qué variables se seleccionan; no cambia el esquema ni copia datos. Si falta la conexión elegida el arranque falla con el nombre de la variable, sin mostrar su valor y sin respaldo hacia otra base. Las variables directas se usan solo cuando una herramienta autorizada solicita conexión directa. Mantener agrupada y directa del mismo destino. No guardar QA bajo nombres PROD. `SMTP_USER` y `SMTP_PASSWORD` se definen juntos o se omiten juntos si el proveedor lo permite; el modo production exige servidor y remitente válidos. `TRUST_PROXY=true` se usa detrás del proxy de confianza de la plataforma para auditar y limitar por IP de cliente; fuera de ese contexto se conserva false.

Compilación desde la raíz del repositorio, en formato Símbolo del sistema:

```cmd
npm ci --include=dev --prefix Frontend && npm run build --prefix Frontend && npm ci --include=dev --prefix Backend && npm run build --prefix Backend
```

Se necesita `--include=dev`: con `NODE_ENV=production`, npm omite normalmente las devDependencies, y faltan herramientas necesarias para compilar TypeScript/Vite. La compilación no inicia el servidor. **VITE_API_URL debe quedar SIN definir al compilar Frontend**: su valor por defecto `/api` usa el mismo origen del servicio. No dejar la URL de desarrollo ni definir una variable vacía como sustituto sin revisar el proceso de compilación.

Arranque configurado en la plataforma, también en formato Símbolo del sistema:

```cmd
npm --prefix Backend start
```

Los scripts npm de Backend ejecutan con Backend como directorio de trabajo; por eso `FRONTEND_DIST=../Frontend/dist` llega al resultado de compilación del Frontend. Health check: `/health`, sin `/api`. La verificación local se realiza con `buildApp` en memoria y base desechable; el servidor real y las bases compartidas no forman parte de esas pruebas. Antes de publicar, configurar los secretos por el canal privado autorizado y completar aceptación de correo, acceso, permisos y recorridos de QA.

Flujo: PR a develop → Backend/Frontend/E2E → deploy QA → validación funcional → PR a main → CI/revisión → deploy estable. Al inicio puede publicarse manualmente el commit aprobado; luego habilitar QA automático después de CI. No se configuró automatización remota de deploy.

Costos de referencia consultados el 4 de noviembre de 2026:

| Configuración | Cómputo mensual de ambos servicios |
| --- | --- |
| QA y estable: 512 MB/0.5 CPU cada uno | US$7 + US$7 = **US$14** |
| QA pequeño y estable: 2 GB/1 CPU | US$7 + US$25 = **US$32** |
| Ambos: 2 GB/1 CPU | US$25 + US$25 = **US$50** |

Workspace Hobby: US$0, acceso individual. Workspace Pro: US$25 adicionales con colaboración; dos servicios pequeños + Pro darían US$39/mes. Confirmar recursos, titular, tarifa e impuestos en el panel antes de contratar. [Precios de Render](https://render.com/pricing?trk=article-ssr-frontend-pulse_little-text-block), [planes de workspace](https://render.com/blog/better-pricing-for-fast-growing-teams).

Neon Free puede mantenerse en US$0 mientras alcancen sus cuotas; ramas del mismo proyecto comparten cuota de cómputo. Correo, dominio opcional y excedentes van aparte; se puede empezar con las URLs Render. Una instancia pequeña debe superar el ensayo antes de elegirse. [Precios de Neon](https://neon.com/pricing).

Render Free se suspende tras 15 minutos sin tráfico y tarda aproximadamente un minuto en despertar; además bloquea SMTP 25/465/587. Nuestro transporte actual usa SMTP. Para conservarlo se propone servicio pagado y SMTP 465/587 con proveedor autorizado; puerto 25 bloqueado en todos. La alternativa gratuita requiere aceptar arranque en frío y adaptar correo a una API HTTPS. [Restricciones oficiales](https://render.com/docs/free).

Coordinadores deben acordar presupuesto, propietarios de plataformas, responsable/suplente de publicación, proveedor de correo, entorno QA y criterios de aceptación. Backend prepara empaquetado/configuración; frontend valida rutas/formularios; DBA gestiona esquema/semillas/rol de aplicación/respaldo; QA aprueba la versión.

Ensayar al menos 48 horas antes y fijar la versión 24 horas antes, como plazos propuestos sujetos al calendario Water 7. Conservar SHA aprobado, cuentas/guion, versión anterior y respaldo local para contingencia. Si se usa la copia local durante presentación, indicarlo. Revertir aplicación no revierte automáticamente BD: DBA define compatibilidad y restauración. El disco del servicio no debe ser el almacenamiento permanente de correos/archivos.

Referencias técnicas: [Render deploys](https://render.com/docs/deploys), [servicios web](https://render.com/docs/web-services), [Fastify static](https://github.com/fastify/fastify-static), [compilación Vite](https://vite.dev/guide/static-deploy.html).

<a id="mantenimiento"></a>

## Mantenimiento y antecedentes

Se consolidaron el README de Backend, seguridad, pruebas manuales, API integrada, solicitud DBA, listas de cierre, plan y propuesta de despliegue. Esta guía es la referencia de Backend; evitar crear otro documento para repetir estado, comandos o pendientes. Actualizar las secciones existentes y la especificación cuando cambien contratos o reglas. El [README propio de Frontend](../Frontend/README.md), sus lineamientos y skills se conservan; se actualizaron sus enlaces y la descripción del alcance conectado.

Las reglas de trabajo del equipo están en [RULES.md](../RULES.md) y el historial de cambios en [BITACORA.md](BITACORA.md). `SPEC.md` conserva objetivos, restricciones técnicas, invariantes, tareas pendientes y causas de fallos para implementación. `FORMAT.md`, `CLAUDE.md`, `AGENTS.md`, `Frontend/CLAUDE.md` y `.agents/skills/` son instrucciones de herramientas, no guías adicionales de Backend para el equipo. Se conservan sus reglas y contenidos.

Los antecedentes técnicos incluyen correcciones de FK/índices/bytea/vistas de Drizzle, rate limit y errores, recuperación ligada a versión, aislamiento de datos E2E, sincronización de cambios de contexto, selectores de avisos y HMR. Los detalles de defectos permanecen en la sección de bugs de `SPEC.md`; no se sustituyen por afirmaciones de QA aprobada.
# Registro: DNI del administrador y retención de IP (E1, 2026-11-13)

Abonados (E6 del plan actualizado): el alta exige `dni` textual de 13 dígitos y `correo` válido de hasta 120 caracteres. El correo se normaliza con trim y minúsculas; PATCH puede omitir ambos para conservarlos, pero no enviarlos nulos o vacíos. DNI repetido en una junta devuelve 409 seguro; el mismo DNI puede registrarse en otra junta. La API entrega el DNI enmascarado, conservando únicamente sus cuatro primeros dígitos. El formulario de edición deja vacío el campo de corrección del DNI y lo omite al guardar si no se reemplaza.

## RBAC dinámico (E2)

Pagos por verificar (E5): `GET /juntas/:juntaId/pagos/por-verificar` acepta `q` (recibo, conexión o referencia, máximo 80), `desde`, `hasta`, `metodo`, `limit` hasta 100 y `offset`. Conserva `items,total` y agrega `resumen:{cantidad,total,depositos:{cantidad,total},transferencias:{cantidad,total}}`; todos los totales monetarios son texto con dos decimales, calculados en SQL sobre el conjunto filtrado completo antes de paginar. La pantalla solicita únicamente la página visible; no recorre el conjunto en el cliente.

### Reintentos de cobros (V63)

`POST /juntas/:juntaId/pagos` acepta la cabecera opcional `Idempotency-Key` UUID; inválida devuelve 400. Crear una clave con `crypto.randomUUID()` por intento y reutilizarla con el mismo cuerpo ante error de red. Dentro de la transacción autorizada, Backend toma un advisory lock no bloqueante por junta/UUID antes de consultar el pago existente. La misma clave, conexión y total redondeado en SQL devuelve el detalle habitual con **200** y `Idempotent-Replayed: true`, sin invocar la función ni duplicar pago, aplicaciones, movimientos, recibo o auditoría. Otro total/conexión devuelve 409 «La clave de idempotencia ya se usó con otros datos». Bloqueo ocupado o rechazo concurrente de función/índice devuelve 409 «Hay un cobro en curso con esta clave; vuelva a intentar»; conservar la clave al reintentar. Una clave nueva se pasa como parámetro 12 de `fn_registrar_pago` y responde 201. Sin cabecera se conserva el comportamiento anterior; recibo explícito duplicado sigue dando 409. CORS permite `Idempotency-Key` y expone `Idempotent-Replayed` al navegador.

Contrato e integración del cliente: [solicitud de idempotencia](solicitudes/frontend/2026-11-15T21-16-49-idempotencia-cobros.md). Solo PGlite local verificado; la contención entre sesiones reales de PostgreSQL requiere aceptación posterior.

### Talonario virtual del personal (V64)

`GET /juntas/:juntaId/conexiones/:registroId/talonario?anio=AAAA`, con `cobros.ver`, devuelve `{conexion,anio,tarifa,meses,otrosCargos,totales}`. Año opcional 2000–2100, por defecto año de `fn_hoy()`. Doce meses de enero a diciembre con cargo, estado, monto, pagado, saldo y recibos de pagos registrados no rechazados ni anulados. Sin cargo: actual/pasado `sin_emitir`; futuro `estimado` con la cuota vigente hoy (null si falta). Los estimados no generan cargos. Otros cargos (pegue/reconexión/multa) por año de emisión; totales sobre emitidos no anulados, excluyendo estimados. Dinero de SQL `numeric` como texto de dos decimales, fechas civiles sin UTC y nulos explícitos. Conexión inexistente/ajena → 404, junta ajena o sin permiso → 403. Sin auditoría de negocio.

Contrato completo y diseño imprimible para reemplazar «Talonarios» y «Asistencias»: [solicitud de talonario virtual](solicitudes/frontend/2026-11-15T21-16-49-talonario-virtual.md). La impresión o guardado PDF corresponde al navegador; no hay PDF ni escritura en esta ruta.

Antes de desplegar cada entorno, el DBA debe aplicar las cargas 018 y 019. El arranque comprueba que `permisos` contiene los 35 códigos de `knownPermissions`; catálogo vacío o con un código requerido faltante impide iniciar con el mensaje «catálogo de permisos no cargado: aplique el script 018 del DBA». Los códigos adicionales de la base no impiden iniciar y se ignoran al autorizar: no otorgan capacidades. No existe interruptor de RBAC ni respaldo estático por nombre de rol. Cada petición resuelve la unión de permisos de los roles activos en la junta del recurso; el superadmin exacto conserva el catálogo conocido completo (V56, confirmada 2026-11-15).

`GET /permisos` y las lecturas de roles publican el catálogo y asignaciones reales. `POST /roles`, `PUT /roles/:rolId` y `PATCH /roles/:rolId/estado` requieren `roles.crear` o `roles.editar`. `PUT /roles/:rolId/permisos` exige `{permisos: string[]}` y `roles.permisos`; reemplaza el conjunto de manera idempotente y audita códigos añadidos y retirados dentro de la transacción. Solo superadmin o el administrador exacto de esa junta gestionan roles. No se modifica superadmin ni ningún rol propio; no se otorgan permisos que el actor no posee. Los administradores conservan `usuarios.ver`, `usuarios.crear`, `usuarios.editar`, `usuarios.asignar_roles`, `roles.ver`, `roles.crear`, `roles.editar` y `roles.permisos`. Los triggers invalidan las sesiones de titulares afectados; deben iniciar sesión nuevamente.

El alta administrativa de junta y la aprobación crean la plantilla del DBA: cinco roles, todos los permisos para `admin_j<N>`, cero para los otros cuatro. Los roles creados desde la API nacen sin permisos.

El registro público conserva sus cuatro campos obligatorios y no solicita DNI. La aprobación privada exige `{dni}` con exactamente 13 dígitos; un DNI existente devuelve 409 sin identificar a su titular. El alta administrativa de usuarios también exige DNI y la edición permite corregirlo. Las respuestas muestran únicamente los cuatro primeros dígitos y ocultan el resto. La aprobación crea los cinco roles locales mediante `sp_crear_roles_junta` dentro de la transacción y asigna los permisos del catálogo al administrador.

La API ejecuta `sp_purgar_ip_solicitudes` al arrancar y cada 24 horas. `PURGE_IP_DAYS` es un entero entre 0 y 36500, con valor inicial 30. Solo se elimina la IP de solicitudes resueltas cuya resolución supera esa antigüedad; pendientes y recientes conservan su IP. No se solapan ejecuciones, los fallos producen un mensaje genérico y el apagado espera la ejecución activa antes de cerrar la base. El temporizador se inicia exclusivamente en `server.ts`, nunca en `buildApp`; no requiere Cron Job.

Ejecución manual por el operador: `npx tsx scripts/purge-solicitudes-ip.ts` desde Backend, con las variables ya exportadas (`DB_TARGET`, su `DATABASE_URL_*` y opcionalmente `PURGE_IP_DAYS`). El script no carga archivos `.env`, imprime solo el número de IP purgadas y no cambia el catálogo. No se ha ejecutado contra ningún entorno compartido durante esta entrega.

### Invitaciones de usuarios

El script 022 debe aplicarse por el DBA en **cada rama antes de desplegar** el código con los 35 permisos (development confirmado; QA/production pendientes). Nuevos permisos: `invitaciones.ver`, `invitaciones.crear`, `invitaciones.revocar`. V56 falla si falta cualquiera de los conocidos y admite extras sin concederles acceso.

Rutas bajo API_PREFIX: GET/POST `/juntas/:juntaId/invitaciones`, POST `/:registroId/reenvio` y `/:registroId/revocacion`; públicas GET `/invitaciones/:token` y POST `/invitaciones/:token/aceptacion`. Contrato, cuerpos y diferencias con Frontend en [solicitud final](solicitudes/frontend/2026-11-16T01-28-43-contrato-invitaciones.md). Se conserva la alta directa previa. A2 (DNI fijado al invitar y cinco intentos) no se implementa: la persona declara DNI al aceptar.

El token aleatorio de 32 bytes se guarda como SHA-256; solo viaja en el correo posterior al commit. La API no lo publica ni lo registra; las URL de invitación quedan redactadas en logs y en 404. Sin SMTP en desarrollo se escribe un archivo privado en `.local/mail/`; en producción requiere correo configurado y AUTH_FRONTEND_URL HTTPS. Fallo de envío devuelve `correoEnviado:false` sin revertir los datos confirmados. Crear y sus roles, reenvío, revocación y aceptación se auditan en su misma transacción, con correo enmascarado.

Públicas con no-store: GET 20/hora/IP, aceptación 10/hora/IP; enlace inválido, vencido, revocado, usado o junta inactiva devuelve el mismo 404. Reenvío máximo cinco, espera mínima 60 segundos. `sp_purgar_invitaciones(90)` se ejecuta al arrancar y diariamente sin solapamiento, con cierre coordinado; no cambia la purga de IP existente. La prueba F que menciona «cuarta petición» se interpreta según el límite explícito D: la undécima aceptación devuelve 429.

### Foto de perfil privada

Rutas bajo API_PREFIX: PUT/GET/DELETE `/auth/me/foto` para la propia cuenta; GET `/usuarios/:usuarioId/foto` para superadmin o `usuarios.ver` en junta común; DELETE de esa ruta solo superadmin. Sin junta común la consulta devuelve 404; la cuenta consultada puede estar desactivada y conservar su foto. Las sesiones con cambio inicial pendiente no acceden a estas rutas.

PUT binario crudo JPEG/PNG/WebP de 1–2097152 bytes, comprobado por firma; devuelve `{url,expiraEn,actualizadaEn}`. GET devuelve `{url,expiraEn}`, firmado por 300 segundos; DELETE 204. No hay fotos ni URL en listados, auditoría o logs. Pedir nueva URL al mostrar/renovar la imagen; respuestas no-store. [Contrato Frontend completo](solicitudes/frontend/2026-11-16T01-45-50-contrato-foto-perfil.md).

Variables explícitas validadas en `config/env.ts`: `AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` (región prevista us-east-2) y `FOTOS_PERFIL_BUCKET` opcional (defecto fotos-perfil). No se usa la cadena de credenciales AWS de la máquina. SDK con forcePathStyle, retryMode standard y maxAttempts 3 (incluye espera ante 503 SlowDown). Variables incompletas: la API arranca y las cinco rutas de foto devuelven 503 ALMACENAMIENTO_NO_CONFIGURADO a una petición autenticada/autorizada; almacenamiento fallido devuelve 502 ALMACENAMIENTO_NO_DISPONIBLE, sin detalles privados.

Orden: autorización, upload con clave usuarios/{id}/{uuid}.ext y firma local, transacción de fila usuarios_fotos más auditoría; si falla, compensación del objeto nuevo; después del commit, borrado del anterior. DELETE confirma fila/auditoría antes de borrar objeto. Error de limpieza posterior no revierte una operación confirmada: aviso técnico genérico, posible huérfano. Se respeta el bucket guardado al firmar/borrar la referencia anterior. Ninguna transacción SQL pretende hacer atómico un servicio remoto.

Despliegue: **script 021 en la rama antes del código** (development/qa confirmados por el plan; production pendiente) y **AWS_* en Render por servicio, con credenciales de su rama**; bucket privado. `.env.example` solo documenta nombres vacíos. No se leyó ni modificó `.env`, ni se ejecutó SQL o almacenamiento remoto en esta tarea. Pruebas con adaptador en memoria; el SDK solo se probó firmando localmente con credenciales ficticias. Falta aceptación de almacenamiento y QA reales.
