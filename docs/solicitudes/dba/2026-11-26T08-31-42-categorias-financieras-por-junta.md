# Categorías financieras por junta (modelo mixto): mejora para la siguiente etapa
- Fecha y hora (ISO completo): 2026-11-26T08:31:42-06:00
- De (área / persona): Backend (por petición del responsable)
- Para (área): DBA
- Urgencia: baja
- Estado: pendiente
- Resolución: — (mejora para después; no bloquea la entrega actual)

## Qué se necesita
Estudiar y proponer el esquema para que **cada junta tenga sus propias categorías financieras**, sobre todo de egreso, conservando una base global.

Situación actual (verificada en el diccionario v8, §7.1 y §7.3, y en el código):
- `categorias_financieras` (categoria_id, nombre, tipo, estado) y `mapeo_cargo_categoria` (tipo_cargo → categoria_id) **no tienen `junta_id`**: son globales.
- Backend reserva crear, editar y desactivar categorías y cambiar el destino contable al superadmin (`rootOnly`), y Frontend las edita desde la administración general (`/admin/categorias-financieras`, desde el 26/11/2026).
- `fn_registrar_pago` usa el mapeo para generar el ingreso de cada pago.

Propuesta (modelo mixto):
1. **Base global** (`junta_id` nulo): las categorías de ingreso que usa el destino contable y algunos egresos comunes. Solo las edita el superadmin, para que los cobros nunca se rompan.
2. **Categorías propias de la junta** (`junta_id` = N): las crea y desactiva quien tenga permiso en esa junta; solo afectan a esa junta.
3. **Destino contable**: sigue global, apuntando a categorías de ingreso de la base, para no cambiar el comportamiento de `fn_registrar_pago`.

Puntos de diseño a decidir con el DBA:
- Columna `junta_id` nullable con FK; unicidad de nombre por (`junta_id`, nombre, tipo) y entre globales (índice parcial); qué pasa si el nombre propio choca con uno global.
- `movimientos.categoria_id`: que una junta solo use categorías globales o propias de esa misma junta (FK compuesta o trigger).
- Vistas y funciones que agrupan por categoría: `vw_movimientos_financieros`, `vw_gastos_por_mes_categoria`, `vw_resumen_financiero_mensual`, `vw_recaudacion_por_concepto`, `conciliaciones_detalle.categoria_id` y `fn_generar_conciliacion`.
- Migración: las categorías actuales pasan a globales, sin cambiar datos. Las conciliaciones generadas son inmutables y no deben alterarse.
- Permiso que las gobierna: `finanzas.editar` o uno nuevo (decisión del responsable; el catálogo de permisos solo cambia por migración del DBA).

## Para qué (qué desbloquea)
Que cada junta administre sus rubros de gasto sin depender del superadmin y sin que desactivar una categoría afecte a todas las demás.

## Impacto si se hace / riesgos
Cambio de esquema que toca vistas, funciones y conciliaciones; riesgo sobre los números ya registrados. Después requiere trabajo de Backend (rutas, permisos, pruebas y una regla V nueva) y de Frontend. No se hace sin aprobación del responsable.

## Impacto si no se hace
Todo sigue como hoy: solo el superadmin edita las categorías, la lista es compartida por todas las juntas y desactivar una categoría la quita del formulario de gastos de todas.

## Criterios de aceptación
- Propuesta de esquema y SQL preparados por el DBA, revisados por Backend antes de aplicar.
- Las categorías, el mapeo y los movimientos existentes quedan intactos; `fn_registrar_pago` no cambia su comportamiento.
- Referencia local regenerada y diccionario de datos actualizado.
- Pruebas negativas: una junta no ve ni usa las categorías propias de otra.

## Referencias (archivos, V#, T#)
SPEC I.finanzas, V59, V69–V73; `docs/BITACORA.md` (2026-11-26); `Frontend/src/pages/finanzas-categorias.tsx`; `Backend/src/modules/finanzas/finanzas.routes.ts` (`rootOnly`); `docs/base-de-datos/` (diccionario v8).
