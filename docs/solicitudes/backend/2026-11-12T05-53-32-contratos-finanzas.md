# Contratos del módulo Finanzas: cuentas, movimientos, saldos de corte, categorías e informes
- Fecha y hora (ISO completo): 2026-11-12T05:53:32-06:00
- De (área / persona): Frontend
- Para (área): Backend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-16T08:24:44-06:00. API y pantallas de cuentas, categorías, movimientos, saldos/conciliación e informes integradas; esquemas Frontend validados desde HTTP, errores sin métricas inventadas y dinero exacto con BigInt. 41/41 E2E conjuntos Finanzas/Servicio/Cobros/Tarifa al cierre de limpieza. Implementado y verificado localmente; CI remoto, despliegue y aceptación QA pendientes.

> Borrador v1. Convenciones, tipos y permisos: `2026-11-12T05-53-30-convenciones-y-permisos-modulos-figma.md`. Rutas bajo `/juntas/:juntaId`.

## Qué se necesita

### Cuentas bancarias (`cuentas_bancarias`) — `finanzas.ver` / `finanzas.editar`
| Método y ruta | Descripción |
|---|---|
| `GET /cuentas-bancarias?estado` | Lista (arreglo plano) |
| `POST /cuentas-bancarias` | Crea |
| `PATCH /cuentas-bancarias/:cuentaId` | Edita |
| `PATCH /cuentas-bancarias/:cuentaId/estado` | Cuerpo `{ activa }`. Sin borrado físico (RULES §7.4) |

Cuenta: `{ cuentaId, banco|null, numeroCuenta|null, tipo: "ahorro"|"corriente"|"caja", alias|null, estado: "activo"|"inactivo", saldoInicial, saldoCalculado }`.
- `saldoCalculado` = `saldoInicial` + ingresos − egresos registrados (no es columna; lo calcula Backend).
- Regla: si `tipo` no es `caja`, `banco` y `numeroCuenta` son obligatorios (`cuentas_bancarias_check`). `saldoInicial` solo editable mientras no haya movimientos (propuesta; confirmar).

### Libro de movimientos (`movimientos`, `vw_movimientos_financieros`) — `finanzas.ver` / `finanzas.editar`
| Método y ruta | Descripción |
|---|---|
| `GET /movimientos?desde&hasta&categoriaId&cuentaId&tipo&estado&q&limit&offset` | Lista paginada |
| `GET /movimientos/:movimientoId` | Detalle |
| `POST /movimientos` | Registra un **gasto** manual |
| `POST /movimientos/:movimientoId/anulacion` | Cuerpo `{ motivo }` (1–200) |

- Respuesta de lista: `{ items, total, resumen: { ingresos, egresos, neto } }`.
- Movimiento: `{ movimientoId, fecha, pagoId|null, categoriaId, categoria, tipoMovimiento: "ingreso"|"egreso", cuentaId, cuentaAlias|null, banco|null, tipoCuenta, monto, descripcion, comprobanteRef|null, estado: "registrado"|"anulado", usuarioId, fechaRegistro, anulado: { por, en, motivo }|null }`.
- `POST` cuerpo: `{ categoriaId, cuentaId, fecha?, monto, descripcion, comprobanteRef? }`. Solo categorías de tipo `egreso` y cuentas activas de la junta. Los **ingresos nacen de los pagos** (`fn_registrar_pago`); no se crean manualmente.
- Un movimiento con `pagoId` no se anula directamente: se anula el pago (`sp_anular_pago`). Responder `409` con causa.

### Saldos de corte (`saldos_bancarios`) — `finanzas.ver` / `finanzas.editar`
| Método y ruta | Descripción |
|---|---|
| `GET /saldos-bancarios?cuentaId&desde&hasta` | Saldos registrados |
| `POST /saldos-bancarios` | `{ cuentaId, fechaCorte, saldo }`. Único por cuenta y fecha → `409` si existe |
| `GET /saldos-bancarios/conciliacion?fechaCorte` | Por cuenta: `{ cuentaId, alias, saldoRegistrado|null, saldoCalculado, diferencia|null }` |

- `saldo` puede ser negativo (`numeric(14,2)`).
- La conciliación a fecha arbitraria no existe como vista (solo trimestral). Ver solicitud al DBA, punto 7.

### Categorías y mapeo contable — lectura `finanzas.ver`; **escritura solo superadmin**
| Método y ruta | Descripción |
|---|---|
| `GET /categorias-financieras?tipo&estado` | Lista |
| `POST /categorias-financieras` | `{ nombre (≤80), tipo: "ingreso"|"egreso" }`. Único (nombre, tipo) |
| `PATCH /categorias-financieras/:categoriaId` | Edita nombre |
| `PATCH /categorias-financieras/:categoriaId/estado` | `{ activa }` |
| `GET /mapeo-cargo-categoria` | `[{ tipoCargo, categoriaId, categoria }]` (4 tipos de cargo) |
| `PUT /mapeo-cargo-categoria/:tipoCargo` | `{ categoriaId }`; la categoría debe ser de tipo `ingreso` |

- **Estas dos tablas no tienen `junta_id`**: son globales. Por eso la escritura se propone solo para superadmin (ver DBA, punto 3). La lectura es para cualquier rol con `finanzas.ver`.

### Informes (solo lectura) — `finanzas.ver`
| Método y ruta | Fuente |
|---|---|
| `GET /informes/resumen-mensual?desde&hasta` | `vw_resumen_financiero_mensual` → `[{ mes, ingresos, egresos, resultadoNeto }]` |
| `GET /informes/resumen-trimestral?anio` | `vw_resumen_trimestral` → `[{ anio, trimestre, inicio, fin, saldoInicial, ingresosMensualidades, otrosIngresos, gastos, saldoCalculado, saldoRegistrado, diferencia }]` |
| `GET /informes/gastos-por-categoria?desde&hasta` | `vw_gastos_por_mes_categoria` → `[{ mes, categoriaId, categoria, cantidadMovimientos, totalEgresos }]` |
| `GET /informes/recaudacion-por-concepto?desde&hasta` | `vw_recaudacion_por_concepto` → `[{ fechaPago, concepto, aplicaciones, montoRecaudado }]` |

## Para qué (qué desbloquea)
Las 5 pantallas de Finanzas del Figma.

## Impacto si se hace / riesgos
- Reglas contables sensibles: anulaciones con motivo, auditoría atómica, importes sin aritmética en `Number`.
- Tablas globales (`categorias_financieras`, `mapeo_cargo_categoria`): una edición afecta a todas las juntas. Requiere bitácora y confirmación del DBA.

## Impacto si no se hace
Finanzas permanece en demostración (solo desarrollo).

## Criterios de aceptación
- Ingresos manuales rechazados; gastos solo con categoría `egreso` y cuenta activa de la junta.
- Anular un gasto deja el movimiento `anulado` con usuario, fecha y motivo, y su auditoría en la misma transacción.
- `resumen-mensual` coincide con la suma del libro de movimientos registrados.
- Aislamiento entre juntas probado en cuentas, movimientos y saldos.

## Referencias
Diccionario: `cuentas_bancarias`, `movimientos`, `saldos_bancarios`, `categorias_financieras`, `mapeo_cargo_categoria`, `vw_*` de finanzas; SPEC V4, V5, V7, V26, V29; solicitud DBA 2026-11-12T05-53-35.

---

## Anexo v1.1 (2026-11-12, tras revisar las pantallas de Finanzas en el Figma)

Los esquemas Zod vigentes están en `Frontend/src/lib/modulos/contratos.ts`.

- **Cuentas.** `GET /cuentas-bancarias?estado` devuelve arreglo con `saldoCalculado` = `saldoInicial` + ingresos − egresos **registrados** (anulados no cuentan). `PATCH /cuentas-bancarias/:id` solo recibe `{ banco, numeroCuenta, alias }`: el **tipo** y el **saldo inicial** no se editan después de crear la cuenta. Si el alias o el banco cambian, el libro debe mostrar el valor nuevo (en la demostración se actualiza la copia que guarda cada movimiento).
- **Libro.** `GET /movimientos`: `q` busca en descripción, comprobante, categoría y alias de la cuenta; orden por fecha descendente y luego `movimientoId` descendente; `resumen` se calcula **sobre los movimientos registrados que cumplen los filtros, sin paginar**. Se agrega `GET /movimientos/:movimientoId` (detalle).
- **Conciliación.** `GET /saldos-bancarios/conciliacion?fechaCorte`: solo cuentas **activas**; si no se envía fecha, el último fin de mes cerrado. `diferencia` = registrado − calculado, o `null` si no hay saldo registrado.
- **Informes.** `resumen-mensual`, `gastos-por-categoria` y `recaudacion-por-concepto` aceptan `desde`/`hasta` (fechas civiles); `resumen-trimestral` acepta `anio`. En un trimestre aún abierto, `saldoRegistrado` y `diferencia` van en `null`.
- **Categorías y mapeo.** `PATCH /categorias-financieras/:id` recibe `{ nombre }` (el tipo no cambia). Se espera `409` al desactivar una categoría que figura en el mapeo, y `422/409` al mapear un cargo a una categoría que no sea de **ingreso** o esté inactiva. Nombre único por (nombre, tipo) sin distinguir mayúsculas.
- **Escrituras.** Alta de gasto: categoría de egreso y activa, cuenta activa, `monto > 0`, fecha no futura, descripción obligatoria (≤ 250). Saldo de corte: fecha no futura, único por cuenta y fecha (`409`), el saldo puede ser negativo.

### Elementos del Figma que no se construyen por no tener respaldo en el diccionario
Rendimientos y tasa de ahorro; historial de conciliaciones con responsable y comprobante adjunto; arqueo diario, custodio y turno de caja; «Rendir vales» y reembolsos de caja chica; descarga de póliza, estado en PDF y acta; presupuesto y margen operativo; código (`CAT-ING-01`), icono y descripción de cada categoría (la tabla solo tiene nombre, tipo y estado); «Restablecer catálogo estándar»; «destino contable central» de la junta; saldo de «Último movimiento» por tarjeta de cuenta. Si se desean, requieren tabla, columna o función nueva (solicitud al DBA).
