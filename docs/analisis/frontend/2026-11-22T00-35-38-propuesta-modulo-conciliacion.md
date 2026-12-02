# Propuesta de diseño: módulo Conciliación (con datos de ejemplo)

- Fecha y hora (ISO completo): 2026-11-22T00:35:38-06:00
- Área: Frontend (propuesta; sin Backend ni base de datos)
- Origen: informe del DBA `2026-11-21-informe-dba-conciliacion-tablas-026.md` y petición del responsable
- Estado: **propuesta con datos inventados.** Las pantallas existen en la rama de trabajo para verlas y recorrerlas; nada se guarda y no hay API. Falta recibir los datos reales y las decisiones de la sección 7.

## 1. Idea general

Hoy la conciliación vive como un botón dentro de Cuentas. Con el informe del DBA (dos tablas: cabecera y detalle, reporte tipo «auxiliar de bancos») la conciliación pasa a ser un **módulo propio** dentro de Finanzas, con tres partes y solo tres:

| Parte | Para qué sirve | Quién la usa |
| --- | --- | --- |
| **Historial** (detalles) | Ver todas las conciliaciones ya generadas y abrir cualquiera para ver su reporte | Tesorero, directiva, auditoría |
| **Nueva conciliación** (asistente) | Generar la conciliación de un mes con un paso a paso | Tesorero |
| **Reportes** | Entender la salud financiera de la junta a partir de las conciliaciones | Directiva y tesorero |

Idea clave del DBA que ordena todo: **la conciliación es una fotografía** de un periodo. No se anula ni se edita: si algo cambia, se vuelve a generar y la anterior queda «reemplazada». Por eso el historial conserva todas y marca cuál es la vigente.

Dónde está: menú Finanzas › **Conciliación** (`/finanzas/conciliacion`), con el asistente en `/finanzas/conciliacion/nueva` (permiso `finanzas.editar`) y el detalle en `/finanzas/conciliacion/:id`. Consultar usa `finanzas.ver`, igual que propone el DBA. El botón de conciliación de Cuentas y la pantalla «Cierre de cuentas» (saldos de corte) quedarían absorbidos por este módulo cuando exista la función real; se retiran en ese momento, no antes.

## 2. Historial

- Franja de cuatro cifras: último cierre, meses conciliados (sin huecos), diferencias acumuladas y conciliaciones por revisar.
- Tabla: periodo, cuentas, Debe, Haber, saldo final, diferencia, estado y quién la generó.
- Tres estados, todos calculables sin columnas nuevas: **Vigente** (la última del periodo), **Reemplazada** (hay otra más nueva del mismo periodo) y **Desactualizada** (después de generarla se anuló o cambió un movimiento de su periodo).
- El detalle muestra el reporte exacto del DBA: **Banco, Cuenta, Fecha, Concepto, Debe, Haber, Saldo**, el saldo inicial de cada cuenta en Debe, un subtotal por cuenta y los totales; se puede filtrar por cuenta, exportar a Excel (CSV) e imprimir. Arriba, el resumen (saldo inicial, ingresos, egresos, saldo final) y una tabla «saldo del libro contra saldo real» por cuenta.

## 3. Asistente «Nueva conciliación» (6 pasos)

Un objetivo por paso; solo se avanza si el paso está en orden; se puede volver atrás sin perder lo hecho; el número de paso y su nombre siempre se ven.

| Paso | Qué se hace | Qué lo bloquea |
| --- | --- | --- |
| 1. Periodo y cuentas | Elegir mes (el mes en curso se concilia «hasta hoy», como cierre parcial) y cuentas. Comprueba que el periodo empieza justo después de la conciliación anterior | Ninguna cuenta elegida |
| 2. Saldos iniciales | Ver que el saldo inicial de cada cuenta es igual al saldo final de la conciliación anterior (arrastre) | Una ruptura de arrastre obliga a revisar el mes anterior |
| 3. Pagos por verificar | Mostrar los pagos del periodo sin verificar (no cuentan). Opciones: ir a verificarlos o dejarlos fuera a sabiendas | No decidir qué hacer con ellos |
| 4. Movimientos del periodo | Resumen por cuenta y lista de lo que no se puede conciliar: sin categoría, gasto en categoría de ingreso; lo anulado se excluye solo | Movimientos sin corregir |
| 5. Saldo real | Escribir lo que dice el extracto o el arqueo; el sistema calcula la diferencia por cuenta | Falta un saldo. Una diferencia **no bloquea**, pero se advierte |
| 6. Revisar y conciliar | Totales (Debe, Haber, saldo final, diferencia) y «qué pasará al conciliar» | — |

## 4. Reportes (análisis financiero real, en lenguaje sencillo)

Todo sale de las conciliaciones vigentes; cada bloque dice en una frase para qué sirve:

1. **Resumen del año:** ingresos, egresos, cuánto quedó a favor y cuánto dinero hay disponible.
2. **Cuánto entra y cuánto sale cada mes:** barras de ingresos y egresos y, en otro eje, la línea del dinero al cierre.
3. **¿Se cobra lo que se emite?:** por mes, lo emitido, lo cobrado verificado, el porcentaje cobrado, lo pendiente de verificar y lo **por cobrar acumulado** (mora). Une cobros y caja.
4. **De dónde viene y a dónde va el dinero:** ingresos y egresos por destino contable (categoría), con su porcentaje.
5. **Indicadores clave:** *margen del año* (resultado ÷ ingresos), *meses de gasto cubiertos* (dinero disponible ÷ egreso mensual promedio), *recaudación del año* (cobrado ÷ emitido) y *mayor gasto* (categoría con más peso). Son las cuatro preguntas que se hace una directiva: ¿sobra?, ¿cuánto aguantamos?, ¿se cobra?, ¿en qué se va?
6. **Cuentas al cierre:** saldo del libro contra saldo real y diferencia, cuenta por cuenta.

## 5. Cómo se afectan cuentas, cobros y conciliaciones con cada cierre

Es una propuesta de reglas; lo que dice «a decidir» necesita su visto bueno (sección 7).

### 5.1 Cuentas

- **Arrastre:** el saldo final de cada cuenta al cerrar es el saldo inicial del periodo siguiente. Es la regla que une todos los meses; si no coincide, el asistente se detiene en el paso 2.
- **Saldo real y diferencia:** cada cierre guarda, por cuenta, la diferencia entre el libro y el dinero real. Una diferencia no cambia el saldo del libro; queda registrada y a la vista hasta que se explique con un movimiento (por ejemplo, una comisión bancaria no registrada).
- **Cuentas inactivas** con saldo distinto de cero se muestran como alerta, no se omiten en silencio.
- **Movimientos con fecha dentro de un periodo ya cerrado** (a decidir): bloquearlos, o permitirlos y marcar la conciliación como «desactualizada». El DBA indica que la fotografía no cambia aunque se anule algo después, por lo que se propone **permitir y avisar**.

### 5.2 Cobros

- **Solo cuentan los pagos verificados** (y los que no requieren verificación). Anulados, rechazados y pendientes quedan fuera.
- **Pagos pendientes al cierre:** no suman en ese periodo; entran en la conciliación en que se verifiquen (su fecha de ingreso pasa a ser la del periodo donde se contabilizan) o, si el responsable lo prefiere, el cierre exige resolverlos antes (a decidir). El asistente lo hace visible en el paso 3.
- **Cargos, mensualidades y mora no cambian** al conciliar: la conciliación es de dinero, no de facturación. La relación se ve en el reporte «¿Se cobra lo que se emite?».
- **Anular un pago de un periodo cerrado:** se propone que la reversa tenga la fecha de la anulación y caiga en el periodo abierto, para no reescribir el cierre. La conciliación afectada se marca «desactualizada».
- **Cuadre cobros contra caja:** ingresos por cobros conciliados = pagos verificados del periodo (por el destino contable de cada tipo de cargo). Una diferencia indica un pago sin su movimiento o al revés.

### 5.3 Conciliaciones

- **Historial inmutable:** se agregan, no se editan ni se anulan. Una nueva del mismo periodo deja a la anterior «reemplazada».
- **Continuidad:** no puede haber huecos ni traslapes entre periodos de una misma cuenta; el asistente lo valida en los pasos 1 y 2.
- **Desactualizada:** se detecta al ver que existen cambios en el libro posteriores a la fecha de generación, dentro del periodo.
- **Cierre parcial:** conciliar el mes en curso «hasta hoy» es válido; el siguiente periodo empieza al día siguiente.

### 5.4 Tabla resumen del efecto de un cierre

| Elemento | Qué cambia al conciliar | Qué no cambia |
| --- | --- | --- |
| Saldo de la cuenta | Su saldo final queda fijado como saldo inicial del siguiente periodo | El saldo del libro (no se ajusta por la diferencia) |
| Diferencia con el saldo real | Se registra y se muestra | No se corrige sola |
| Pagos verificados | Se cuentan como ingreso del periodo | Su estado y su recibo |
| Pagos pendientes | Quedan fuera del periodo | Siguen pendientes y entrarán al verificarse |
| Cargos y mora | Nada | Todo |
| Conciliación anterior del mismo periodo | Pasa a «reemplazada» | Se conserva en el historial |
| Movimientos posteriores en el periodo | Marcan la conciliación «desactualizada» | La fotografía guardada |

## 6. Qué hay hecho y qué no

Hecho (solo Frontend, con datos de ejemplo coherentes entre sí: el historial, el detalle, los reportes y el asistente salen de los mismos movimientos): menú, historial, detalle con exportación CSV e impresión, asistente de seis pasos, reportes y sus textos. Pendiente para conectar: una **capa de datos** que reemplace `lib/conciliacion-mock.ts` por la API cuando Backend publique la función.

Lo que Backend necesitaría exponer (para cuando lleguen los datos y la función): crear una conciliación (periodo, cuentas, saldos reales), listar el historial con su estado, leer cabecera y detalle ordenados por línea, y los datos de apoyo del asistente (pagos por verificar y movimientos con problema por periodo). El estado «vigente / reemplazada / desactualizada» y el saldo real por cierre **no están en las tablas del DBA** (026): hay que decidir si se calculan en la API o se agregan columnas con otro script.

## 7. Decisiones que necesito de ti o del equipo

1. ¿Los movimientos con fecha en un periodo cerrado se bloquean, o se permiten y se marca la conciliación como desactualizada (propuesto)?
2. ¿Un pago pendiente de verificar bloquea el cierre o se deja fuera con aviso (propuesto)?
3. ¿Se permite el cierre parcial del mes en curso?
4. ¿Dónde se guarda el saldo real y la diferencia de cada cierre: reutilizando los saldos de corte actuales o con columnas nuevas en la cabecera?
5. Pendiente del DBA: qué hace la función si un gasto aparece en una categoría de ingreso (detenerse con error o forzarlo a Haber). El asistente hoy lo trata como un error que se corrige antes de conciliar.
6. Lo que estaba en el botón de Cuentas y en «Cierre de cuentas»: confirmar que se absorben en este módulo.

## 8. Qué datos conviene adjuntar

Para pasar de ejemplo a datos reales y comprobar las reglas: el catálogo de cuentas (bancos, números, cajas), los saldos iniciales del año, los movimientos de al menos dos meses, los pagos con su estado de verificación, las categorías con su tipo y el mapeo cargo→categoría, y un extracto o arqueo real de un cierre para probar la diferencia.
