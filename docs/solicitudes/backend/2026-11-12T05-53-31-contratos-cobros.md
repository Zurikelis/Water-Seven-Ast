# Contratos del módulo Cobros: cargos, emisión masiva, caja, pagos por verificar y morosos
- Fecha y hora (ISO completo): 2026-11-12T05:53:31-06:00
- De (área / persona): Frontend
- Para (área): Backend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-16T08:24:44-06:00. Cobros completo integrado, incluidos morosos y suspensiones antes diferidos. Filtros/paginación/resumen API, mutaciones y UUID idempotente verificados; filtro visual de meses deshabilitado porque no existe en contrato. Implementado y verificado localmente; CI remoto, despliegue y aceptación QA pendientes.

> Borrador v1. Convenciones, tipos y permisos: `2026-11-12T05-53-30-convenciones-y-permisos-modulos-figma.md`. Todas las rutas cuelgan de `/juntas/:juntaId`.

## Qué se necesita

### Cargos (`cargos`)
| Método y ruta | Permiso | Descripción |
|---|---|---|
| `GET /cargos?conexionId&tipo&estado&periodo&desde&hasta&q&limit&offset` | `cobros.ver` | Lista paginada |
| `GET /cargos/:cargoId` | `cobros.ver` | Detalle con aplicaciones de pago |
| `POST /cargos/:cargoId/anulacion` | `cobros.anular` | Anula un cargo. Cuerpo `{ motivo }` (1–200) |

**Cargo (respuesta):**
`{ cargoId, conexionId, conexionCodigo, abonadoNombre, tipo: "mensualidad"|"reconexion"|"pegue"|"multa", periodo: "AAAA-MM-01"|null, descripcion|null, monto, saldo, estado: "pendiente"|"parcial"|"pagado"|"anulado", fechaEmision, fechaVencimiento, tarifaId|null, anulado: { por, en, motivo }|null }`
- `saldo` **no es columna**: es `monto` menos lo aplicado por pagos registrados. `estado` lo calcula la base (`fn_cargo_recalcular_estado`); Backend no lo escribe.
- `GET /cargos/:cargoId` agrega `aplicaciones: [{ pagoId, numeroRecibo, fechaPago, montoAplicado }]`.

### Emisión masiva de mensualidades (`sp_generar_mensualidades`, `sp_generar_cargos_anticipados`)
| Método y ruta | Permiso | Descripción |
|---|---|---|
| `GET /mensualidades/previa?periodo=AAAA-MM-01` | `cobros.ver` | Vista previa para el modal de confirmación (solo lectura) |
| `POST /mensualidades/generar` | `cobros.editar` | Cuerpo `{ periodo }` → `{ creadas }`. Auditoría `GENERAR_MENSUALIDADES` |
| `POST /conexiones/:conexionId/cargos-anticipados` | `cobros.editar` | Cuerpo `{ meses }` (1–24) → `{ creados }` |

- `previa` responde `{ periodo, conexionesActivas, porCrear, yaExistentes, sinTarifa, montoEstimado }`. No hay función SQL para esto: Backend la calcula con consultas de solo lectura (ver solicitud al DBA, punto 5).
- La generación es **idempotente** (`fn_crear_mensualidad` omite meses ya emitidos). Repetirla devuelve `creadas: 0` sin error.
- `periodo` se normaliza al primer día del mes.

### Pagos en caja (`fn_registrar_pago`, `sp_anular_pago`)
| Método y ruta | Permiso | Descripción |
|---|---|---|
| `GET /pagos?conexionId&metodo&estado&estadoVerificacion&desde&hasta&q&limit&offset` | `cobros.ver` | Lista paginada |
| `GET /pagos/:pagoId` | `cobros.ver` | Detalle con `detalle` |
| `POST /pagos` | `cobros.editar` | Registra un pago completo (una sola transacción) |
| `POST /pagos/:pagoId/anulacion` | `cobros.anular` | Cuerpo `{ motivo }` (1–200). Auditoría `PAGO_ANULADO` |

**Pago (respuesta):**
`{ pagoId, conexionId, conexionCodigo, abonadoNombre, numeroRecibo, serie, fechaPago, total, metodo: "efectivo"|"transferencia"|"deposito"|"cheque", referenciaComprobante|null, estado: "registrado"|"anulado", estadoVerificacion: "no_requerida"|"pendiente"|"verificado"|"rechazado", cuentaId|null, descripcion|null, usuarioId, fechaRegistro, verificadoPor|null, verificadoEn|null, anulado: { por, en, motivo }|null }`
y en el detalle `detalle: [{ cargoId, descripcion, tipo, periodo|null, montoAplicado }]`.

**Cuerpo de `POST /pagos`:** `{ conexionId, monto, metodo, referenciaComprobante?, fecha?, cuentaId?, anticipar?, serie?, numeroRecibo?, descripcion? }` → `201` con el pago y su detalle.
- Reglas de la función a reflejar como errores legibles: monto > 0; método distinto de efectivo exige referencia; conexión cancelada solo recibe pagos si tiene deuda y nunca anticipados; sin `anticipar` un monto sobrante es error (`409`/`422` con causa); con `anticipar` crea hasta 24 mensualidades futuras a la tarifa vigente de hoy; un pago a la vez por conexión (bloqueo).
- Doble envío: se pide soporte de cabecera `Idempotency-Key` o equivalente (Frontend la envía y bloquea el botón). Si Backend prefiere otro mecanismo, indicarlo.

### Pagos por verificar (`vw_pagos_sin_verificar`, `sp_pago_verificar`)
| Método y ruta | Permiso | Descripción |
|---|---|---|
| `GET /pagos/por-verificar?limit&offset` | `cobros.ver` | Depósitos y transferencias pendientes |
| `POST /pagos/:pagoId/verificacion` | `cobros.verificar` | Cuerpo `{ aprobado }`. Auditoría `PAGO_VERIFICADO`/`PAGO_RECHAZADO` |

Ítem: `{ pagoId, numeroRecibo, fechaPago, metodo, referenciaComprobante, total, conexion (código), diasPendiente }`.

### Morosos y suspensiones (`vw_reporte_morosos`, `sp_suspender_conexion`, `sp_reconectar_conexion`)
| Método y ruta | Permiso | Descripción |
|---|---|---|
| `GET /morosos?sectorId&candidataSuspension&q&limit&offset` | `cobros.ver` | `vw_reporte_morosos` |
| `GET /suspensiones?conexionId&abiertas&limit&offset` | `cobros.ver` | Historial de suspensiones |
| `POST /conexiones/:conexionId/suspension` | `cobros.suspender` | Cuerpo `{ motivo?, forzar? }` → `{ suspensionId }` |
| `POST /conexiones/:conexionId/reconexion` | `cobros.suspender` | → `{ reconectada, mensualidadesAdeudadas, deudaMensualidades, cargoReconexionId|null, saldoReconexion }` |

- `GET /morosos` responde `{ items, total, resumen: { conexiones, deudaTotal, candidatas } }`. Ítem con las columnas de la vista: `conexionId, codigo, abonadoId, dni, nombreCompleto, sector, calle|null, bloque|null, numeroCasa|null, estadoConexion, mesesAdeudados, deudaMensualidades, deudaOtros, deudaTotal, desdePeriodo, hastaPeriodo, umbralMeses, candidataSuspension`. **`dni` debe llegar enmascarado salvo permiso explícito** (el frontend ya enmascara; se prefiere que el servidor no lo envíe completo sin necesidad).
- Reconectar solo si no quedan mensualidades vencidas y el cargo de reconexión está pagado; si no, `reconectada:false` con los montos pendientes (no es error HTTP).
- **Dependencia:** estas rutas usan `conexionId`; no requieren un CRUD completo de conexiones, pero la existencia de la conexión debe validarse dentro de la junta.

## Para qué (qué desbloquea)
Pantallas Cobros: Gestión de cargos, Emisión masiva, Cobros en caja, Pagos por verificar y Morosos/Suspensiones.

## Impacto si se hace / riesgos
Operaciones financieras sensibles: exigen transacción única, auditoría atómica, pruebas de concurrencia (dos pagos simultáneos a la misma conexión) y aislamiento entre juntas.

## Impacto si no se hace
Las 5 pantallas permanecen en demostración (solo desarrollo); no hay cobro real.

## Criterios de aceptación
- `POST /pagos` con el mismo cuerpo dos veces no duplica el recibo ni los movimientos.
- `generar` repetido no crea cargos nuevos.
- Un usuario con `cobros.editar` sin `cobros.verificar` recibe `403` al verificar.
- Pagos y cargos de otra junta devuelven `404`/`403` según política vigente.
- La vista previa coincide con lo que `generar` crea después.

## Referencias
Diccionario: `cargos`, `pagos`, `pago_detalle`, `contadores_recibo`, `suspensiones`, `vw_pagos_sin_verificar`, `vw_reporte_morosos`, `fn_registrar_pago`, `sp_*`; SPEC V4, V7, V15, V26, V29; solicitud DBA 2026-11-12T05-53-35.

---

## Anexo v1.1 (2026-11-12, tras revisar las pantallas de Cobros en el Figma)

Frontend ajustó y amplió los contratos al construir la pantalla de Cargos. Los esquemas Zod vigentes están en `Frontend/src/lib/modulos/contratos.ts`.

### Cambios a `GET /cargos`
- Filtros adicionales: `estado` acepta lista separada por comas (`pendiente,parcial`), `vencidos=true` (saldo > 0 y vencimiento anterior a hoy), `desde`/`hasta` (fecha de emisión). `q` busca por código de conexión, nombre del abonado, descripción y tipo.
- Orden: emisión descendente, luego `cargoId` descendente.
- La respuesta agrega `resumen`, **independiente de filtros y paginación**:
  `{ pendiente, cobrado, vencidos: { cantidad, monto }, anulados: { cantidad, monto } }`
  (`pendiente` = suma de saldos de cargos no anulados; `cobrado` = suma de lo aplicado en pagos registrados; `anulados.monto` = suma de montos).

### `GET /mensualidades/previa` devuelve además filas
`?periodo&validacion=lista|ya_emitida|sin_tarifa&q&limit&offset` → `{ items, total, resumen }`, con `resumen` igual al ya definido e `items`:
`{ conexionId, codigo, abonado, ubicacion, tarifa|null, monto|null, validacion }`. Alimenta la tabla «Padrón de emisión» del Figma. `monto` es `null` si ya está emitida.

### Nuevo: `GET /cobros/conexiones?q&limit=10` (`cobros.ver`)
Búsqueda de conexiones para ventanilla (el diseño busca por código, nombre o DNI). Respuesta (arreglo, máx. 50):
`{ conexionId, codigo, abonadoNombre, dni (enmascarado), direccion, estado, tarifa|null, montoMensual|null, mesesAdeudados, deudaTotal }`.

### Cobros en caja: lo que el diseño pide y la función no permite
`fn_registrar_pago` aplica el monto del cargo más viejo al más nuevo; **no admite elegir a qué cargo se aplica**. Frontend muestra los cargos pendientes en el orden en que se aplicarán, con «Pagar total» y «Abono parcial». Si Backend/DBA quisiera selección manual por cargo, haría falta otra función (no se pide ahora).

### Elementos del Figma que no se construyen por no tener respaldo en el diccionario
Turno y cajero, corte/arqueo de caja, historial de emisiones, «Nuevo cargo» manual, exportaciones PDF/Excel, número de confirmación bancaria al verificar un pago (la función solo recibe `aprobado`), motivo de rechazo de un pago, avisos de mora y órdenes masivas de corte, comparativos con el mes anterior. Si se desean, requieren tabla, columna o función nueva (solicitud al DBA).
