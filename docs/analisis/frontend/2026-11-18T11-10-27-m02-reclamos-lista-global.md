# M-02 · Reclamos: lista global desde Abonados y conexiones

- Fecha y hora (ISO completo): 2026-11-18T11:10:27-06:00
- Área: Frontend (sin cambios en Backend ni en la base de datos)
- Origen: QA, hallazgo M-02 («Reclamos (/abonados ➔ Conexiones)»)
- Estado: aprobado por el responsable para implementarse ahora, antes de la parte 2 (Conexiones) de «Abonados y conexiones»

## 1. Hallazgo de QA
«Añadir acceso a una lista global de reclamos desde /abonados o el menú, aprovechando el endpoint existente de reclamos por junta. Valor: visibilidad real de los reclamos del contador global y resolución rápida de quejas sin navegar a ciegas.»

## 2. Qué hay hoy (verificado en el código)
- **API:** `GET /juntas/:juntaId/reclamos` (permiso `reclamos.ver`) acepta `categoria`, `tipo`, `estado`, `conexionId` (**opcional**), `q`, `desde`, `hasta`, `limit` y `offset`, y devuelve `{items, total, resumen{abiertos, enProceso, resueltos, rechazados}}`. El resumen es de **toda la junta**; el total respeta los filtros. Cada ítem trae `conexionCodigo` y `abonadoNombre` (nulos si el reclamo no tiene conexión). Detalle, alta, edición, foto y respuesta ya existen (`reclamos.crear`, `reclamos.responder`; SPEC I.reclamos, V62).
- **Interfaz:** los reclamos solo se ven en la pestaña «Reclamos» de la ficha de cada conexión (`components/reclamos-conexion.tsx`), siempre filtrados por esa conexión. No hay forma de ver los reclamos de toda la junta: eso es el «navegar a ciegas».
- **Reutilizable:** `GestionarReclamoDrawer` (ver, responder, rechazar, foto) y `NuevoReclamoDrawer` (alta y edición) reciben la base de la ruta; no dependen de la ficha.

## 3. Alternativas evaluadas
| Opción | Veredicto |
|---|---|
| **A. Sección propia «Reclamos» en el menú «Abonados y conexiones»** con la lista global | **Recomendada.** Usa el endpoint tal cual, sin Backend nuevo; encaja con el patrón de interfaz; los reclamos no son una propiedad del abonado (pueden no tener conexión: consultas y solicitudes). |
| B. Filtro «Con reclamos» dentro de Abonados (como la mora) | No viable sin Backend: ni `/abonados` ni `/conexiones` traen datos de reclamos y el reporte de reclamos no agrupa por abonado. Habría que pedir una solicitud a Backend. |
| C. Pestaña extra en la página de Abonados | Mezcla dos listados de naturaleza distinta (personas vs. incidencias) y esconde el acceso detrás de una pestaña; el tablero y el menú no podrían enlazarla. |
| D. Solo un enlace desde la ficha | No resuelve «visibilidad global»: sigue exigiendo entrar conexión por conexión. |

## 4. Solución elegida (A)
1. **Menú:** «Reclamos» (`/reclamos`, permiso `reclamos.ver`) dentro de «Abonados y conexiones», con el orden Abonados, Conexiones, Reclamos, Suspensiones. Título de página «Abonados y conexiones · Reclamos».
2. **Un solo componente de lista (`ListaReclamos`)** que usan la pantalla global y la pestaña «Reclamos» de la ficha. Recibe opcionalmente la conexión: con conexión filtra por ella y ofrece «Nuevo reclamo»; sin conexión muestra toda la junta.
3. **Patrón de interfaz y cero tarjetas:** búsqueda a la vista; atajos de estado (Todos, Abiertos, En proceso, Resueltos, Rechazados) con el conteo de la junta; «Más filtros» con categoría, tipo de problema y fechas; franja de resumen (abiertos y en proceso, y la frase con resueltos y rechazados) solo en la vista global, porque el resumen del servidor es de toda la junta; tabla con su estilo por defecto y fila clicable que abre el drawer de gestión; el código de conexión enlaza a su ficha.
4. **Acciones y permisos:** ver con `reclamos.ver`; responder o rechazar con `reclamos.responder`; editar un reclamo abierto con `reclamos.crear`. Los nombres accesibles `Ver reclamo #N`, `Editar reclamo #N` y `Nuevo reclamo` se conservan para no romper `reclamos.spec.ts`.
5. **Fuera del primer alcance (opcional después):** contador de reclamos abiertos en el menú y «Nuevo reclamo» global con selector de conexión (el alta global necesita elegir conexión con `conexiones.ver`, y un reclamo sin conexión sigue permitido por la API). Por ahora el alta sigue en la ficha.

## 5. Criterios de aceptación propuestos para QA
- Con `reclamos.ver`, `/reclamos` lista los reclamos de **toda la junta**, más recientes primero, con el resumen de la junta y el total filtrado (también en la página vacía).
- Cada filtro (texto, estado, categoría, tipo, desde, hasta) se resuelve en el servidor y reinicia la paginación; «Limpiar» solo aparece con filtros activos.
- Abrir un reclamo desde la lista permite responderlo o rechazarlo (con `reclamos.responder`), ver la foto y editarlo si está abierto (con `reclamos.crear`); tras guardar, la lista y el resumen se actualizan.
- El código de conexión lleva a su ficha; un reclamo sin conexión se muestra como «Sin conexión».
- **Negativos:** sin `reclamos.ver` el menú no muestra «Reclamos», la ruta responde con aviso de permisos y **no hace peticiones**; otra junta no se ve; cambiar de junta descarta lo mostrado antes de responder (V14); errores recuperables con «Volver a intentar».
- Pestaña de la ficha sin regresiones: sigue filtrando por la conexión y conserva sus acciones.
- Móvil y escritorio, teclado (Enter sobre la fila) y modo claro y oscuro.

## 6. Riesgos y mitigación
| Riesgo | Mitigación |
|---|---|
| El resumen del servidor es global de junta: puede confundir en la pestaña de una conexión | La franja y los conteos solo se muestran en la vista global |
| Reclamos sin conexión no se pueden editar desde la lista (el drawer de edición exige conexión) | Se oculta «Editar» cuando `conexionId` es nulo; se anota como mejora para el carril Backend/Frontend si se necesita |
| Submenú más largo | Orden por flujo de trabajo y sin duplicar entradas |
| E2E de la ficha | Se conservan los nombres accesibles; se agregan pruebas nuevas de permisos y cambio de junta |

## 7. Alcance y límites
Solo Frontend, sin dependencias nuevas ni cambios de API. No se toca Backend ni el DBA. Mejoras que sí requerirían a otro carril (ninguna imprescindible hoy): total de reclamos abiertos por abonado en `/abonados` o un reporte agrupado por conexión.
