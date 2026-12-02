<!-- Actualización 2026-11-16: integración API. Códigos/importes de ejemplos requieren preparación local; no existe demostración en memoria ni reinicio por F5. -->
# Flujos entre módulos

Recorridos reales de una persona usuaria que atraviesan varios módulos. Son la mejor prueba de que las pantallas **encajan entre sí**: un cambio en una debe verse, con el número correcto, en las demás.

> Los importes corresponden a los escenarios locales de prueba del **12-nov-2026**. **Prepará datos locales independientes por flujo**; F5 conserva lo persistido; los flujos F1–F7 son independientes entre sí. Ver [Cómo probar §3](00-como-probar.md#3-los-datos-dependen-de-la-fecha).

**Referencias de partida (antes de cualquier cambio):** Cargos: Pendiente **L 1,520.00** · Cobrado **L 5,130.00** · Cuentas: Caja general **L 3,960.00**, Ahorro **L 21,247.50** · Libro: ingresos **L 5,130.00**, egresos **L 6,422.50**.

---

## F1 · Ciclo mensual: emitir → cobrar → ver el dinero

**Persona:** administrador y cajero. **Cruza:** Cobros → Finanzas.

| Paso | Dónde | Acción | Resultado esperado |
|---|---|---|---|
| 1 | Cobros → Emisión masiva | Período **diciembre 2026** → Generar mensualidades (5) → Confirmar | 5 por emitir, estimado **L 540.00**; después, 0 por emitir |
| 2 | Cobros → Cargos | Revisar | 5 mensualidades nuevas de dic 2026. **Pendiente de cobro: L 2,060.00** (1,520.00 + 540.00) |
| 3 | Cobros → Caja | Buscar **A0001** → «Pagar total» (L 170.00: nov + dic) → Registrar | Recibo **SIS-000051** con **2 rubros** (nov y dic); método efectivo |
| 4 | Cobros → Cargos | Revisar | A0001 sin cargos pendientes. **Cobrado: L 5,300.00** |
| 5 | Finanzas → Libro | Revisar | 1 ingreso nuevo de **L 170.00** en «Mensualidades», cuenta Caja general. Ingresos **L 5,300.00** |
| 6 | Finanzas → Cuentas | Revisar | Caja general **L 4,130.00** |
| 7 | Finanzas → Informes (2026) | Revisar | Ingresos **L 5,300.00**; recaudación por concepto «Mensualidad» **L 5,300.00** |

---

## F2 · Pago por transferencia: registrar → verificar

**Persona:** cajero y tesorero. **Cruza:** Cobros (Caja → Pagos por verificar) → Finanzas.

| Paso | Dónde | Acción | Resultado esperado |
|---|---|---|---|
| 1 | Cobros → Caja | **A0009**, monto **110.00**, método **transferencia**, referencia `TRX-PRUEBA-1` | Sin referencia el botón no se habilita. Recibo emitido; estado **«Pendiente de verificar»** |
| 2 | (mismo recibo) | Ver «Con este pago» | Cubre octubre (L 60.00) y la multa (L 50.00); noviembre queda pendiente |
| 3 | Cobros → Pagos por verificar | Revisar | Ahora hay **3** pendientes, total **L 345.00** |
| 4 | Pagos por verificar | **Aprobar** el nuevo pago | Sale de la lista; en Caja → Recibos queda «Verificado» |
| 5 | Finanzas → Cuentas | Revisar | La **Cuenta de ahorro** (banco) subió L 110.00: el ingreso entra al libro **al registrar** el pago, no al verificarlo |

**Observación para QA y producto:** al **rechazar** un pago, el sistema solo cambia su estado de verificación a «Rechazado»; **no** anula el pago ni sus ingresos. Si un pago rechazado no debe contar, hoy hay que **anularlo aparte** en Caja → Recibos. Ver propuesta M-12 en [mejoras de flujo](mejoras-de-flujo.md).

---

## F3 · Mora → suspensión → pago → reconexión

**Persona:** administrador y cajero. **Cruza:** Cobros (Morosos → Caja → Morosos) y Cargos.

| Paso | Dónde | Acción | Resultado esperado |
|---|---|---|---|
| 1 | Cobros → Morosos | **A0063** (3 meses, L 330.00, «Candidata a suspensión») → Suspender → Confirmar | Se suspende sin pedir «Forzar»; la fila pasa a «Suspendida» |
| 2 | Pestaña Suspensiones | Revisar | Aparece A0063 con la fecha de hoy y estado «Suspendida» |
| 3 | Morosos | **Reconectar** A0063 | «Todavía no se puede reconectar»: **3** mensualidades vencidas (L 330.00) y saldo de reconexión **L 350.00** |
| 4 | Cobros → Cargos | Buscar `A0063` | Existe **un** cargo de reconexión de L 350.00. Volver a intentar «Reconectar» **no** crea otro |
| 5 | Cobros → Caja | **A0063** → «Pagar total» | Saldo pendiente **L 790.00** (4 mensualidades de L 110.00 + reconexión L 350.00); recibo emitido |
| 6 | Morosos | Revisar | A0063 ya no aparece como morosa |
| 7 | Pestaña Suspensiones | **Reconectar** A0063 | Se reconecta: «Reconectada el …»; la conexión vuelve a «Activa» |

---

## F4 · Excepción de tarifa → emisión → cargos

**Persona:** administrador. **Cruza:** Tarifas → Cobros.

| Paso | Dónde | Acción | Resultado esperado |
|---|---|---|---|
| 1 | Tarifas → Tarifa por conexión | **A0009** → Excepción «Cisterna» → Guardar | A0009 pasa a **L 150.00**, con etiqueta «Excepción». Proyección **L 580.00** |
| 2 | Cobros → Emisión masiva | Período diciembre 2026 | Estimado **L 580.00** (antes L 540.00) |
| 3 | Emisión masiva | Generar mensualidades | — |
| 4 | Cobros → Cargos | Buscar `A0009`, período dic 2026 | La mensualidad de A0009 es **L 150.00**; las demás conexiones no cambian |
| 5 | Tarifa por conexión | A0009 → «Sin excepción» | Vuelve a L 110.00. Los cargos **ya emitidos** (dic) **no** se reescriben |

---

## F5 · Gasto → saldo → conciliación

**Persona:** tesorero. **Cruza:** Finanzas (Libro → Cuentas → Saldos de corte → Informes).

| Paso | Dónde | Acción | Resultado esperado |
|---|---|---|---|
| 1 | Finanzas → Libro | Registrar gasto: «Gastos administrativos», **Caja general**, **120.50**, descripción «Papelería» | Egresos **L 6,543.00**; flujo neto **−L 1,413.00** |
| 2 | Finanzas → Cuentas | Revisar | Caja general **L 3,839.50** |
| 3 | Finanzas → Saldos de corte | Registrar saldo: **Caja general**, fecha **30/11/2025**, saldo **1490.00** | Con ese corte seleccionado: saldo en libros **L 1,500.00**, registrado L 1,490.00, **diferencia −L 10.00** en rojo |
| 4 | Saldos de corte | Intentar registrar **otra vez** el mismo saldo | Se rechaza: «Ya existe un saldo registrado para esa cuenta y fecha»; el drawer conserva lo escrito |
| 5 | Finanzas → Informes | Revisar egresos y «Gastos por categoría» | Egresos **L 6,543.00**; «Gastos administrativos» aparece con L 120.50 |
| 6 | Libro | Abrir el gasto → **Anular gasto** con motivo | Movimiento tachado y «Anulado»; Caja general vuelve a **L 3,960.00**; Informes vuelven a L 6,422.50 |

---

## F6 · Interrupción y mantenimiento

**Persona:** encargado del servicio. **Cruza:** Servicio → Finanzas (el enlace de costo es manual).

| Paso | Dónde | Acción | Resultado esperado |
|---|---|---|---|
| 1 | Servicio → Interrupciones | Registrar: **Calle El Mirador**, «Rotura de tubería», imprevista, inicio **hace 1 hora**, sin fin | Situación **«En curso»**; indicador «En curso» = 1; sector «Sector Norte» |
| 2 | Servicio → Mantenimientos | Registrar: «Reparación de tubería en Calle El Mirador», correctivo, Sector Norte, estado «En proceso», costo `200` | Aparece con **L 200.00**; En proceso = 2; Costo total **L 970.00** |
| 3 | Mantenimientos | Editar a **Resuelto** sin fecha de resolución | Se guarda con la fecha de hoy; Resueltos = 3 |
| 4 | Finanzas → Libro | Registrar gasto «Reparaciones y materiales» por **200.00** | El costo se refleja en el libro **solo porque se registró el gasto**; el mantenimiento por sí solo **no** lo crea |
| 5 | Servicio → Interrupciones | **Finalizar** la interrupción | Pasa a «Finalizada»; «En curso» vuelve a 0 |

---

## F7 · Anulación de un pago

**Persona:** administrador o cajero con permiso. **Cruza:** Cobros → Finanzas.

| Paso | Dónde | Acción | Resultado esperado |
|---|---|---|---|
| 1 | Cobros → Caja | **A0001** → «Pagar total» (L 85.00) | Recibo **SIS-000051** |
| 2 | Caja → Recibos emitidos | Abrir SIS-000051 → **Anular pago** con motivo | Recibo «Anulado» con su motivo. Sin motivo no se puede confirmar |
| 3 | Cobros → Cargos | Revisar | El cargo de noviembre de A0001 vuelve a **«Pendiente»** (saldo L 85.00). Pendiente **L 1,520.00**, Cobrado **L 5,130.00** |
| 4 | Finanzas → Libro | Revisar | El ingreso queda **tachado y «Anulado»**; Ingresos vuelve a **L 5,130.00** |
| 5 | Finanzas → Cuentas | Revisar | Caja general vuelve a **L 3,960.00** |
| 6 | Caja | Cobrar otra vez a A0001 | Se emite **SIS-000052**: el número del recibo anulado **no se reutiliza** |
| 7 | Finanzas → Libro | Intentar anular el ingreso de un pago directamente | No existe «Anular gasto» en un ingreso: se explica que se anula el pago |

---

## Cómo usar estos flujos

- Registrá cada paso como un caso de prueba (esperado vs obtenido) con captura en los pasos de cruce entre módulos.
- Un flujo falla si un número **no coincide entre pantallas**, aunque cada pantalla por separado parezca correcta: reportalo indicando las dos pantallas y los dos valores.
- Si un flujo te resulta largo, confuso o con pasos que sobran, **eso también es un hallazgo**: anotalo en [mejoras de flujo](mejoras-de-flujo.md).
