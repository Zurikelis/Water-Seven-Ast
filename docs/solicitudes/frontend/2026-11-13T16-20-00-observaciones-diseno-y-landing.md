# Observaciones de diseño, landing y limpieza pendientes de Frontend
- Fecha y hora (ISO completo): 2026-11-13T16:20:00-06:00
- De (área / persona): Backend / coordinación
- Para (área): Frontend
- Urgencia: baja
- Estado: pendiente

## Qué se necesita
Backend integró Cobros, Tarifa por conexión, Abonados y Conexiones con la API real y añadió la página «Acerca de» por excepción de carril (ver bitácora del 2026-11-13). Durante esa integración se detectaron los siguientes puntos de diseño y contenido, que **no se corrigieron** por quedar fuera del alcance autorizado y que corresponden a Frontend:

### Landing y «Acerca de»
1. **«Acerca de» (decisión del responsable):** presenta el sistema completo y su alcance definido como si ya estuviera entregado (no es un estado de avance). Excluye asambleas, asistencias y multas por inasistencia (el DBA retiró ese módulo). Backend la reescribe en la misma rama; Frontend debe mantenerla consistente a futuro.
2. **Hero, Módulos, Funciones y Cierre:** revisar que coincidan con el alcance presentado en «Acerca de» (en particular que **no** hablen de asambleas) y que no prometan costos ni altas públicas de cuentas, porque no existe registro público: las cuentas las crea un administrador (solo el registro de nuevas juntas, cuando se habilite, pasa por aprobación del superadmin).
3. **Canal de contacto:** «Acerca de» no tiene canal de contacto (hay un `TODO` en `Frontend/src/pages/acerca.tsx`). Definir uno con el responsable del proyecto.

### Maquetación
6. **Cobros → Caja:** el contenido alcanza 452 px a 375 px de ancho y 1148 px a 1024 px de ancho (desbordamiento horizontal del documento).
7. **Pestañas en móvil:** `TabsList` con `h-auto flex-wrap` se solapa al envolver varias líneas dentro del componente compartido de `ui/`. Existía antes de la integración.
8. **Tarjetas «No disponible»** (Talonarios, Asistencias, Reclamos, Historial): a 768 px el texto se parte en dos líneas en tarjetas pequeñas.
9. **`Frontend/index.html`:** declara `lang="en"` en una interfaz en español.

### Limpieza técnica
10. **Cliente API compartido:** no propaga `error.details` del servidor, por lo que los formularios solo muestran el mensaje general. Valorar propagar el detalle por campo.
11. **Pagos por verificar:** recorre todas las páginas del servidor para calcular filtros e indicadores locales; con volumen alto convendría filtrar y resumir en servidor (requiere pedirlo a Backend).
12. **Demostración desconectada:** quedaron sin consumidores en `lib/demo/operaciones.ts` (`anularCargo`, `generarMensualidades`, `generarAnticipados`, `registrarPago`, `anularPago`, `verificarPago`) y `cambiarExcepcionTarifa` en `operaciones-servicio.ts`. Retirarlas junto con la demostración de los módulos restantes.
13. **Drawers legados** de reclamos y talonarios: ya no están montados en ninguna pantalla pero siguen en el repositorio. Retirarlos o reubicarlos cuando el DBA decida su modelo de datos.
14. **Dashboard:** usa `app/dashboard/data.json` con datos estáticos, sin API. Migración independiente.
15. **Morosos y suspensiones:** `pages/cobros-morosos.tsx` conserva su respaldo de demostración porque `GET /morosos` y `GET /suspensiones` son del Sprint 3. Retirarlo cuando esas lecturas se publiquen.
16. **Optimización del fondo animado de la landing (WebGL):** las pruebas E2E de «Acerca de» llegaron a agotar su tiempo en el CI porque el fondo renderiza cuadros de forma continua y compite con la navegación y las capturas en equipos con poca CPU (propuesta de fila B34 en el reporte del 2026-11-13T17-05-16). Las pruebas se estabilizaron emulando movimiento reducido; queda pendiente optimizar el efecto (por ejemplo, pausar el render cuando la sección no está visible o la pestaña está en segundo plano, bajar la tasa de cuadros y liberar el contexto al desmontar).
17. **Defecto en `Frontend/src/components/landing/laser-flow.tsx`:** con `prefers-reduced-motion` activo, la expresión de `active` considera `!reduce`, pero el objetivo que usa `settling` sigue calculándose con la posición del puntero sin esa misma condición, por lo que el efecto sigue actualizándose. Alinear ambas condiciones.
18. **Rediseño de usuarios (2026-11-14):** el rediseño dejó sin salida el botón «Nuevo usuario» y la vista «Todas las cuentas» del superadmin (la ruta y el menú no existían). Backend las restauró con cambios mínimos en `usuarios.tsx`, `App.tsx` y `app-sidebar.tsx`; conviene confirmar que no se quitaron a propósito. Las «Invitaciones» solo existen en desarrollo y no reemplazan la creación directa.
19. **Pruebas E2E:** al cambiar menú, catálogos, calendario y avisos, el rediseño debió actualizar `Frontend/e2e` en el mismo PR (mismo problema que la fila B27 del SPEC). Backend las ajustó; a futuro, quien cambie navegación o textos de avisos debe actualizar las pruebas.

## Para qué (qué desbloquea)
Que la landing sea coherente con el alcance presentado en «Acerca de», que las pantallas de Cobros, Abonados y Conexiones no muestren datos ficticios, y que la aceptación visual de QA no se bloquee por estos puntos.

## Impacto si se hace / riesgos
Cambios de contenido y maquetación; sin cambios de API. Conviene hacerlos por pantalla para no mezclar con ramas de Frontend en curso. Tocan componentes compartidos de `ui/` (pestañas), que afectan a todas las pantallas.

## Impacto si no se hace
La landing podría contradecir la página «Acerca de» y prometer altas públicas inexistentes; Caja se verá desbordada en pantallas medianas y pequeñas; la accesibilidad de idioma quedará incorrecta.

## Criterios de aceptación
- La landing es coherente con «Acerca de», no habla de asambleas y no promete altas públicas ni costos.
- Caja y las pestañas no se desbordan ni se solapan a 375, 768, 1024 y 1440 px, en claro y oscuro.
- `lang="es"` en el documento.
- Los puntos 10 a 19 quedan decididos o programados.

## Referencias (archivos, V#, T#)
`Frontend/src/pages/{landing,acerca,cobros-caja,cobros-morosos}.tsx`, `Frontend/src/components/landing/*`, `Frontend/src/components/ui/tabs.tsx`, `Frontend/index.html`, `Frontend/src/lib/demo/*`; V14, V29, T32, T35; RULES §8; reportes de ejecución del 2026-11-13 (Cobros y Tarifa, Abonados y Conexiones, Acerca de).


## Actualización parcial — 2026-11-16
El punto 14 (Dashboard con API) y la retirada de datos ficticios de los módulos cubiertos quedaron implementados y verificados localmente en el plan de integración del 16 de noviembre. La solicitud permanece pendiente por los restantes puntos de diseño/landing, fuera de este encargo funcional. CI remoto y aceptación QA pendientes.
