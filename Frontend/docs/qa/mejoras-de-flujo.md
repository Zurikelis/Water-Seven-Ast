# Mejoras de flujo

Propuestas para que la experiencia sea **más simple y se entienda sin explicación**. Son **propuestas, no cambios hechos**: están abiertas a la opinión de QA y de las personas que usarán el sistema. Cada una se aprueba antes de construirse.

> **Principio:** una persona que cobra, tesorea o administra una junta de agua no piensa en «tablas» ni «módulos»: piensa en **tareas** («cobrarle a don Carlos», «¿cuánto hay en la caja?», «¿quién debe?»). Lo ideal es llegar a cada tarea en **pocos clics**, con **palabras de todos los días** y sin tener que recordar números de una pantalla a otra.

## Cómo está organizado hoy

| Grupo del menú | Pantallas |
|---|---|
| Administración | Mis juntas · Mi perfil · Usuarios · Roles y permisos · Catálogos · **Calendario** · Bitácora |
| Módulos | Tarifa por conexión |
| Cobros *(lista desplegable)* | Cargos · Emisión masiva · Caja · Pagos por verificar · Morosos |
| Finanzas *(lista desplegable)* | Cuentas · Libro de movimientos · Saldos de corte · Categorías y mapeo · Informes |
| Servicio *(lista desplegable)* | Interrupciones · Mantenimientos |

**Por qué está así (justificación):** respeta los **módulos del diseño (Figma) y del diccionario de datos**, lo que facilita rastrear cada pantalla a su tabla, probarla y repartir permisos por módulo. Es una base sólida y **trazable**. Su límite: agrupa por **datos**, no por **tarea**, y las pantallas que la misma persona usa en un mismo momento (por ejemplo, cobrar y verificar) quedan a la misma distancia que las que casi no se usan (categorías y mapeo).

## Propuestas

Prioridad: **Alta** = mejora clara con poco esfuerzo o que evita errores · **Media** · **Baja**.

| ID | Prioridad | Propuesta | Problema que resuelve | Dónde |
|---|---|---|---|---|
| M-01 | **Alta** | **Ordenar cada módulo por frecuencia de uso**: en Cobros, Caja y Pagos por verificar primero; Cargos y Emisión al final | Lo que más se usa hoy es lo último o lo del medio | Menú |
| M-02 | **Alta** | **Nombres en lenguaje cotidiano:** «Emisión masiva» → «Generar mensualidades»; «Saldos de corte» → «Cierre de cuentas»; «Mapeo» → «Destino contable»; «Cargos» → «Cuentas por cobrar» *(a validar)* | Jerga contable que no todo el mundo entiende | Menú, títulos, glosario |
| M-03 | **Alta** | **Acciones encadenadas** entre pantallas: en Morosos, **«Cobrar»** abre Caja con esa conexión ya elegida; en un cargo, «Cobrar»; en Emisión, «Ver cargos del período»; tras cobrar, «Siguiente cobro» | Hoy hay que volver a buscar la conexión en otra pantalla | Morosos, Cargos, Emisión, Caja |
| M-04 | **Alta** | **Ficha de la conexión** como centro: estado de cuenta, pagos, tarifa, suspensión e interrupciones del sector en **un solo lugar** | Para saber «qué pasa con esta conexión» hay que recorrer 4 pantallas de 3 módulos | Núcleo (depende de adaptar Abonados/Conexiones) |
| M-05 | **Alta** | **Inicio orientado a la acción:** el Dashboard muestra **pendientes reales** (pagos por verificar, candidatas a suspensión, interrupciones en curso, cuentas sin cierre) y atajos | Hoy el Dashboard trae cifras de ejemplo fijas que no salen de los módulos | Dashboard |
| M-06 | Media | **Contadores en el menú**, p. ej. «Pagos por verificar **2**» y «Morosos **4**» | Hay que entrar para saber si hay algo pendiente | Menú |
| M-07 | Media | **Búsqueda global** (⌘K / Ctrl+K, ya dibujada en el Figma): por conexión, abonado o recibo | Hoy cada pantalla tiene su buscador | Encabezado |
| M-08 | Media | **Filtros en la dirección (URL):** volver atrás y compartir un enlace conserva la vista filtrada | Al volver de un detalle se pierden filtros y página | Todas las listas |
| M-09 | Media | **Explicar por qué algo está deshabilitado** (p. ej. «Generar mensualidades (0)») con una frase junto al botón | La persona no sabe si es un error o es normal | Emisión, drawers |
| M-10 | Media | **Confirmaciones proporcionales:** acciones sin vuelta atrás (emitir, suspender, anular) con resumen; las reversibles (aprobar) sin pasos extra | Hoy son parecidas | Cobros |
| M-11 | Baja | **Recibo imprimible** y **exportar listas a CSV** | El Figma las dibuja; hoy no existen | Caja, listas |
| M-12 | **Alta** *(regla de negocio a confirmar)* | Al **rechazar** un pago, ofrecer **«Rechazar y anular el pago»** en un solo paso | Hoy un pago rechazado **sigue contando como cobrado** hasta que se anula aparte (ver F2) | Pagos por verificar |
| M-13 | Media | En **Caja**, permitir elegir la **cuenta de destino** y mostrar el último recibo del abonado | Hoy la asigna el sistema; el diseño muestra el último pago | Caja |
| M-14 | Baja | **Mantenimiento resuelto → «Registrar el gasto»** con un clic (precargando monto y sector) | El costo se registra dos veces a mano | Mantenimientos → Finanzas |

## Estructura de menú propuesta (para opinar)

Misma información, agrupada por **tarea** y con orden por **frecuencia**:

| Grupo | Pantallas |
|---|---|
| **Cobrar** | Caja · Pagos por verificar · Morosos · Cargos · Generar mensualidades · Tarifa por conexión |
| **Dinero** | Cuentas · Libro de movimientos · Cierre de cuentas · Informes · Destino contable |
| **Servicio de agua** | Interrupciones · Mantenimientos · Calendario de turnos |
| **Administración** | Catálogos · Usuarios · Roles y permisos · Bitácora · Mis juntas · Mi perfil |

**A favor:** cada grupo responde a «¿qué voy a hacer?»; lo más usado queda arriba; Tarifa por conexión (que define lo que se cobra) deja de estar suelta. **En contra:** se aleja de los nombres del Figma y del diccionario (se mitiga con la tabla de [cobertura](cobertura-diccionario.md)); el menú agrupa funciones de módulos distintos, por lo que los **permisos** siguen siendo por módulo.

## Dependencias a tener en cuenta antes de cambiar el menú

Las pruebas **E2E** (Playwright, carril de QA) buscan algunos enlaces del menú por su **nombre exacto** y esperan que estén **visibles sin abrir ningún submenú**: hoy «Calendario», «Usuarios» y «Roles y permisos». Mover o renombrar uno de ellos (por ejemplo, en M-01 o M-02, o llevar el Calendario a «Servicio») **rompe el CI** hasta que QA actualice esas pruebas. Cada cambio de menú debe ir acompañado de su ajuste de E2E, acordado con QA. Ya ocurrió una vez (ver SPEC §B27).

## Qué le pedimos a QA

Mientras probás, anotá:

1. **¿Cuántos clics** te costó cada flujo de [flujos entre módulos](flujos-entre-modulos.md)? ¿Cuáles te parecieron largos?
2. **¿Qué palabra** no entendiste o te hizo dudar?
3. **¿Dónde tuviste que volver a buscar** algo que ya habías elegido?
4. **¿Qué error** te hubiera gustado que la pantalla evitara en lugar de avisar después?
5. Si fueras la persona de caja, **¿qué haría tu día más rápido?**

## Plantilla para proponer una mejora

```
ID: M-__   Prioridad: Alta | Media | Baja
Quién la propone / fecha:
Pantalla o flujo:
Qué pasa hoy (con pasos):
Qué propongo:
Qué se gana (menos clics, menos errores, más claridad):
Riesgos o a qué otra pantalla afecta:
```

## Registro de decisiones

| ID | Decisión | Fecha | Quién |
|---|---|---|---|
| — | *Todas las propuestas están pendientes de revisión* | — | — |
