<!-- Actualización 2026-11-16: integración API. Códigos/importes de ejemplos requieren preparación local; no existe demostración en memoria ni reinicio por F5. -->
# Módulo Finanzas

Lleva el dinero de la junta: dónde está (cuentas y cajas), de dónde viene y a dónde va (libro de movimientos), si coincide con la realidad (saldos de corte) y cómo se resume (informes).

> Los importes de este documento corresponden a los escenarios locales de prueba entre el **12 y el 27 de noviembre de 2026** (ver [Cómo probar §3](00-como-probar.md#3-los-datos-dependen-de-la-fecha)).

## Mapa de pantallas

| Pantalla | Ruta | Permisos | Para qué sirve | Diccionario de datos |
|---|---|---|---|---|
| **Cuentas** | `/finanzas/cuentas` | `finanzas.ver` · editar: `finanzas.editar` | Ver y administrar cuentas de banco y cajas con su saldo | `cuentas_bancarias` |
| **Libro de movimientos** | `/finanzas/movimientos` | `finanzas.ver` · gastos/anular: `finanzas.editar` | Ver entradas y salidas; registrar y anular gastos | `movimientos`, `vw_movimientos_financieros` |
| **Saldos de corte** | `/finanzas/saldos` | `finanzas.ver` · registrar: `finanzas.editar` | Comparar el saldo real con el que calcula el libro a una fecha | `saldos_bancarios` |
| **Categorías y mapeo** | `/finanzas/categorias` | `finanzas.ver` · escribir: **solo superadmin** | Catálogo de rubros y el destino contable de cada tipo de cargo | `categorias_financieras`, `mapeo_cargo_categoria` |
| **Informes** | `/finanzas/informes` | `finanzas.ver` | Resúmenes mensual y trimestral, gastos por categoría, recaudación por concepto | `vw_resumen_financiero_mensual`, `vw_resumen_trimestral`, `vw_gastos_por_mes_categoria`, `vw_recaudacion_por_concepto` |

**Quién lo usa:** el tesorero y el administrador.

**Idea clave para entender el módulo:** los **ingresos nacen de los pagos** (Cobros → Caja) y no se escriben a mano; los **gastos** se registran aquí. El **saldo** de una cuenta se **calcula** del libro (saldo inicial + ingresos − egresos registrados); no es un dato que alguien teclee.

---

## 1. Cuentas

### Flujo
1. Ves tarjetas por cuenta con su **saldo en libros** y cuatro indicadores (saldo total, en bancos, en caja, inactivas).
2. **Nueva cuenta** (drawer): tipo (ahorro, corriente o caja), nombre corto, banco y número (obligatorios si **no** es caja) y saldo inicial.
3. El lápiz edita nombre corto, banco y número. El botón de encendido **activa o desactiva** la cuenta.
4. **Movimientos →** abre el libro ya filtrado por esa cuenta. **Conciliar saldos** lleva a Saldos de corte.

### Reglas
- El **tipo** y el **saldo inicial** se fijan al crear y **no se editan** (son el punto de partida del libro).
- Una cuenta inactiva no recibe movimientos nuevos y no suma al saldo total. No se borra nada.
- El número de cuenta se muestra **enmascarado** (`•••• 5678`).

### Escenario local a preparar
Caja general **L 3,960.00** · Cuenta de ahorro **L 21,247.50** · Saldo total **L 25,207.50** · Inactivas 0.

### Criterios de aceptación
| ID | Criterio |
|---|---|
| FIN-CUE-01 | Las tarjetas e indicadores coinciden con los valores de arriba |
| FIN-CUE-02 | Crear una **caja**: banco y número no se piden; con saldo inicial 250.50 la tarjeta muestra L 250.50 y el saldo total sube en ese importe |
| FIN-CUE-03 | Crear una cuenta **corriente** sin banco o sin número: el botón queda deshabilitado |
| FIN-CUE-04 | Editar el nombre corto actualiza la tarjeta **y** el nombre que se ve en el libro |
| FIN-CUE-05 | En edición el tipo y el saldo inicial no se pueden cambiar |
| FIN-CUE-06 | Desactivar una cuenta la marca «Inactiva», baja el saldo total y deja de aparecer como opción al registrar un gasto |
| FIN-CUE-07 | «Movimientos →» abre el libro con ese filtro de cuenta aplicado |

---

## 2. Libro de movimientos

### Flujo
1. Ves ingresos, egresos, flujo neto y total de movimientos (los tres primeros **siguen al filtro**).
2. Filtrás por texto (descripción, comprobante, categoría), **tipo**, **cuenta**, **categoría**, **estado** y **rango de fechas**.
3. El ojo abre el **detalle** de un movimiento.
4. **Registrar gasto** (drawer): categoría (solo de **egreso**), cuenta de donde sale, monto, fecha, descripción y comprobante opcional.
5. En el detalle de un **gasto** registrado, **Anular gasto** pide un motivo.

### Reglas
- Los **ingresos no se registran aquí**: nacen de los pagos. Por eso un ingreso de un pago **no se anula** desde el libro; se anula el **pago** en Cobros → Caja.
- Un gasto exige: categoría de egreso activa, cuenta activa, monto mayor que cero, fecha no futura y descripción.
- Un movimiento anulado se ve **tachado**, con estado «Anulado», y **deja de contar** en el saldo y en los informes.
- Si «Desde» es posterior a «Hasta» se avisa y no se ocultan datos en silencio.

### Escenario local a preparar
**81** movimientos · Ingresos **L 5,130.00** · Egresos **L 6,422.50** · Flujo neto **−L 1,292.50** (en rojo). Filtro «Egresos»: 31. «Anulados»: 1.

### Criterios de aceptación
| ID | Criterio |
|---|---|
| FIN-MOV-01 | Los indicadores iniciales coinciden con los de arriba y «Mostrando 1–8 de 81» |
| FIN-MOV-02 | Filtrar por «Egresos» cambia los indicadores: ingresos L 0.00 y egresos L 6,422.50 |
| FIN-MOV-03 | Registrar un gasto de L 120.50 en «Gastos administrativos» desde la **Caja general** baja su saldo en L 120.50 (verificar en Cuentas) |
| FIN-MOV-04 | El selector de categoría del gasto **no** ofrece categorías de ingreso; el de cuenta solo las activas |
| FIN-MOV-05 | Anular ese gasto con motivo devuelve el saldo y el movimiento queda tachado y «Anulado» |
| FIN-MOV-06 | Abrir un **ingreso** de un pago: no hay «Anular gasto» y se explica que se anula el pago |
| FIN-MOV-07 | Fechas invertidas muestran el aviso; una fecha futura en el gasto no se admite |
| FIN-MOV-08 | Una descripción larga no rompe la tabla: se acorta con «…» y muestra el texto completo al pasar el cursor |

---

## 3. Saldos de corte

### Flujo
1. Elegís la **fecha de corte** (los últimos 12 fines de mes cerrados; por defecto, el último).
2. La tabla compara, por cuenta activa, el **saldo registrado** (extracto del banco o arqueo de la caja) con el **saldo en libros**, y muestra la **diferencia**: «Conciliado», un importe de diferencia o «Sin registrar».
3. **Registrar saldo** (o «Registrar» en la fila) abre un drawer: cuenta, fecha de corte (no futura) y saldo real (puede ser negativo).

### Reglas
- **Un saldo por cuenta y fecha**: registrar uno repetido se rechaza.
- Diferencia = registrado − calculado. Distinta de cero se marca en rojo con su signo.
- Los totales del pie suman solo lo registrado.

### Escenario local a preparar
**31/10/2026:** ambas cuentas «Conciliado». **30/06/2026:** la cuenta de ahorro muestra **+L 25.00** de diferencia (caso de prueba intencional).

### Criterios de aceptación
| ID | Criterio |
|---|---|
| FIN-SAL-01 | Al abrir, el corte es 31/10/2026 y las dos cuentas salen «Conciliado» (diferencia L 0.00) |
| FIN-SAL-02 | En 30/06/2026 «Cuenta de ahorro» muestra una diferencia de **+L 25.00** y el indicador «Diferencia acumulada» la refleja |
| FIN-SAL-03 | En una fecha sin saldos registrados (p. ej. **30/11/2025**) todas las filas dicen «Sin registrar» y aparece el botón «Registrar» |
| FIN-SAL-04 | Registrar un saldo para una cuenta/fecha que ya tiene uno muestra «Ya existe un saldo registrado…» y conserva lo escrito |
| FIN-SAL-05 | Registrar un saldo con fecha futura o con formato inválido no es posible |
| FIN-SAL-06 | Un saldo negativo (`-15.50`) se acepta |
| FIN-SAL-07 | «Cuentas verificadas» muestra «N de M» según lo registrado en esa fecha |

---

## 4. Categorías y mapeo

### Flujo
1. Ves el catálogo de categorías con filtros por tipo (Todas/Ingresos/Egresos), búsqueda y «Solo activas».
2. **Solo el superadmin** puede crear, editar y activar/desactivar categorías.
3. Más abajo, el **mapeo**: para cada tipo de cargo (mensualidad, reconexión, pegue, multa) se elige la categoría de **ingreso** donde se anota lo cobrado. **Guardar mapeo** aplica los cambios; **Restablecer** descarta lo no guardado.

### Reglas
- Las categorías y el mapeo son **globales**: aplican a **todas las juntas** (por eso solo el superadmin escribe).
- Nombre único por (nombre, tipo), sin distinguir mayúsculas; el **tipo** no se cambia después de crear.
- **No se puede desactivar** una categoría que está en el mapeo.
- El mapeo solo admite categorías de **ingreso activas** y afecta a los pagos que se registren **desde ese momento**.
- Las cuentas que no son superadmin ven el catálogo y el mapeo **en solo lectura** con una nota.

### Escenario local a preparar
9 categorías: **4** de ingreso y **5** de egreso. Mapeo: mensualidad → Mensualidades, reconexión → Reconexiones, pegue → Conexiones nuevas (pegue), multa → Multas.

### Criterios de aceptación
| ID | Criterio |
|---|---|
| FIN-CAT-01 | Indicadores: 9 categorías, 4 de ingreso, 5 de egreso; los filtros combinan bien |
| FIN-CAT-02 | Crear «Energía eléctrica» como **egreso** se rechaza (ya existe, aunque cambie mayúsculas o espacios); como **ingreso** sí se permite |
| FIN-CAT-03 | Desactivar «Mensualidades» se rechaza con el motivo del mapeo |
| FIN-CAT-04 | Cambiar el mapeo de «mensualidad» a una categoría nueva de ingreso y luego registrar un pago en Caja: el ingreso del libro usa **la categoría nueva** |
| FIN-CAT-05 | El selector del mapeo solo ofrece categorías de ingreso activas |
| FIN-CAT-06 | Renombrar una categoría actualiza su nombre en los movimientos del libro |
| FIN-CAT-07 | Con una cuenta no superadmin no aparecen «Nueva categoría», lápices ni interruptores, y el mapeo está deshabilitado |

---

## 5. Informes

### Flujo
1. Elegís el **ejercicio** (año). Cuatro indicadores resumen el año: ingresos, egresos, resultado neto y saldo disponible hoy.
2. Cuatro pestañas: **Resumen mensual** (gráfico + tabla), **Resumen trimestral**, **Gastos por categoría** y **Recaudación por concepto**.

### Reglas
- Todo sale de los movimientos **registrados** (los anulados no cuentan).
- El gráfico tiene una **tabla equivalente** debajo con los mismos datos (alternativa accesible).
- En el trimestral, un trimestre todavía abierto muestra «Sin cierre»; uno cerrado compara el saldo calculado con el registrado en el corte de fin de trimestre.

### Escenario local a preparar (2026)
Ingresos **L 5,130.00** · Egresos **L 6,422.50** · Neto **−L 1,292.50** · 10 meses en la tabla.
Trimestral: **T2** con diferencia de **L 25.00** y **T4** «Sin cierre».
Gastos por categoría: Salarios **L 2,700.00**, Energía eléctrica **L 2,307.50**, Reparaciones y materiales **L 770.00**, Cloro y químicos **L 645.00**.
Recaudación: Mensualidad **L 5,130.00**.

### Criterios de aceptación
| ID | Criterio |
|---|---|
| FIN-INF-01 | Los indicadores 2026 coinciden; «Total» de la tabla mensual = ingresos y egresos de los indicadores |
| FIN-INF-02 | **Relación obligatoria:** ingresos del informe = ingresos del Libro; egresos = egresos del Libro; recaudación por concepto = ingresos del Libro |
| FIN-INF-03 | Registrar un gasto nuevo y volver a Informes actualiza egresos y el gasto de su categoría |
| FIN-INF-04 | Anular un gasto lo quita de los informes |
| FIN-INF-05 | Cambiar el ejercicio a un año sin movimientos muestra «No hay movimientos en …» sin errores |
| FIN-INF-06 | El gráfico tiene descripción accesible y su tabla muestra los mismos números |
| FIN-INF-07 | «Parte del gasto» suma aproximadamente 100 % (hasta ±0.2 por el redondeo a un decimal) |

---

## Pruebas de integración dentro del módulo
Ver [flujos entre módulos](flujos-entre-modulos.md): F1 (ciclo mensual hasta los informes), F5 (gasto y conciliación) y F7 (anulación de un pago).
