<!-- Actualización 2026-11-16: integración API. Códigos/importes de ejemplos requieren preparación local; no existe demostración en memoria ni reinicio por F5. -->
# Cobertura del diccionario de datos

Mapa del **Diccionario de datos del 6-nov-2026** (31 tablas, 14 vistas, 12 funciones, 15 procedimientos, 13 triggers). Sus conteos y tablas resumen se conservan como antecedente de esa edición; no son el inventario DBA vigente. La referencia local del 16 de noviembre contiene 37 tablas, 15 vistas, 50 rutinas y 23 triggers; las pruebas Backend contrastan nombres y conteos directamente con los archivos regenerados.

Estado actual: Abonados, Conexiones, Cobros, Finanzas, Tarifas, Servicio, Dashboard, Reclamos, Invitaciones y foto de perfil consumen API real; no hay respaldo simulado en el navegador. Talonario virtual incluye impresión; no se implementan entrega física, asistencias, asambleas ni portal del abonado. QA debe preparar sus escenarios por API/PGlite: los importes de los ejemplos históricos no son una semilla automática de la pantalla.

**Leyenda:** ✅ pantalla propia · ⚙️ interna (no necesita pantalla) · ⚠️ pantalla que existe pero **no coincide** con el diccionario · ❌ sin pantalla.

## Resumen histórico del diccionario del 6 de noviembre

| Elemento | Total | ✅ Con pantalla | ⚙️ Internos | ⚠️ No alineados | ❌ Sin pantalla |
|---|---|---|---|---|---|
| Tablas | 31 | 21 | 4 | 2 | 4 |
| Vistas | 14 | 10 | — | 2 *(reemplazadas por otra vista)* | 2 |
| Procedimientos | 15 | 8 | — | — | 7 |
| Funciones | 12 | 12 *(las usa alguna pantalla o la base)* | — | — | — |
| Triggers | 13 | se ejercitan a través de las pantallas | — | — | — |

> La tabla siguiente mapea las entidades de aquella edición. Abonados y Conexiones ya tienen alta/edición y persistencia API; Reclamos se integra en la conexión. Las funcionalidades fuera del alcance vigente siguen sin pantalla.

## Tablas (31)

| Módulo | Tabla | Estado | Dónde |
|---|---|---|---|
| Núcleo | `juntas` | ✅ | Mis juntas (configuración) — existente, conectado a la API |
| Núcleo | `sectores` | ✅ | Catálogos — existente |
| Núcleo | `calles` | ✅ | Catálogos — existente |
| Núcleo | `abonados` | ✅ | Abonados — alta/edición API, nombres separados, DNI y tarifa del contrato |
| Núcleo | `conexiones` | ✅ | Conexión — alta/edición, estados, cargos/pagos, reclamos y talonario virtual por API |
| Tarifas | `tipos_tarifa` | ✅ | Catálogos — existente |
| Tarifas | `tarifas` | ✅ | Catálogos — existente |
| Cobros | `cargos` | ✅ | Cobros → Cargos |
| Cobros | `pagos` | ✅ | Cobros → Caja (cobrar y recibos) |
| Cobros | `pago_detalle` | ✅ | Recibo (rubros cubiertos) |
| Cobros | `contadores_recibo` | ⚙️ | Numeración del recibo (`SIS-000051`) |
| Finanzas | `cuentas_bancarias` | ✅ | Finanzas → Cuentas |
| Finanzas | `movimientos` | ✅ | Finanzas → Libro |
| Finanzas | `saldos_bancarios` | ✅ | Finanzas → Saldos de corte |
| Finanzas | `categorias_financieras` | ✅ | Finanzas → Categorías y mapeo |
| Finanzas | `mapeo_cargo_categoria` | ✅ | Finanzas → Categorías y mapeo |
| Servicio | `distribucion_programada` | ✅ *(parcial)* | Calendario — existente; **sin** marcar inicio/fin reales |
| Servicio | `interrupciones` | ✅ | Servicio → Interrupciones |
| Servicio | `mantenimientos` | ✅ | Servicio → Mantenimientos y foto autenticada |
| Servicio | `suspensiones` | ✅ | Cobros → Morosos (suspender, reconectar, historial) |
| Multas | `infracciones` | ❌ | No está en el Figma |
| Multas | `tipos_infraccion` | ❌ | No está en el Figma |
| Atención | `reclamos` | ✅ | Conexión → Reclamos; categoría/tipo, respuestas, cuatro estados y una foto |
| Importación | `importacion_abonados` | ❌ | No está en el Figma |
| Seguridad | `usuarios` | ✅ | Usuarios — existente |
| Seguridad | `roles` | ✅ | Roles y permisos — existente |
| Seguridad | `usuarios_roles` | ✅ | Usuarios / Roles — existente |
| Seguridad | `bitacora` | ✅ | Bitácora — existente |
| Seguridad | `auth_sesiones` | ⚙️ | Inicio y cierre de sesión |
| Seguridad | `auth_refresh_tokens` | ⚙️ | Renovación de la sesión |
| Seguridad | `auth_recuperaciones` | ⚙️ | Recuperar contraseña (flujo existente) |

## Vistas (14)

| Vista | Estado | Dónde |
|---|---|---|
| `vw_reporte_morosos` | ✅ | Cobros → Morosos |
| `vw_candidatas_suspension_por_meses` | ✅ | Morosos (indicador y filtro «candidatas»; sale de `vw_reporte_morosos`) |
| `vw_pagos_sin_verificar` | ✅ | Cobros → Pagos por verificar |
| `vw_conexiones_tarifa` | ✅ | Tarifas → Tarifa por conexión |
| `vw_movimientos_financieros` | ✅ | Finanzas → Libro |
| `vw_resumen_financiero_mensual` | ✅ | Finanzas → Informes (mensual) |
| `vw_resumen_trimestral` | ✅ | Finanzas → Informes (trimestral) |
| `vw_gastos_por_mes_categoria` | ✅ | Finanzas → Informes (gastos por categoría) |
| `vw_recaudacion_por_concepto` | ✅ | Finanzas → Informes (recaudación) |
| `vw_usuarios_roles` | ✅ | Usuarios — pantalla existente *(no se verificó que la API consuma esta vista y no las tablas directamente)* |
| `vw_abonados_morosos` | ⚠️ | La reemplaza `vw_reporte_morosos` (más completa) |
| `vw_conexiones_candidatas_suspension` | ⚠️ | «Versión anterior» según el propio diccionario; no se usa |
| `vw_abonados_tercera_edad_sin_fecha` | ❌ | **Pendiente:** lista de control para Núcleo (abonados con tarifa de tercera edad sin fecha de nacimiento) |
| `vw_importacion_rechazos` | ❌ | Pertenece a Importación |

## Procedimientos (15)

| Procedimiento | Estado | Dónde |
|---|---|---|
| `sp_generar_mensualidades` | ✅ | Emisión masiva |
| `sp_generar_cargos_anticipados` | ✅ | Emisión masiva → Cargos anticipados |
| `sp_anular_pago` | ✅ | Caja → Recibos → Anular |
| `sp_pago_verificar` | ✅ | Pagos por verificar |
| `sp_suspender_conexion` | ✅ | Morosos → Suspender |
| `sp_reconectar_conexion` | ✅ | Morosos → Reconectar |
| `sp_distribucion_generar` | ✅ | Calendario — existente |
| `sp_usuario_cambiar_password` | ✅ | Cambiar contraseña — flujo existente *(no se verificó que la API use este procedimiento y no una consulta equivalente)* |
| `sp_actualizar_tercera_edad` | ❌ | Se ejecuta dentro de la emisión, pero **no hay acción manual** (por ejemplo, tras corregir una fecha de nacimiento) |
| `sp_admin_restaurar_password` | ❌ | No se localizó una acción para restablecer la contraseña de **otra** persona |
| `sp_distribucion_iniciar` | ❌ | Marcar el inicio real de un turno de agua |
| `sp_distribucion_finalizar` | ❌ | Marcar el fin real de un turno de agua |
| `sp_infraccion_registrar` | ❌ | Multas (no está en el Figma) |
| `sp_importacion_validar` | ❌ | Importación (no está en el Figma) |
| `sp_importacion_aplicar` | ❌ | Importación (no está en el Figma) |

## Funciones y triggers

Las **12 funciones** las usa alguna pantalla a través de su procedimiento o la propia base (`fn_registrar_pago` en Caja; `fn_tarifa_conexion` en Tarifa por conexión; `fn_siguiente_recibo` en el número del recibo; `fn_crear_mensualidad` y `fn_meses_adeudados` en Emisión y Morosos; `fn_cargo_recalcular_estado` en el estado de cada cargo; `fn_bitacora` en la Bitácora; el resto son auxiliares de fecha y tarifa).

Los **13 triggers** no tienen pantalla, pero **cada uno puede devolver un error** a una pantalla (por ejemplo, `trg_conexion_valida_tarifa` al fijar una excepción sin tarifa vigente; `trg_pagos_valida` al anular dos veces). **QA debe verificar que esos errores se muestren de forma legible** y que el formulario conserve lo escrito.

## Brechas, por impacto

| # | Brecha | Impacto | Estado |
|---|---|---|---|
| 1 | **Alta y edición de abonados y conexiones** | Alto | Integradas y verificadas localmente; aceptación QA pendiente |
| 2 | Marcar **inicio y fin reales** de un turno (`sp_distribucion_iniciar` / `_finalizar`) | Medio: el Calendario programa pero no registra la ejecución | Fuera del bloque actual (SPEC V16) |
| 3 | **Restablecer la contraseña de otra persona** (`sp_admin_restaurar_password`) | Medio: operación de soporte frecuente | No localizada; confirmar con Seguridad |
| 4 | **Cómo se crea el cargo de pegue** y la **multa**: no hay función en el diccionario que los cree (la multa nace de `sp_infraccion_registrar`) | Medio: preparar ejemplos por API; no hay respaldo simulado | Pregunta abierta al DBA |
| 5 | **Foto** de mantenimientos y reclamos (`bytea`) | Bajo | Integradas: JPEG/PNG/WebP hasta 2 MiB, bytes autenticados; perfil usa almacenamiento privado distinto |
| 6 | **Cuenta de destino** del pago en Caja (hoy la asigna el servidor) | Bajo | Posible cuando exista el contrato |
| 7 | Multas e Importación | — | Fuera del bloque actual; multas por asamblea descartadas |
| 8 | **Dashboard** | Medio | API real, sin permiso no consulta; cifras, contexto y errores comprobados localmente |
