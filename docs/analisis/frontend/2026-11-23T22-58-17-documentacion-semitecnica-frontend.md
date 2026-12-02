# Documentación semitécnica del Frontend de Water Seven

- Fecha y hora (ISO completo): 2026-11-23T22:58:17-06:00
- Área: Frontend
- Estado del código descrito: rama `Frontend-buscador-combo-boxes`, 23 de noviembre de 2026
- Alcance: todo lo construido en el Frontend **excepto Finanzas** (Cuentas, detalle de cuenta, Categorías y destino contable, Cierre de cuentas, Informes) **y Conciliación**, que cuelga del mismo menú y tiene su propio documento de propuesta (`2026-11-22T00-35-38-propuesta-modulo-conciliacion.md`).
- Para quién: equipo de desarrollo y QA que necesita entender cómo está hecho el Frontend sin leer todo el código. Para ver qué prueba cada pantalla, consulta además `Frontend/docs/qa/`.

---

## 1. Qué es y qué hace

Water Seven es el sistema de gestión de **juntas de agua**: abonados y conexiones, cobros y caja, reclamos, suspensiones, catálogos y tarifas, calendario de distribución, usuarios, roles y permisos, y una bitácora de auditoría. El Frontend es una **aplicación de una sola página (SPA)** que consume la API del Backend; no tiene datos propios ni persistencia local de negocio.

Principios que se repiten en todo el código:

1. **El servidor decide.** Ocultar un botón o una ruta es comodidad (UX), no seguridad: el Backend verifica sesión, junta, rol y permiso en cada petición.
2. **Sin datos inventados.** Ninguna pantalla operativa muestra cifras de demostración. Si una ruta del Backend no existe, la pantalla lo dice («módulo no disponible»).
3. **Aislamiento entre juntas.** Al cambiar de junta o de cuenta se descarta todo lo cargado antes de mostrar lo nuevo (regla V14 del SPEC).
4. **El formulario no pierde lo escrito.** Ante un error, se conserva lo digitado y se muestra una causa segura; el éxito se anuncia solo cuando el servidor ya persistió (V15).

---

## 2. Stack y herramientas

| Pieza | Tecnología | Notas |
|---|---|---|
| Lenguaje y UI | TypeScript, React 19 | Componentes de función y hooks |
| Empaquetado | Vite 8, plugin de React | Alias `@` → `src/` |
| Estilos | Tailwind CSS 4 | Sin `tailwind.config`; tokens en `src/index.css` |
| Componentes base | shadcn/ui (estilo `radix-nova`, base `neutral`) + Radix | Archivos en `src/components/ui/`; también un bloque de `@reui` (`reui/stepper.tsx`) |
| Iconos | lucide-react | |
| Rutas | react-router 8 (`BrowserRouter`) | Rutas declaradas en `src/App.tsx` |
| Validación de respuestas | Zod 4 | Contratos en `src/lib/modulos/` |
| Notificaciones | sonner | Envuelto por `src/lib/avisar.ts` |
| Gráficos | recharts (vía `ui/chart.tsx`) | Dashboard |
| Fechas | date-fns, react-day-picker | |
| Paneles y comandos | vaul (drawers), cmdk (buscadores con lista) | |
| Contraseñas | @zxcvbn-ts | Medidor de fortaleza en formularios |
| Pruebas | Playwright (E2E) | Con base PostgreSQL embebida (PGlite) |
| Lint | oxlint | |
| Tipos | TypeScript `tsc -b` | El `build` falla si hay errores de tipo |

Scripts (`Frontend/package.json`): `dev`, `build` (`tsc -b && vite build`), `lint`, `preview`, `test:e2e`.

**Restricciones del proyecto** (en `Frontend/CLAUDE.md` y `RULES.md` §8):
- Todo componente de interfaz sale de **shadcn**; no se crean componentes de UI propios. Se **componen** los existentes.
- No se modifican los archivos de `components/ui/` salvo que sea indispensable.
- Colores solo con tokens semánticos (`bg-primary`, `text-muted-foreground`), nunca valores sueltos.
- Las páginas y layouts ensamblan componentes; no definen elementos de UI nuevos.
- Tailwind v4: clases directas del tema o `bg-(--variable)`; **nunca** `bg-[--variable]` (compila a CSS inválido sin avisar).
- Sin dependencias nuevas sin confirmación (RULES §2.2).
- Texto de interfaz en español neutro con tuteo.

---

## 3. Arquitectura

### 3.1 Vista general

```
 Navegador
 ┌──────────────────────────────────────────────────────────────────┐
 │  main.tsx → App.tsx                                              │
 │   ThemeProvider → Notificaciones (sonner) → TooltipProvider      │
 │    └ BrowserRouter → AuthProvider ─┬ AvisoSolicitudes (vigilante)│
 │                                    └ Routes                      │
 │        públicas: inicio, acerca, login, registro, invitación…    │
 │        protegidas (RequireAuth + permiso):                       │
 │          ScopedAppLayout  (menú lateral + encabezado, por junta) │
 │          ScopedAdminLayout (administración general, superadmin)  │
 │                                                                  │
 │  Pantalla ─ useModuloJunta / useModulo ─ api() ──────────────┐   │
 │      │            (valida con Zod)                           │   │
 │      └ useAccionJunta (escritura → invalida listas)          ▼   │
 └───────────────────────────────────────────────  fetch + cookie ─┘
                                                     │
                                          API del Backend (/juntas/:id/…)
```

### 3.2 Estructura de carpetas (`Frontend/src`)

| Carpeta | Contenido |
|---|---|
| `pages/` | Una pantalla por archivo (37). Solo arman componentes y hooks |
| `layouts/` | `app-layout` (junta) y `admin-layout` (administración general) |
| `components/` | Componentes compartidos y de cada módulo |
| `components/ui/` | Piezas de shadcn (accordion, dialog, drawer, table, sidebar, sonner, etc.) |
| `components/tabla/` | Banda de filtros, combobox con buscador, encabezado ordenable |
| `components/cobros/`, `abonados/`, `reclamos/`, `dashboard/`, `calendario/`, `tarifas/`, `reportes/`, `landing/` | Piezas de cada módulo |
| `hooks/` | Acceso a datos y utilidades de estado (20 hooks) |
| `lib/` | Cliente de API, formato, reglas de dominio y presentación |
| `lib/modulos/` | Contratos Zod de la API, dinero, etiquetas y utilidades de consulta |
| `lib/reportes/` | Armado de cada reporte (columnas, filas, cifras, CSV) |
| `index.css` | Tokens del tema, utilidades y reglas de impresión |
| `e2e/` (en `Frontend/`) | Pruebas Playwright y sus ayudas (`fixtures.ts`) |

### 3.3 Capas

1. **Presentación:** páginas y componentes. No hablan con la red directamente.
2. **Estado y datos:** hooks (`use-modulo`, `use-api-resource`, `use-carga-completa`, …) y los proveedores (`AuthProvider`, `CatalogosProvider`, `RolesProvider`, `ThemeProvider`).
3. **Acceso a la API:** `lib/api.ts` (una sola puerta de salida) y los contratos Zod de `lib/modulos/`.
4. **Reglas de dominio del cliente:** dinero, fechas civiles, máscara de DNI, presentación de la bitácora.

---

## 4. Sesión, autorización y contexto de junta

**Archivo clave:** `src/lib/api.ts` y `src/components/auth-provider.tsx`.

- **Token de acceso solo en memoria.** No se guarda en `localStorage` ni `sessionStorage`. Al recargar, la **cookie `HttpOnly` de refresco** restaura la sesión (`refreshSession`).
- **Refresco serializado:** un único vuelo de refresco a la vez dentro de la pestaña, y `navigator.locks` lo serializa **entre pestañas**.
- **Varias pestañas:** un `BroadcastChannel` (`water7-auth`) avisa cuando la sesión cambia o se cierra; cerrar sesión en una pestaña limpia las demás.
- **Recarga en caliente (HMR):** si el cliente de autenticación se actualiza, se recarga el documento para que el contexto y el cliente compartan la misma sesión (V18).
- **Errores tipados:** `ApiError` trae `status`, `code`, `message` y `details` (por ejemplo `{ campo }` en un 409 por dato duplicado). Un fallo de red se normaliza a `NETWORK_ERROR` con un mensaje comprensible, sin la palabra «API».
- **`AuthProvider`** expone: `session`, `loading`, `juntas`, `juntaId` (junta activa), `selectJunta`, `can(permiso)`, `contextLoading` e `identityKey`.
  - La junta activa sale de `?junta=` en la URL, luego de la última elegida (`localStorage`, solo como preferencia) y, si no, de la primera activa.
  - `can()` devuelve verdadero para el **superadministrador** o si la membresía de la junta activa incluye el permiso.
  - `identityKey` (`usuario:revisión`) es la llave que invalida cualquier dato al cambiar de cuenta.
- **Guardias de ruta:** `RequireAuth` (sesión, cambio obligatorio de contraseña y, opcionalmente, un permiso) y `RequireSuperadmin`. Mientras comprueban, muestran la carga con el logo.
- **Permisos son códigos `modulo.accion`** (por ejemplo `abonados.ver`, `cobros.editar`, `catalogos.ver`). El catálogo vive en la base y el Backend; el Frontend solo pregunta `can("…")`.

---

## 5. Capa de datos

| Pieza | Para qué sirve |
|---|---|
| `useApiResource(path, identityKey)` | Lectura simple con `loading`, `error` y `reload`. La respuesta se descarta si cambió la identidad o la ruta (V14) |
| `useModulo({ path, consulta, identityKey, schema })` | Lectura de un módulo: **valida con Zod**, conserva la lista anterior mientras llega la nueva (`actualizando`), distingue `api`, `cargando`, `error`, `sin-acceso` y `no-disponible` |
| `useModuloJunta({ permiso, sub, consulta, schema })` | Atajo para `/juntas/:juntaId{sub}`; si la cuenta no tiene el permiso, no hace la petición (`sin-acceso`) |
| `useAccionJunta()` | Escritura: espera a que el servidor persista y luego **invalida todas las listas abiertas** (`invalidarModulos`) |
| `useCargaCompleta` | Recorre todas las páginas de una lista (máximo 2 000 filas) para reportes |
| `useDebounced` | Retrasa búsquedas mientras se escribe |
| `EstadoModulo` | Componente que traduce `origen` a: aviso de permiso, carga, error con «Reintentar» o «módulo no disponible» |

**Contratos (`lib/modulos/`):** convenciones fijas: ids enteros, **dinero como texto decimal de 2 decimales**, fechas civiles `AAAA-MM-DD`, instantes ISO con zona y nulos explícitos. Si la respuesta no cumple el esquema, la pantalla muestra un error seguro en vez de datos a medias.

**«Módulo no disponible»:** solo un `404 NOT_FOUND` con el mensaje `Ruta no encontrada: …` se interpreta así; cualquier otro error (401, 403, 5xx, red, un 404 de un recurso) se trata como error real con reintento.

**Listas paginadas por el servidor:** los filtros y la búsqueda se envían a la API (`conQuery`); el total y los resúmenes vienen del servidor, no se calculan en el navegador.

---

## 6. Reglas de dominio en el cliente

- **Dinero** (`lib/modulos/dinero.ts`, `lib/cuenta.ts`, `lib/modulos/formato.ts`): texto decimal y **centavos enteros con `BigInt`**. Nunca se suma ni se multiplica con `Number` (RULES §7.2). Se probó un caso con `90071992547409.92 + 0.01`.
- **Fechas y horas civiles** (`lib/hora-honduras.ts`): zona `America/Tegucigalpa` (UTC−6 todo el año), formato de 12 horas. Una fecha civil no se convierte a UTC. Ejemplo conocido: la fecha de registro de un abonado llega como instante UTC y se convierte al día de Honduras antes de mostrarla.
- **DNI enmascarado** (`lib/abonados.ts`): `0801-••••-•••••`. El servidor ya lo entrega enmascarado en listados; el cliente usa el mismo formato en todas las pantallas.
- **Bitácora** (`lib/bitacora-presentacion.ts`): etiquetas legibles, módulo y categoría de cada acción (sesión, creación, edición, anulación) y descripción humana de cada evento.

---

## 7. Sistema visual y componentes compartidos

### 7.1 Tema

`ThemeProvider` guarda en `localStorage` (`preferencias-diseno`) el **modo** (claro, oscuro o sistema) y el **preset de color** (`lib/presets.ts`: azul, zinc, verde, violeta, naranja…). La pantalla `Preferencias` los cambia. Los colores salen de variables CSS en `index.css`.

### 7.2 Patrones de interfaz

Se adoptó una línea de diseño **sin tarjetas**: secciones separadas por líneas divisorias (`Separator`) y franjas de cifras en vez de recuadros. Se aplica en Dashboard, Configuración de la junta, ficha de la conexión, Abonados, Reclamos y otras.

| Componente | Para qué se usa |
|---|---|
| `AccionesFila` | Único control de acciones de una fila: botón de opciones (⋮) |
| `filaClicable` / `tarjetaClicable` | La fila entera abre el detalle con clic, Enter o espacio; los controles interiores detienen el clic |
| `BandaFiltros` | Banda de búsqueda y filtros con rayado diagonal, a todo el ancho |
| `FranjaResumen` (`cobros/bloques.tsx`) | Cifras en una fila separada por divisores verticales, sin tarjetas |
| `Ficha` | Detalle con aspecto de plantilla de correo: cabecera, secciones y acciones; es el cuerpo de todos los paneles de detalle |
| `FormDrawer` (`catalogo-drawers.tsx`) | Estructura común de los formularios en panel lateral |
| `EstadoVacio` | Estado vacío con ícono, título, explicación y acción opcional |
| `estados-carga.tsx` | Esqueletos con la forma de lo que va a aparecer (tabla, lista, formulario) con `role="status"` |
| `CampoFecha` | Fecha escrita (`25/12/1980`, `25-12-1980`, `1980-12-25`) convertida a ISO real |
| `ComboboxFiltro` | Lista con buscador (Popover + Command), usada en Bitácora y filtros largos |
| `TextoConPopover` + `useCortado` | Texto largo se corta con «…» y se lee completo al tocarlo o con Enter |
| `EncabezadoOrdenable` | Orden por columna con teclado y `aria-sort` |
| `descartar-cambios` | Confirmación antes de cerrar un formulario con cambios sin guardar |

### 7.3 Accesibilidad y responsividad

- Elementos semánticos, `label` asociado a cada campo, foco visible, nombres accesibles y contraste AA.
- **Consultas de contenedor** (`@xl/main`, `@2xl/main`, …): las tablas muestran sus columnas según el **ancho real del contenido** (ya descontado el menú lateral), no el de la ventana. En pantallas angostas quedan las columnas clave y lo demás pasa a una línea de apoyo o al detalle de la fila.
- Estados completos en cada pantalla: carga, vacío, error con reintento, éxito y prevención de doble envío.
- Las E2E comprueban que no haya **scroll horizontal** en móvil y tableta en las pantallas rediseñadas.

---

## 8. Rutas, layouts y menú

### 8.1 Layouts

- **`ScopedAppLayout` / `app-layout.tsx`:** menú lateral (`AppSidebar`) con el selector de juntas arriba, encabezado con título de la pantalla y el contenido. Los grupos del menú son **General**, **Administración** y **Módulos**, y cada entrada aparece solo si la cuenta tiene el permiso.
- **`ScopedAdminLayout` / `admin-layout.tsx`:** «Administración general» (solo superadmin): barra superior de «Mis juntas», menú lateral propio (`MenuAdministracion`) y contenido.
- Los dos se envuelven con proveedores por contexto (`CatalogosProvider`, `RolesProvider`).

### 8.2 Rutas públicas

| Ruta | Pantalla |
|---|---|
| `/` | Página de inicio (landing) con entrada animada del logo |
| `/acerca` | Informe público de alcance (secciones con índice y acceso por teclado) |
| `/login`, `/olvide-contrasena`, `/cambiar-contrasena` | Acceso y recuperación |
| `/registro`, `/registro/enviada` | Solicitud de registro de una junta y pantalla de agradecimiento |
| `/invitacion/:token` | Aceptación de una invitación (enlace de un solo uso) |

### 8.3 Rutas protegidas (sin Finanzas)

| Ruta | Permiso | Pantalla |
|---|---|---|
| `/juntas` | sesión | «Mis juntas»: lista de juntas en filas o tarjetas |
| `/dashboard` | sesión (se adapta) | Resumen de la junta |
| `/abonados`, `/abonados/conexiones/:codigo` | `abonados.ver` | Abonados y ficha de conexión |
| `/conexiones` | `conexiones.ver` | Conexiones |
| `/reclamos` | `reclamos.ver` | Reclamos de toda la junta |
| `/suspensiones` | `cobros.ver` | Historial y gestión de suspensiones |
| `/cobros/emision` · `/cargos` · `/caja` · `/verificar` | `cobros.ver` | Generar mensualidades, Cargos, Caja y recibos, Pagos por verificar |
| `/tarifas/conexiones` | `catalogos.ver` | Tarifa aplicada por conexión |
| `/catalogos`, `/catalogos/calles`, `/catalogos/tipos`, `/catalogos/tarifas` | `catalogos.ver` | Sectores, Calles, Tipos de tarifa y Tarifas (cuatro pestañas de una página) |
| `/calendario` | `catalogos.ver` | Calendario de distribución |
| `/configuracion` | `juntas.ver` | Configuración de la junta |
| `/bitacora` | `bitacora.ver` | Bitácora de auditoría |
| `/usuarios`, `/usuarios/invitaciones` | `usuarios.ver` / `invitaciones.*` | Miembros e invitaciones |
| `/mi-perfil`, `/preferencias` | sesión | Perfil y apariencia |
| `/admin/solicitudes-registro`, `/admin/roles-y-permisos`, `/admin/cuentas` | superadmin | Administración general |

Las direcciones antiguas (`/solicitudes-registro`, `/roles-y-permisos`, `/usuarios/cuentas`) redirigen a su nueva ubicación en `/admin/…`.

---

## 9. Pantallas y módulos construidos

### Acceso y registro
- **Login, recuperación y cambio de contraseña:** formularios con política de contraseña de 12 a 128 caracteres, medidor de fortaleza y fondo interactivo (`fondo-auth`). Si la cuenta tiene cambio obligatorio, las guardias llevan a `/cambiar-contrasena`.
- **Registro de juntas:** formulario público con ayudas por campo; no crea juntas ni cuentas, solo una solicitud (el superadmin la resuelve).
- **Invitación:** el enlace trae un token; la persona define DNI y contraseña y la cuenta queda lista sin abrir sesión.

### Inicio y juntas
- **Página de inicio:** secciones de presentación (hero, acerca, módulos, funciones, pasos, preguntas, equipo, llamado), con una **entrada animada** del logo la primera vez por sesión.
- **Mis juntas:** juntas del usuario como filas o tarjetas, con menú de acciones y entrada a cada junta.
- **Dashboard:** reglas vigentes de la junta, indicadores a la fecha (abonados, conexiones morosas, a suspender, deuda), pendientes del día, pagos del mes elegido (gráfico) y los 10 morosos con más deuda. Cada bloque respeta los permisos.

### Abonados y conexiones
- **Abonados:** lista con búsqueda y filtros, atajos de mora (usan el reporte de morosos del servidor), ficha de detalle con conexiones y estado de cuenta, alta y edición, activar o desactivar.
- **Conexiones y ficha de conexión:** estado (solicitada, activa, suspendida, cancelada), cambios de sector, calle o tarifa, estado de cuenta paginado, **talonario virtual** de 12 meses con meses futuros estimados y reclamos de la conexión.
- **Reclamos:** lista de toda la junta con filtros y resumen por estado; se responden desde la misma lista; foto adjunta con validación.
- **Suspensiones:** historial paginado con detalle; suspender (con umbral de mora de la junta o forzado con motivo) y reconectar.

### Cobros
- **Generar mensualidades:** vista previa de la emisión y confirmación antes de escribir; la repetición no duplica.
- **Cargos:** lista con filtros y resumen; detalle con aplicaciones de pago y anulación con motivo.
- **Caja y recibos:** registro de cobros con reintento seguro (llave de idempotencia), recibo con diseño contable (datos de la junta, rubros, total con valor en letras, firma o **sello**, versión del sistema), descarga como imagen, **compartir** con la hoja nativa del sistema donde exista y un diálogo propio donde no.
- **Sello de la junta:** una imagen PNG por junta que se carga y se valida en el servidor; el recibo la muestra a la izquierda, sobre el valor en letras y el estado (nunca sobre el recuadro del total), semitransparente y girada, y el recibo se ve siempre sobre fondo blanco aunque el tema sea oscuro.
- **Pagos por verificar:** cola paginada de los pagos pendientes de verificación, con indicadores calculados por el servidor.

### Catálogos y calendario
- **Catálogos:** sectores, calles (ligadas a un sector), tipos de tarifa (requisitos de tercera edad y cisterna) y tarifas con vigencia, con corrección y cancelación (definitiva) cuando no tienen cargos. Los datos viven en `CatalogosProvider`.
- **Tarifa por conexión:** excepción de tarifa por conexión (tipo activo de la misma junta).
- **Calendario:** vistas de mes, semana y día; configuración del ciclo de distribución, generación de turnos por rango (hasta 366 días) y alta, edición y cancelación de turnos.

### Administración
- **Configuración de la junta:** datos, costos y reglas (umbral de mora, vencimiento), con secciones separadas por línea.
- **Usuarios, invitaciones, roles y permisos:** miembros con ficha y acciones según quién consulta; invitaciones con reenvío y revocación; roles por junta y asignación de permisos (sin escalada de privilegios).
- **Bitácora:** tabla con persona, rol, junta, acción coloreada por categoría y descripción; filtros combinados que se aplican solos; detalle con el antes y el después (`detalle.cambios`).
- **Administración general (superadmin):** solicitudes de registro (aprobar o rechazar con ficha), roles y permisos de cualquier junta y todas las cuentas.
- **Mi perfil y Preferencias:** datos, foto de perfil (almacenamiento externo, URL firmada de corta vida) y tema.

---

## 10. Funcionalidades transversales

### 10.1 Notificaciones
`sonner` se monta una vez (`Notificaciones`). Las pantallas no lo usan directo: llaman a `avisar` (`exito`, `error`, `aviso`, `info`, `promesa`) o a `avisarExito` / `avisarError` (`lib/avisar.ts`). Los títulos son cortos y el detalle va aparte. Los avisos **no reciben clics**, salvo su botón de acción y el de cerrar, para que nunca tapen controles de la página.

### 10.2 Carga con el logo
`CargandoLogo` dibuja los contornos de la «7», los rellena, los mantiene y los desvanece en un ciclo de 2,8 s, sin texto visible (solo un aviso para lectores de pantalla). Con «reducir movimiento» muestra el logo relleno y quieto. Se usa en la comprobación de sesión y en la carga de la junta. `IntroLogo` lo muestra como entrada de la página de inicio, solo la primera vez por sesión del navegador.

### 10.3 Solicitudes de registro pendientes (solo superadmin)
`AvisoSolicitudes` consulta cada 30 s (mientras la pestaña está visible y al volver a ella) el total de solicitudes pendientes y lo comparte por `useSolicitudesPendientes`. Con ese número se muestran **badges** en el menú de administración y en el selector de juntas, y un aviso «Nueva solicitud de registro» cuando el total sube. La primera consulta no avisa y el aviso no incluye datos de la solicitud. Es consulta periódica, no un canal en vivo (ver §14).

### 10.4 Selector de juntas
Popover con buscador (sin distinguir acentos), lista con altura máxima y desplazamiento, junta actual marcada, juntas inactivas deshabilitadas y acceso a «Administración general» para el superadmin. El nombre largo de la junta actual se lee completo en un tooltip.

### 10.5 Reportes con vista previa, CSV e impresión
Un reporte ya armado es una **tabla de texto** (`ReporteTabla`: columnas, grupos de filas, cifras y filtros aplicados). De esa misma estructura salen la hoja de vista previa, la copia que se imprime y el CSV, así que no pueden diferir entre sí.

- **Hoja** (`hoja-reporte.tsx`): papel blanco siempre, encabezado opcional con los datos de la junta, filtros impresos, versión del sistema y numeración de páginas.
- **Impresión:** un portal `[data-reporte-impresion]` se monta solo al imprimir; `@page` fija tamaño y márgenes; el diálogo del navegador también guarda como PDF.
- **CSV:** UTF-8 con BOM, y las celdas que empiezan con `= + - @` se neutralizan contra inyección de fórmulas.
- **Carga completa:** `useCargaCompleta` recorre todas las páginas (tope de 2 000 filas, con aviso en la hoja si hay más).
- **Módulos con reporte hoy:** Abonados (piloto), Usuarios, Invitaciones, Roles y permisos, Bitácora y Reclamos. Los reportes que incluyen DNI (Abonados y Usuarios) lo muestran enmascarado.
- **Responsivo:** en pantallas pequeñas el modal alterna «Vista previa» y «Opciones»; la vista previa usa fichas.

### 10.6 Tablas
Convención común: la fila entera abre el detalle, el botón ⋮ concentra las acciones secundarias, los encabezados ordenables son accesibles y las columnas se adaptan al ancho del contenido.

---

## 11. Pruebas y calidad

- **E2E con Playwright** (`Frontend/e2e/`, 22 archivos de prueba): cada ejecución levanta una **API demo con PostgreSQL embebido (PGlite) nuevo** y puertos locales exclusivos; no usa credenciales ni bases reales y no modifica la demo manual. Un solo worker, 60 s por prueba.
- **Qué cubren:** acceso y sesión, permisos negativos (sin permiso no se piden datos), aislamiento entre juntas, errores de red recuperables, formularios que conservan lo escrito, reportes, accesibilidad por teclado y capturas en móvil, tableta y escritorio, claro y oscuro.
- **Reglas de las pruebas:** sin pausas fijas (se sincroniza con la petición y el render); avisos por rol y texto (`aviso()` en `fixtures.ts`); para mover o renombrar un enlace que usan las E2E hay que avisar a QA.
- **Calidad en cada cambio:** `tsc` (tipos), `oxlint` y las E2E del área tocada. En CI (`.github/workflows/ci.yml`) corren backend, frontend y E2E (en fragmentos, con un agregador); un commit con pruebas fallando se rechaza.
- **Aceptación:** «CI verde» no equivale a «QA aprobado». La documentación para QA (flujos, casos y glosario) está en `Frontend/docs/qa/`.

---

## 12. Decisiones de diseño principales

| Decisión | Motivo |
|---|---|
| Token de acceso solo en memoria + cookie `HttpOnly` de refresco | Reduce el robo de sesión por scripts; recargar restaura la sesión |
| Validar **toda** respuesta con Zod antes de pintarla | Un contrato roto se ve como error seguro, no como datos incorrectos |
| Dinero como texto y centavos `BigInt` | Evitar errores de redondeo con `Number` |
| Fechas civiles de Honduras, sin pasar por UTC | Que un día no «salte» según la hora del servidor |
| Descartar datos al cambiar de junta o cuenta (`identityKey`) | Nunca mostrar datos de otra junta (V14) |
| Invalidación global tras cada escritura | Todas las listas abiertas se actualizan sin recargar |
| Permisos en el cliente solo como UX | La seguridad real está en el servidor |
| Diseño sin tarjetas, con divisores y franjas | Menos ruido visual y mejor aprovechamiento del ancho |
| Consultas de contenedor en lugar de puntos de corte de ventana | Las columnas dependen del ancho real del contenido, descontado el menú |
| Reportes como tabla de texto compartida por hoja, impresión y CSV | Una sola fuente: lo que se ve es lo que se imprime y exporta |
| Avisos con `sonner` (estándar de shadcn) y sin clics | Consistencia con el sistema de componentes y sin tapar botones |
| Consulta periódica de 30 s para las solicitudes nuevas | El Backend aún no ofrece un canal de eventos |
| Pruebas con base embebida desechable | Aislamiento total y repetibilidad en CI |

---

## 13. Cómo se trabaja (proceso)

Resumen de `RULES.md` aplicado al Frontend:
- **Carril Frontend** = `Frontend/`. Lo que necesita Backend o DBA (API nueva, SQL, esquema) se pide con una **solicitud de traspaso** en `docs/solicitudes/<área>/` y se anota en `INDICE.md`.
- Las **confirmaciones antes de cambios relevantes** y el plan breve previo son obligatorios; los commits, ramas y PR los hace el equipo humano.
- Cada tarea terminada deja una **entrada al inicio de `docs/BITACORA.md`**.
- Los análisis y propuestas se guardan en `docs/analisis/<área>/` con fecha y hora completas.

---

## 14. Límites y pendientes conocidos

- **Finanzas y Conciliación** quedaron fuera de este documento. Conciliación funciona con **datos de ejemplo** hasta que Backend publique su API (script 027 del DBA y solicitudes en `docs/solicitudes/`).
- **Aviso en vivo de solicitudes:** hoy es consulta cada 30 s (hasta 30 s de retraso). Un aviso instantáneo requeriría que Backend publique un canal de eventos (SSE o similar).
- **Dependencia sin uso:** `sileo` sigue en `package.json` aunque ya no se usa; se quita con `npm uninstall sileo` (lo ejecuta el usuario).
- **Reportes pendientes:** faltan Cobros, catálogos (Sectores, Calles, Tipos, Tarifas), Calendario y otros; el armazón del modal de reportes está repetido en cada módulo y se evalúa generalizarlo.
- **Pruebas:** la suite completa (182 pruebas) se ejecutó el 23 de noviembre con 180 aprobadas y 2 fallos ya corregidos o aislados; **no** se ha revisado con teclado junto a QA ni en dispositivos reales las pantallas más recientes (carga con logo, selector de juntas, popovers).
- **DNI completo en reportes:** solo se muestra enmascarado; entregarlo completo requiere una solicitud a Backend (permiso y auditoría) ya redactada.
- **Elementos heredados:** `CargandoPagina` quedó sin uso y `pago-drawer.tsx` está pendiente de revisión.

---

## 15. Mapa de archivos para empezar

| Si necesitas… | Empieza por… |
|---|---|
| Entender el arranque y las rutas | `src/App.tsx`, `src/main.tsx` |
| La sesión y los permisos | `src/lib/api.ts`, `src/components/auth-provider.tsx` |
| Cómo se leen y escriben datos | `src/hooks/use-modulo.ts`, `src/lib/modulos/fuente.ts` |
| Los contratos de la API | `src/lib/modulos/contratos*.ts` |
| El menú y los títulos | `src/components/app-sidebar.tsx`, `src/layouts/app-layout.tsx` |
| Patrones de tabla y detalle | `src/components/acciones-fila.tsx`, `src/lib/fila-clicable.ts`, `src/components/ficha.tsx`, `src/components/tabla/` |
| Recibos, sello y compartir | `src/components/cobros/recibo-drawer.tsx`, `src/lib/recibo.ts`, `src/lib/sello-recibo.ts` |
| Reportes | `src/lib/reportes/`, `src/components/reportes/` |
| Avisos y cargas | `src/lib/avisar.ts`, `src/components/cargando-logo.tsx`, `src/components/estados-carga.tsx` |
| Pruebas | `Frontend/e2e/`, `Frontend/e2e/fixtures.ts`, `Frontend/playwright.config.ts` |
