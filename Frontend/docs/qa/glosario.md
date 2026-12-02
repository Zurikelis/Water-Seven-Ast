<!-- Actualización 2026-11-16: integración API. Códigos/importes de ejemplos requieren preparación local; no existe demostración en memoria ni reinicio por F5. -->
# Glosario

Términos del dominio y de la interfaz, tal como aparecen en las pantallas.

## Personas y propiedades

| Término | Significado |
|---|---|
| **Junta** | La junta de agua. Todo dato pertenece a una junta; al cambiar de junta se ven datos distintos |
| **Abonado** | Persona que recibe el servicio. Puede tener varias conexiones |
| **Conexión** | Propiedad conectada al servicio, con un **código** (por ejemplo `A0009`). Es lo que se cobra |
| **Estado de la conexión** | **Solicitada** (aún sin conectar) · **Activa** · **Suspendida** (cortada por mora) · **Cancelada** |
| **Sector / Calle** | División de la junta; una calle pertenece a un sector. Se usan en interrupciones, mantenimientos y filtros |

## Cobros

| Término | Significado |
|---|---|
| **Cargo** | Lo que una conexión debe. Tipos: **mensualidad**, **pegue** (derecho de conexión nueva), **reconexión** y **multa** |
| **Mensualidad** | Cargo mensual por el servicio; lleva un **período** (primer día del mes) |
| **Período** | El mes que cubre una mensualidad (por ejemplo «nov 2026») |
| **Monto / Saldo** | Monto: lo que se fijó al emitir el cargo. Saldo: lo que **todavía falta** (monto menos lo pagado) |
| **Estado del cargo** | **Pendiente** (nada pagado) · **Parcial** (algo pagado) · **Pagado** · **Anulado** |
| **Vencido** | Un cargo con saldo cuya fecha de vencimiento ya pasó |
| **Emisión masiva** | Generar de una vez la mensualidad de un período para todas las conexiones activas |
| **Cargo anticipado** | Mensualidad de un mes futuro que se genera antes de tiempo (1 a 24 meses) |
| **Pago / Recibo** | El pago registrado en Caja y su comprobante, con número consecutivo por **serie** (`SIS-000051`) |
| **Aplicación** | La parte de un pago que cubre un cargo. Un pago se **aplica del cargo más antiguo al más nuevo** |
| **Pago anticipado** | Pago que sobra y se usa para cubrir mensualidades futuras |
| **Método de pago** | Efectivo · transferencia · depósito · cheque |
| **Referencia del comprobante** | Número del depósito, transferencia o cheque; obligatoria si no es efectivo |
| **Verificación** | Comprobación de que un depósito o transferencia es real: **No requerida** (efectivo) · **Pendiente** · **Verificado** · **Rechazado** |
| **Anular** | Dejar sin efecto un cargo, pago o gasto **con motivo**, sin borrarlo (queda el historial) |
| **Mora / Moroso** | Deuda vencida / conexión con deuda vencida |
| **Meses adeudados** | Cantidad de **períodos distintos** de mensualidades vencidas con saldo |
| **Umbral de meses** | Meses de mora desde los que la junta suspende (3 por defecto) |
| **Candidata a suspensión** | Conexión **activa** que alcanzó el umbral de meses |
| **Forzar la suspensión** | Suspender una conexión que **no** llegó al umbral, por decisión expresa |
| **Reconexión** | Volver a conectar una conexión suspendida; tiene un **cargo de reconexión** que debe estar pagado |

## Tarifas

| Término | Significado |
|---|---|
| **Tipo de tarifa** | General · Tercera edad · Cisterna · Cisterna tercera edad |
| **Tarifa vigente** | El monto mensual de un tipo de tarifa que rige hoy |
| **Tercera edad** | Persona abonada con la edad mínima que fija la junta (60 por defecto), según su fecha de nacimiento |
| **Cisterna** | Propiedad con cisterna, que puede tener una tarifa propia |
| **Excepción de tarifa** | Tarifa que se fija a una conexión concreta y prevalece sobre la regla general |
| **Proyección mensual** | Lo que se cobraría en un mes si todas las conexiones activas pagan su mensualidad |

## Finanzas

| Término | Significado |
|---|---|
| **Cuenta / Caja** | Dónde está el dinero: cuenta de **ahorro** o **corriente** en un banco, o **caja** (efectivo) |
| **Saldo inicial** | Con cuánto arranca una cuenta en el libro |
| **Libro de movimientos** | Registro de todas las entradas (**ingresos**) y salidas (**egresos**) de dinero |
| **Ingreso / Egreso / Gasto** | Entrada de dinero (nace de un pago) / salida de dinero / egreso que se registra a mano |
| **Saldo en libros (calculado)** | Saldo inicial + ingresos − egresos registrados. **No se teclea: se calcula** |
| **Saldo de corte (registrado)** | El saldo **real** de una cuenta en una fecha, tomado del extracto del banco o del arqueo de la caja |
| **Conciliación** | Comparar el saldo registrado con el calculado. **Diferencia** = registrado − calculado; cero es «Conciliado» |
| **Categoría financiera** | Rubro contable de un ingreso o gasto (por ejemplo «Salarios») |
| **Mapeo** | Regla que dice en qué **categoría de ingreso** se anota lo cobrado por cada tipo de cargo |
| **Global** | Que aplica a **todas las juntas** (categorías y mapeo); solo el superadmin lo cambia |
| **Ejercicio** | El año que cubre un informe |

## Servicio

| Término | Significado |
|---|---|
| **Interrupción** | Corte del agua en una calle. **Programada** (avisada con tiempo) o **imprevista** (una falla) |
| **En curso / Programada / Finalizada** | Situación deducida de las fechas: ya empezó y no terminó / empieza más adelante / ya terminó |
| **Mantenimiento** | Trabajo sobre la red: **preventivo** (evita fallas) o **correctivo** (repara una falla) |
| **Calendario de turnos** | Horario de distribución del agua por sector (pantalla que ya existía) |

## Interfaz

| Término | Significado |
|---|---|
| **Escenario local a preparar** | Datos sintéticos preparados en la API/PGlite para verificar un caso. Se persisten localmente; no se inyectan desde el navegador |
| **Drawer** | Panel lateral que se abre sobre la pantalla para ver un detalle, crear o editar |
| **Permiso** | Lo que una cuenta puede hacer (por ejemplo `cobros.ver`, `cobros.editar`). Sin el permiso, la opción **no aparece** |
| **Superadmin** | Cuenta con acceso a todo, incluida la edición de categorías y mapeo (globales) |
