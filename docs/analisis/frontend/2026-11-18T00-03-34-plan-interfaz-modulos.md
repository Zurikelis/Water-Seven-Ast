# Plan para hacer más intuitiva la interfaz de los módulos

- Fecha y hora (ISO completo): 2026-11-18T00:03:34-06:00
- Área: Frontend (solo lectura; nada de esto está implementado)
- Pedido por: el responsable
- Usuario principal acordado: **tesorero / cobrador**
- Estado: propuesta pendiente de visto bueno (RULES §3.2)

## 1. Problema
La interfaz de los módulos muestra demasiada información a la vez y es fácil perderse: el usuario no sabe por dónde empezar, qué paso sigue ni qué es importante.

## 2. Diagnóstico (medido en el código, 2026-11-18)

### 2.1 Carga por pantalla
| Pantalla | Indicadores | Pestañas | Columnas de tabla | Selectores de filtro | Drawers |
|---|---|---|---|---|---|
| Abonados | 0 | 2 | 15 (2 tablas) | 3 | 4 |
| Ficha de conexión | 9 tarjetas | 5 | 19 (3 tablas) | 0 | 3 |
| Tarifa por conexión | 4 | 0 | 9 | 4 | 2 |
| Cobros › Cargos | 4 | 0 | 10 | 3 | 2 |
| Cobros › Emisión masiva | 4 | 0 | 7 | 2 | 3 |
| Cobros › Caja | 0 (3 tarjetas) | 2 | 14 (2 tablas) | 2 | 2 |
| Cobros › Pagos por verificar | 3 | 3 | 9 | 0 | 2 |
| Cobros › Morosos | 4 | 2 | 18 (2 tablas) | 2 | 3 |
| Finanzas › Cuentas | 4 | 0 | tarjetas | 0 | 2 |
| Finanzas › Libro de movimientos | 4 | 0 | 9 | 4 | 4 |
| Finanzas › Saldos de corte | 4 | 0 | 7 | 1 | 2 |
| Finanzas › Categorías y mapeo | 3 | 3 | 5 | 1 | 2 |
| Finanzas › Informes | 4 | 4 | 23 (4 tablas) | 1 | 0 |

(Servicio y talonarios ya se retiraron; la tabla refleja lo que queda. Los totales de «Indicadores» cuentan componentes `<Indicador>`.)

### 2.2 Hallazgos
1. **Patrón repetido de 3–4 tarjetas de indicadores** antes de la tabla en 10 de 11 pantallas (~38 en total): empujan el contenido útil bajo el pliegue y todas pesan lo mismo, así que ninguna destaca.
2. **Tablas anchas** (hasta 9–10 columnas por tabla) y **bandas de filtros con hasta 7 controles** (Movimientos: búsqueda, tipo, cuenta, categoría, estado, desde, hasta, limpiar).
3. **Navegación por tipo de dato, no por tarea.** Los nombres se parecen entre sí («Cargos», «Caja», «Emisión masiva», «Pagos por verificar») y no indican el orden de uso. «Tarifa por conexión» está separada de Catálogos › Tarifas.
4. **Ficha de conexión** concentra cinco pestañas, nueve tarjetas y tres tablas en una sola pantalla.
5. **Títulos largos y duplicados** (barra superior «Cobros · Emisión masiva de mensualidades» más el `h1` de la página).
6. **Poca guía de siguiente paso:** el estado vacío no siempre propone una acción y no hay un hilo entre emitir → cobrar → verificar → mora.

## 3. Principios
- Una pantalla, una tarea principal, un botón principal.
- Lo frecuente a la vista; lo ocasional a un clic (drawer, «Más filtros», selector de columnas).
- El orden del menú sigue el orden de trabajo del tesorero.
- Mismo patrón en todas las pantallas (consistencia reduce el esfuerzo de aprender).
- No ocultar datos que alguien necesita: se mueven, no se borran, y se valida con el responsable.

## 4. Plan por fases (solo Frontend)

### Fase 0 — Acordar el criterio (sin código)
- Tareas diarias del tesorero (hipótesis a validar): registrar abonado/conexión, cobrar en caja, emitir la mensualidad del mes, verificar pagos por transferencia, revisar morosos y suspender.
- Para cada pantalla: ¿qué mira primero?, ¿qué casi nunca usa? Salida: tabla «imprescindible / secundario / sobra».
- Fijar la lista de **etiquetas protegidas** por módulo (las que usan los E2E) para no romper QA.

### Fase 1 — Navegación por tarea
- Renombrar grupos y entradas con lenguaje del tesorero y en orden de flujo (propuesta a validar): «Cobro mensual»: Emitir mensualidades → Cobrar en caja → Verificar pagos → Morosos; «Cargos» pasa a «Historial de cargos» (consulta).
- Acercar «Tarifa por conexión» a Catálogos o a la ficha de conexión (decisión con el responsable).
- Título de página corto, una línea de descripción bajo el `h1`, y migas de pan solo donde haya más de un nivel.
- Menú por rol: el tesorero ve primero Abonados y Cobros; lo administrativo queda colapsado.

### Fase 2 — Patrón único de pantalla de lista
- **Encabezado:** `h1` + descripción de una línea + un botón principal a la derecha.
- **Resumen:** máximo 2 indicadores accionables (por ejemplo «Pendiente de cobro» y «Por verificar») o una franja de texto; el resto, en un panel plegable «Ver resumen».
- **Filtros:** búsqueda + 1 o 2 filtros clave siempre visibles; el resto en «Más filtros»; «Limpiar» solo cuando hay filtros activos.
- **Tabla:** 5–6 columnas por defecto; lo demás, en el drawer de detalle o con selector de columnas; acción principal por fila visible, el resto en el menú «⋯».
- **Estados vacíos** con la acción siguiente («Aún no hay cargos: emití la mensualidad»).

### Fase 3 — Ficha de conexión y Caja (las más densas)
- Ficha: cabecera fija con estado, saldo y acciones; pestañas reducidas a 3 («Resumen», «Movimientos», «Historial»); tarjetas de 9 a 3.
- Caja: dividir en un flujo lineal «1 Buscar conexión → 2 Ver lo que debe → 3 Cobrar → 4 Recibo», con «Recibos emitidos» como vista secundaria.

### Fase 4 — Guía de siguiente paso
- Reutilizar `components/reui/stepper` (ya está en el repo, sin dependencias nuevas) para el cobro mensual.
- Aviso breve tras cada operación: «Mensualidades emitidas. Siguiente: cobrar en caja».
- Contadores en el menú solo donde haya trabajo pendiente (pagos por verificar, morosos por suspender), no en todos.

### Fase 5 — Consistencia y lenguaje
- Glosario único (cargo, mensualidad, conexión, abonado, suspender/reconectar).
- Máximo 4 estados con color (activo, pendiente, alerta, inactivo).
- Formato de lempiras y fechas igual en todas las pantallas.

## 5. Orden de aplicación recomendado
1. Cobros (el más usado por el tesorero y el más cargado): Emisión → Caja → Verificar → Morosos → Cargos.
2. Abonados y ficha de conexión.
3. Finanzas (Cuentas → Movimientos → Saldos → Categorías → Informes).
4. Tarifa por conexión.

Cada módulo se entrega y se revisa por separado (cambios pequeños, fáciles de revertir).

## 6. Verificación y criterios de éxito
- Prueba de 5 segundos por pantalla: «¿qué se puede hacer aquí y qué sigue?».
- Prueba de tareas con 2–3 tesoreros reales antes y después: cobrar un recibo, emitir el mes, encontrar un moroso. Medir tiempo y errores.
- Objetivo propuesto: ≤ 2 indicadores o franja de resumen por pantalla, ≤ 6 columnas por defecto, ≤ 4 filtros visibles, 1 botón principal.
- `tsc`, `oxlint` y E2E del módulo en verde; revisión móvil, escritorio y teclado (RULES §9.5).

## 7. Riesgos
| Riesgo | Mitigación |
|---|---|
| Romper E2E que buscan etiquetas y botones por nombre | Lista de etiquetas protegidas por módulo (Fase 0); ajustes de E2E coordinados con QA |
| Ocultar un dato que alguien usa | Se mueve, no se borra; se valida con el responsable y el tesorero |
| Inconsistencia entre módulos a mitad del trabajo | Patrón común primero (Fase 2) y módulo por módulo |
| Nuevas dependencias | Ninguna: solo componentes shadcn ya instalados (`Frontend/CLAUDE.md`, RULES §8.5) |
| Cambio de menú vs. B27 (enlaces que usan los E2E) | No renombrar enlaces usados por E2E sin ajustar la prueba con QA |

## 8. Fuera de alcance
Backend, contratos de API, base de datos, dependencias, despliegue y cualquier módulo nuevo. Si una mejora exige API nueva, se pide por solicitud al carril Backend (RULES §5).

## 9. Decisiones pendientes del responsable
1. ¿Se aprueba la Fase 0 (inventario «imprescindible / secundario / sobra» por pantalla)?
2. ¿Dónde vive «Tarifa por conexión» (menú de Catálogos, ficha de conexión o se queda en Módulos)?
3. ¿Contadores en el menú: sí o no?
4. ¿Se acepta renombrar entradas del menú (Fase 1) aunque obligue a ajustar E2E con QA?
