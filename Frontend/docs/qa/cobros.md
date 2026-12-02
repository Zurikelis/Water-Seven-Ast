<!-- Actualización 2026-11-16: integración API. Códigos/importes de ejemplos requieren preparación local; no existe demostración en memoria ni reinicio por F5. -->
# Módulo Cobros

Cobra lo que las personas abonadas deben: emite las mensualidades, recibe los pagos en ventanilla, verifica los depósitos y transferencias y da seguimiento a la mora.

> Los importes y códigos de este documento corresponden a los escenarios locales de prueba del **12-nov-2026** (ver [Cómo probar §3](00-como-probar.md#3-los-datos-dependen-de-la-fecha)).

## Mapa de pantallas

| Pantalla | Ruta | Permisos | Para qué sirve | Diccionario de datos |
|---|---|---|---|---|
| **Cargos** | `/cobros/cargos` | `cobros.ver` · anular: `cobros.anular` | Ver y controlar todo lo que se cobra (mensualidades, pegues, reconexiones, multas) | `cargos`, `pago_detalle` |
| **Emisión masiva** | `/cobros/emision` | `cobros.ver` · generar: `cobros.editar` | Generar la mensualidad de un período para todas las conexiones activas | `sp_generar_mensualidades`, `sp_generar_cargos_anticipados` |
| **Caja** | `/cobros/caja` | `cobros.ver` · cobrar: `cobros.editar` · anular recibo: `cobros.anular` | Cobrar en ventanilla y emitir el recibo | `fn_registrar_pago`, `pagos`, `pago_detalle`, `sp_anular_pago` |
| **Pagos por verificar** | `/cobros/verificar` | `cobros.ver` · verificar: `cobros.verificar` | Comprobar depósitos y transferencias antes de darlos por cobrados | `vw_pagos_sin_verificar`, `sp_pago_verificar` |
| **Morosos** | `/cobros/morosos` | `cobros.ver` · suspender/reconectar: `cobros.suspender` | Seguimiento de la mora, suspensión y reconexión del servicio | `vw_reporte_morosos`, `suspensiones`, `sp_suspender_conexion`, `sp_reconectar_conexion` |

**Quién lo usa:** el cajero (Caja, Pagos por verificar), el tesorero o administrador (Cargos, Emisión, Morosos).

---

## 1. Cargos

### Flujo
1. Entrás por **Cobros → Cargos**. Ves cuatro indicadores y la tabla de cargos.
2. Filtrás por texto (conexión, abonado o descripción), **tipo**, **estado** o **período**; **Limpiar** quita los filtros.
3. Pulsás el ojo de una fila para abrir el **detalle del cargo** (drawer): monto, saldo, fechas y los **pagos aplicados**.
4. Si tenés permiso y el cargo no está anulado, **Anular cargo** pide un **motivo** (hasta 200 caracteres) y confirma.

### Reglas
- El **saldo** no se guarda: es el monto menos lo aplicado por pagos registrados. El **estado** (pendiente, parcial, pagado, anulado) se calcula a partir de él.
- La fecha de vencimiento se marca en **rojo** si el cargo tiene saldo y ya venció.
- Un cargo con pagos aplicados **no se puede anular**: primero se anula el pago.
- Un cargo anulado **deja de contar** como deuda (Morosos) y como pendiente.

### Escenario local a preparar (12-nov-2026)
Pendiente de cobro **L 1,520.00** · Cobrado **L 5,130.00** · Vencidos **10 cargos / L 1,130.00** · Anulados **0**. Total **62** cargos («Mostrando 1–8 de 62»). Buscar `A0001` → 10 cargos. Las filas con estado «Pendiente» y «Parcial» suman 14 cargos (se comprueban filtrando una a la vez).

### Criterios de aceptación
| ID | Criterio |
|---|---|
| COB-CAR-01 | Los cuatro indicadores muestran los valores de arriba y no cambian al filtrar o paginar |
| COB-CAR-02 | Buscar `A0001` deja 10 filas; con un texto sin resultados aparece «Ningún cargo coincide con los filtros» |
| COB-CAR-03 | Combinar tipo + estado + período devuelve solo las filas que cumplen **todos** los filtros; «Limpiar» restablece |
| COB-CAR-04 | Cambiar de página o de «Por página» (8/20/50) mantiene los filtros y el pie dice «Mostrando X–Y de N» |
| COB-CAR-05 | El detalle de un cargo pagado lista sus pagos aplicados (recibo, fecha, monto) y la suma coincide con el monto |
| COB-CAR-06 | Anular el **pegue de A0034** (L 350.00, sin pagos) con motivo: Anulados pasa a 1 / L 350.00, Pendiente baja a L 1,170.00 y A0034 sale de Morosos |
| COB-CAR-07 | Anular sin escribir motivo no es posible (botón deshabilitado) |

### Casos negativos
- Anular una mensualidad **ya pagada** → error «tiene pagos aplicados: anulá primero el pago».
- Sin el permiso `cobros.anular` el botón **no aparece**.
- Anular un cargo ya anulado no es posible (el botón desaparece).

---

## 2. Emisión masiva

### Flujo
1. Elegís el **período** (dos meses atrás a dos adelante; por defecto, el mes actual).
2. Revisás los indicadores y el **padrón de emisión**: cada conexión activa con su tarifa, el monto y su **validación previa** (Lista para emitir · Ya emitida · Sin tarifa).
3. Pulsás **Generar mensualidades (N)**. Un drawer resume cuántas se generarán, cuántas se omiten y el monto estimado.
4. **Confirmar y emitir** genera los cargos. Podés revisarlos luego en **Cargos**.
5. **Cargos anticipados** (botón superior): elegís una conexión **activa** y de 1 a 24 meses; se crean desde el mes actual saltando los meses que ya existen.

### Reglas
- **Idempotente:** emitir dos veces el mismo período no duplica; la segunda vez dice 0 por emitir.
- El período se normaliza al **día 1** del mes; el vencimiento es el día configurado de la junta (15 por defecto); la fecha de emisión es la menor entre el período y hoy.
- Solo las conexiones **activas** reciben mensualidad. Una conexión sin tarifa vigente aparece como «Sin tarifa» y no se emite.
- Si se aplica una **excepción de tarifa** a una conexión, la próxima emisión usa esa tarifa (ver [Tarifa por conexión](tarifas.md)).

### Escenario local a preparar
Noviembre 2026: 5 activas · **0 por emitir** · 5 ya emitidas (botón deshabilitado). Diciembre 2026: **5 por emitir**, estimado **L 540.00**.

### Criterios de aceptación
| ID | Criterio |
|---|---|
| COB-EMI-01 | En noviembre el botón «Generar mensualidades (0)» está deshabilitado y el texto lo explica |
| COB-EMI-02 | En diciembre dice 5 por emitir y L 540.00; el modal muestra los mismos números |
| COB-EMI-03 | Tras confirmar, diciembre queda en 0 por emitir y en Cargos aparecen 5 mensualidades nuevas de dic 2026 |
| COB-EMI-04 | Volver a abrir el modal o emitir de nuevo no crea cargos (0) |
| COB-EMI-05 | Filtrar el padrón por «Validación» y por texto reduce las filas; la paginación se ajusta |
| COB-EMI-06 | Cargos anticipados a **A0052** con 3 meses crea 3; con 25 o 0 meses el botón no deja continuar |
| COB-EMI-07 | Elegir una conexión no activa (p. ej. **A0021**, suspendida) en anticipados muestra «Solo una conexión activa…» y no deja guardar |

### Casos negativos
- Sin `cobros.editar`: los botones de generar y de anticipados **no aparecen** y se avisa que la cuenta solo consulta.
- Cancelar el modal no genera nada.

---

## 3. Caja

### Flujo (pestaña «Cobrar»)
1. **Buscás la conexión** por código, nombre o DNI (el DNI se muestra enmascarado) y la elegís; la fila muestra el estado y, si debe, el monto.
2. Se carga la **ficha** de la conexión (dirección, tarifa, saldo pendiente) y la tabla de **cargos pendientes**, ordenada como se aplicará el pago: **del más antiguo al más nuevo**. La columna **«Con este pago»** simula cuánto cubre o abona cada cargo.
3. Escribís el **monto** (o **Pagar total**) y elegís el **método**: efectivo, transferencia, depósito o cheque.
   - **Efectivo:** opcionalmente anotás el efectivo recibido y se calcula el **cambio** (solo informativo).
   - **Otros métodos:** la **referencia del comprobante es obligatoria**.
4. Revisás la **fecha** (no puede ser futura), una **nota interna** opcional y, si el monto supera la deuda, el interruptor **Pagar mensualidades anticipadas**.
5. **Registrar pago y emitir recibo**: se abre el **recibo** (drawer) con los rubros cubiertos.

### Flujo (pestaña «Recibos emitidos»)
Lista de pagos con filtros (búsqueda, método, estado). El ojo abre el recibo; con `cobros.anular` se puede **anular el pago** con motivo.

### Reglas
- **No se elige a qué cargo se aplica**: el sistema aplica el monto automáticamente al más antiguo primero. Esto es una regla del sistema, no una limitación de la pantalla.
- **Efectivo** → entra a la **caja** y queda «No requerida» de verificación. **Transferencia, depósito y cheque** → entran a la **primera cuenta bancaria activa** y quedan **«Pendiente de verificar»** (se aprueban en *Pagos por verificar*).
- Si sobra dinero y no se marca el anticipo, **no se permite** registrar. Con anticipo se crean mensualidades futuras (hasta 24) para absorber el excedente.
- Una conexión **cancelada** solo recibe pagos si tiene deuda y nunca anticipados.
- El número de recibo es consecutivo por serie (`SIS-000051`, …).
- El doble clic **no duplica** el pago (el botón se bloquea y se envía una clave de idempotencia).
- Anular un pago devuelve el saldo a sus cargos y **anula los ingresos** que había generado en el libro.

### Escenario local a preparar
**A0001** (Rigoberto Mendoza): un cargo pendiente de L 85.00 (nov) → **Pagar total** genera el recibo **SIS-000051**.
**A0009** (Marta Lizeth Zelaya): debe oct **L 60.00** (parcial), una multa de **L 50.00** y nov **L 110.00**. Pagar **L 100.00** → cubre octubre y **abona L 40.00 a la multa**.

### Criterios de aceptación
| ID | Criterio |
|---|---|
| COB-CAJ-01 | Buscar `A0001` y elegirla muestra su ficha y 1 cargo pendiente de L 85.00 |
| COB-CAJ-02 | «Pagar total» llena el monto con el saldo pendiente exacto y el botón muestra ese importe |
| COB-CAJ-03 | Registrar el pago abre el recibo SIS-000051; el cargo pasa a «Pagado» (verificar en Cargos) |
| COB-CAJ-04 | Con **A0009** y L 100.00, «Con este pago» muestra «Cubre L 60.00» en octubre y «Abona L 40.00» en la multa; el recibo lista ambos rubros |
| COB-CAJ-05 | Un monto mayor a la deuda muestra cuánto sobra y bloquea el registro hasta marcar el anticipo o reducir el monto |
| COB-CAJ-06 | Con anticipo, un pago de L 450.00 a **A0071** (al día, tarifa L 150.00) crea 3 mensualidades futuras y la conexión queda sin saldo |
| COB-CAJ-07 | Con transferencia/depósito el botón no se habilita sin referencia; el pago queda «Pendiente de verificar» |
| COB-CAJ-08 | Efectivo: con un monto de L 85.00 y L 100.00 recibidos, el cambio muestra **L 15.00** (es solo informativo: no cambia el monto registrado) |
| COB-CAJ-09 | La fecha no admite días futuros |
| COB-CAJ-10 | Doble clic en «Registrar pago» crea **un solo** recibo |
| COB-CAJ-11 | En «Recibos emitidos» el filtro «Anulados» muestra 1 recibo; los demás filtros combinan correctamente |
| COB-CAJ-12 | Anular un recibo con motivo: sus cargos recuperan el saldo, los ingresos del libro quedan anulados y el recibo muestra «Anulado» |
| COB-CAJ-13 | Una cuenta con solo `cobros.ver` ve los recibos pero **no** el formulario de cobro |

### Casos negativos
- Monto `0`, vacío o con más de 2 decimales → no se puede registrar; el campo se marca inválido.
- Cobrar a una conexión **cancelada** sin deuda (**A0040**) no es posible.
- Anular un recibo sin motivo no es posible.

---

## 4. Pagos por verificar

### Flujo
1. Ves los depósitos y transferencias pendientes con tres indicadores (total, depósitos, transferencias), pestañas por método y búsqueda por recibo, conexión o referencia.
2. Pulsás **Revisar** en una fila: se abre el recibo con el estado de verificación.
3. **Aprobar pago** lo deja «Verificado». **Rechazar** pide confirmación («Confirmar rechazo») y lo deja «Rechazado».

### Reglas
- Solo pagos **registrados** y **pendientes**; efectivo no aparece.
- La **espera** se pinta en rojo desde **3 días**.
- La decisión es **definitiva**: un pago verificado o rechazado no vuelve a estar pendiente.
- El sistema solo guarda **aprobado / rechazado**, **quién** y **cuándo**: no hay campo de motivo del rechazo ni de número de confirmación bancaria.
- Sugerencia de separación de funciones: quien **registra** un pago no debería ser quien lo **verifica** (permisos `cobros.editar` y `cobros.verificar`).

### Escenario local a preparar
2 pagos pendientes, **L 235.00** en total: depósito de **A0071** (L 150.00) y transferencia de **A0052** (L 85.00).

### Criterios de aceptación
| ID | Criterio |
|---|---|
| COB-VER-01 | Indicadores: total L 235.00 (2 operaciones), depósitos L 150.00 (1), transferencias L 85.00 (1) |
| COB-VER-02 | Cada pestaña filtra por método y su contador coincide con las filas |
| COB-VER-03 | Aprobar el depósito de A0071 lo saca de la lista y los indicadores se actualizan |
| COB-VER-04 | Rechazar la transferencia de A0052 exige confirmar; después la lista queda vacía con el mensaje «No hay pagos pendientes de verificar» |
| COB-VER-05 | El pago aprobado aparece en Caja → Recibos como «Verificado»; el rechazado como «Rechazado» |
| COB-VER-06 | Sin `cobros.verificar` no aparecen «Aprobar» ni «Rechazar» |

---

## 5. Morosos y suspensiones

### Flujo
1. En **Conexiones morosas** ves cuatro indicadores, filtros (búsqueda, sector, meses de mora, «solo candidatas») y la tabla.
2. Una conexión **activa** muestra **Suspender**. Si llegó al **umbral de meses** de la junta (3 por defecto) está «Candidata a suspensión» y el botón es rojo.
   - **Candidata:** el drawer permite suspender directamente (motivo opcional).
   - **No candidata:** el drawer avisa que no llega al umbral y exige activar **Forzar la suspensión**.
3. Una conexión **suspendida** muestra **Reconectar**. El drawer intenta la reconexión:
   - Si **no hay mensualidades vencidas** y el **cargo de reconexión está pagado** → se reconecta y vuelve a «Activa».
   - Si no → muestra **por qué** (mensualidades vencidas y saldo de reconexión) y la persona debe cobrar en **Caja** y volver a intentar.
4. La pestaña **Suspensiones** es el historial (fecha, motivo, meses, estado) con acceso a «Reconectar».

### Reglas
- **Meses adeudados** = períodos distintos de mensualidades **vencidas con saldo**; no cuenta el mes en curso si aún no venció.
- El cargo de **reconexión** (costo configurado en la junta) se crea **una sola vez** al primer intento; intentar de nuevo no lo duplica.
- Una conexión **solicitada** con un pegue vencido aparece como morosa con 0 meses.
- Se suspende **solo** una conexión activa.

### Escenario local a preparar
4 conexiones morosas · **L 1,130.00** · 1 candidata.
**A0063** (Luis Alonzo Reyes): 3 meses, L 330.00, candidata. **A0021** (Dolores Banegas): suspendida, 4 meses, L 340.00. **A0009**: 1 mes, L 60.00 + multa L 50.00 = L 110.00. **A0034**: pegue de L 350.00 (conexión solicitada).
Indicador «En mensualidades»: L 730.00 · «Otros rubros»: L 400.00.

### Criterios de aceptación
| ID | Criterio |
|---|---|
| COB-MOR-01 | Indicadores y filas coinciden con los datos de arriba |
| COB-MOR-02 | «Solo candidatas» deja únicamente a A0063; «3 o más meses» deja a A0063 y A0021 (4 meses) |
| COB-MOR-03 | Suspender **A0063** funciona directo; la fila pasa a «Suspendida» y el botón cambia a «Reconectar» |
| COB-MOR-04 | Suspender **A0009** exige «Forzar la suspensión»; sin activarla el botón está deshabilitado |
| COB-MOR-05 | Reconectar **A0021** muestra «Todavía no se puede reconectar» con 4 mensualidades (L 340.00) y saldo de reconexión L 350.00 |
| COB-MOR-06 | Repetir «Reconectar» no crea un segundo cargo de reconexión (verificar en Cargos: uno solo) |
| COB-MOR-07 | Pagar en Caja todo el saldo de A0021 (**Pagar total**) y volver a «Reconectar» la reconecta; aparece como «Reconectada el …» en la pestaña Suspensiones |
| COB-MOR-08 | La pestaña Suspensiones lista las suspensiones nuevas con fecha de hoy |
| COB-MOR-09 | Sin `cobros.suspender` no aparecen los botones de acción |

### Casos negativos
- Suspender una conexión que no está activa no es posible (no hay botón).
- Reconectar una conexión no suspendida no es posible (no hay botón).

---

## Pruebas de integración dentro del módulo
Ver [flujos entre módulos](flujos-entre-modulos.md): F1 (ciclo mensual), F2 (verificación), F3 (mora y reconexión) y F7 (anulación de un pago).
