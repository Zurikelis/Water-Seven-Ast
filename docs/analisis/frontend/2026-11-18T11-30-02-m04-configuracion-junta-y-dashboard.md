# M-04 · Configuración de la junta y Dashboard

- Fecha y hora (ISO completo): 2026-11-18T11:30:02-06:00
- Área: Frontend (sin cambios en Backend ni en la base de datos)
- Origen: QA, hallazgo M-04 («Administración → Configuración de la Junta», informe del 17–18 nov 2026)
- Decisiones del responsable (2026-11-18): página propia `/configuracion`; entrada de menú con `juntas.ver` (lectura) y edición con `juntas.editar`; M-04 ahora y el rediseño del Dashboard como paso siguiente

## 1. Hallazgo de QA
«Mostrar un enlace contextual a "Configuración de la junta" para administradores autorizados; considerar también una tarjeta de estado en el Dashboard. Valor: descubribilidad inmediata de las reglas operativas. Frontend: añadir el item en el menú lateral que apunte al editor de configuración con el juntaId de la sesión actual.»

## 2. Qué hay hoy (verificado en el código)
- **Configuración:** solo se llega desde «Mis juntas» (`/juntas`): menú ⋮ de la junta › «Configurar», que abre un drawer (`junta-drawer.tsx`, modos «datos» y «configuración»). No hay ninguna entrada dentro de la aplicación.
- **API (ya publicada):** `GET /juntas/:id` (`juntas.ver`), `PATCH /juntas/:id` (`juntas.editar`; nombre, dirección, personería, teléfono, correo, logo), `GET /juntas/:id/configuracion` (`juntas.ver`) y `PUT|PATCH /juntas/:id/configuracion` (`juntas.editar`). Reglas: `mesesSuspension` (≥ 1), `diaVencimientoMes` (1–28), `moneda` (HNL, solo lectura), `costoReconexion` y `costoPegue` (dinero con dos decimales).
- **Por qué importa:** esas reglas gobiernan la operación: el umbral de mora define quién «debe suspenderse» (Abonados, Suspensiones, Dashboard), el día de vencimiento fija los vencimientos de los cargos y los costos generan los cargos de pegue y de reconexión. Los datos generales salen impresos en los recibos.
- **Dashboard (`pages/dashboard.tsx`):** cuatro tarjetas de indicadores (`section-cards.tsx`), un gráfico de pagos por día dentro de una tarjeta (`chart-area-interactive.tsx`) y una tabla de los 10 morosos con más deuda dentro de otra tarjeta (`data-table.tsx`). Las cifras son reales (`GET …/dashboard`, `cobros.ver`). No tiene encabezado propio, no tiene selector de mes (el servidor acepta `?mes=AAAA-MM`; por defecto, el mes actual), no explica el umbral de «Deben suspenderse» ni enlaza a la configuración, y para una cuenta sin `cobros.ver` solo muestra un aviso de permisos.

## 3. Propuesta M-04
1. **Página «Configuración de la junta»** (`/configuracion`) con secciones separadas por divisores, sin tarjetas:
   - **Datos de la junta:** nombre, dirección, personería jurídica, teléfono y correo (se imprimen en los recibos).
   - **Cobros y mora:** meses de mora para suspender, día de vencimiento, moneda y costos de reconexión y de pegue, con una frase de efecto por regla («Las conexiones con N meses adeudados pasan a «A suspender»»).
   - **Distribución del agua:** enlace al ciclo de distribución en Calendario (es otra configuración, con su propio permiso `catalogos.editar`).
2. **Menú:** «Configuración de la junta» en Administración, **antes de Catálogos** (es lo primero que se define en una junta nueva: reglas y datos, luego sectores, tarifas y calendario). Siempre apunta a la junta de la sesión.
3. **Permisos:** la entrada y la página se muestran con `juntas.ver`; los campos son editables y aparece «Guardar» solo con `juntas.editar`; sin él, modo lectura con un aviso. Un tesorero puede consultar el vencimiento y el umbral de mora sin poder cambiarlos.
4. **Estado en el Dashboard, sin tarjeta:** en lugar de la «tarjeta de estado» sugerida por QA (la regla vigente es cero tarjetas) se agrega una **franja plana «Reglas de la junta»**: «Suspensión a los N meses · vence el día D · reconexión L X · pegue L Y» con el enlace «Configuración de la junta →». Si los costos están en L 0.00 se avisa que conviene revisarlos (puede ser legítimo: es un aviso, no un error).
5. El drawer de «Mis juntas» se conserva; la página y el drawer comparten las reglas de validación (mismos límites que el servidor).

## 4. Análisis del Dashboard que se va a presentar (paso siguiente)
| Hallazgo | Propuesta |
|---|---|
| Tres piezas en tarjetas | Pasar a la regla de cero tarjetas: indicadores en una fila plana, gráfico y tabla sin recuadro propio (la tabla conserva su estilo por defecto) |
| Sin encabezado ni contexto | Encabezado «Resumen de la junta» con el mes y la fecha |
| «Deben suspenderse» sin umbral | Mostrar «Suspensión a los N meses» junto a la cifra, con la franja de reglas |
| No enlaza a lo construido | Los indicadores enlazan a Abonados (filtros «En mora» y «A suspender»), Suspensiones y Reclamos |
| Falta lo que el tesorero hace cada día | **«Pendientes de hoy»:** pagos por verificar, mensualidades por emitir del mes, abonados a suspender y reclamos abiertos, cada uno con su enlace y solo si la cuenta tiene el permiso. Se arma con endpoints que ya existen (`/pagos/por-verificar`, `/mensualidades/previa`, `/morosos`, `/reclamos`), sin Backend nuevo |
| Sin selector de mes | Selector de mes para el gráfico (la API ya acepta `?mes=`; el servidor rechaza meses futuros) con la aclaración de que las tarjetas son «a hoy» (V61) |
| Depende de `cobros.ver` | Mostrar cada bloque según los permisos de la cuenta: un administrador sin `cobros.ver` ve al menos las reglas y los accesos |
| Cifras | Ya son reales (V29); se mantiene la regla de no mostrar métricas ficticias |

## 5. Criterios de aceptación propuestos para QA (M-04)
- Con `juntas.ver`, el menú de Administración muestra «Configuración de la junta», que abre `/configuracion` con los datos y las reglas de la **junta de la sesión**; al cambiar de junta se descarta lo mostrado (V14).
- Con `juntas.editar`, los campos son editables; se valida igual que el servidor (meses ≥ 1, día 1–28, importes con hasta dos decimales, nombre obligatorio); un error del servidor conserva lo escrito (V15); el guardado muestra aviso de éxito y la franja del Dashboard refleja los nuevos valores.
- Con solo `juntas.ver`: modo lectura, sin «Guardar». Sin `juntas.ver`: sin entrada de menú y la ruta muestra el aviso de permisos **sin hacer peticiones** (V4).
- La franja «Reglas de la junta» del Dashboard muestra umbral, vencimiento y costos reales y enlaza a la página; sin `juntas.ver` no se muestra ni se consulta.
- Móvil y escritorio, teclado y modos claro y oscuro; sin desbordes con textos largos.

## 6. Riesgos y mitigación
| Riesgo | Mitigación |
|---|---|
| Editar reglas operativas desde una pantalla visible puede producir cambios por error | Aviso del efecto de cada regla y confirmación visible del guardado; la edición exige `juntas.editar` |
| El Dashboard hará 4–5 consultas pequeñas en paralelo | Solo las permitidas; ninguna bloquea a las demás; errores recuperables por bloque |
| E2E del Dashboard y de «Mis juntas» | Ajustes coordinados con QA; el drawer actual de «Mis juntas» no cambia |
| Mezclar dos «configuraciones» (junta y distribución) | La página enlaza al ciclo de distribución en Calendario y lo nombra «Distribución del agua» |

## 7. Alcance y límites
Solo Frontend; sin dependencias nuevas. Backend y DBA no se tocan. El rediseño completo del Dashboard queda como paso siguiente, ya aprobado en orden.
