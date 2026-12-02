# Plan de acción (Frontend): informe de QA del 23 de noviembre de 2026

- Fecha y hora (ISO completo): 2026-11-24T04:38:51-06:00
- Área: Frontend
- Fuente: `Informe_QA_Water_Seven_23_de_Noviembre_2026.pdf` (73 casos, 8 fallidos, 10 defectos DEF-007 a DEF-016, 16 mejoras M-19 a M-34)
- Pidió: responsable del proyecto
- Estado: **propuesta, sin ejecutar**. Nada se implementa hasta que se apruebe (RULES §3.2).

## 1. Resumen

Se verificó cada hallazgo contra el código actual (24 de noviembre). Resultado:

| Situación | Hallazgos |
|---|---|
| **Ya resueltos en Frontend** (solo falta reprueba de QA) | DEF-008, M-19, M-20, M-33, M-34 |
| **Se resuelven solo con Frontend** | DEF-007, DEF-010, DEF-014, DEF-015, DEF-016, M-21 a M-27, M-29 a M-32 |
| **Frontend ayuda, pero la solución definitiva es de otro carril** | DEF-009, DEF-011, DEF-012, DEF-013, SUS-02, M-28 |

Orden recomendado: integridad de datos en Finanzas, catálogos, asistente de conciliación, reportes, recibo y tarifa, y por último el backlog de experiencia de usuario. Es el mismo orden del informe (sección 06), ajustado a lo que ya está hecho.

Todo cambio de interfaz sigue `Frontend/CLAUDE.md` (solo shadcn, colores semánticos), RULES §8 (accesibilidad, estados completos) y neutro/tuteo en los textos.

## 2. Estado real de cada hallazgo hoy

### Ya resueltos (falta reprueba)

- **DEF-008 · el saldo real acepta texto y muestra «Cuadra».** El 24/11 el paso «Saldo real» marca el error junto al campo y la diferencia queda en «—» mientras el valor sea inválido (`pages/conciliacion-nueva.tsx`). Cubierto por la prueba «saldo real inválido se marca en su propia fila». *Acción: QA repite CON-10.*
- **M-20 · aviso «Listo» sin guardar.** La conciliación ya usa la API real y avisa «Conciliación generada» solo tras persistir. El texto de «datos de ejemplo» ya no existe. *Acción: cerrar la propuesta como obsoleta.*
- **M-19 · aviso de solicitudes pendientes.** Implementada (insignia con contador y aviso en vivo, consulta cada 30 s).
- **M-33 · el sello tapa el «00» del total.** Desde el 24/11 el sello va a la izquierda, sobre «Son…» y el estado, y nunca sobre el recuadro del total (decisión del responsable, con captura). *Observación: QA propuso «bajo el total»; el responsable eligió otra zona. QA debe repetir REC-01 con el criterio «el sello no cubre el monto».*
- **M-34 · selector de junta plano en Roles y permisos.** El selector ya no existe: Roles y permisos vive dentro de cada junta. *Acción: revisar si queda otro selector de juntas plano (ver tarea 6.7).*

### Pendientes en Frontend

| ID | Hallazgo | Causa en el código |
|---|---|---|
| DEF-007 | Números de cuenta completos en el asistente | `pages/conciliacion-nueva.tsx` arma `nombreCuenta` con `alias ?? numeroCuenta`, y la previa devuelve `cuenta` = número o alias sin máscara; `cuentaTexto` lo imprime tal cual. |
| DEF-010 | Número de cuenta acepta letras | `components/finanzas/cuenta-drawer.tsx` no valida el formato del número. |
| DEF-016 | Tarifa por conexión muestra `TT_…` | `pages/tarifas-conexiones.tsx` pinta `c.tarifa` y `t.tarifa` (cadenas del servidor, en este caso el código). Conexiones sí resuelve el nombre con `tipoTarifaNombre`. |
| DEF-014 | Reporte En mora horizontal con todos los campos se corta | La hoja de impresión no ajusta el ancho de la tabla al papel (1097 px en 742 px). |
| DEF-015 | CSV agrupado repite la columna Sector | `lib/reportes/abonados.ts`: al agrupar se añade la columna de grupo y sigue la columna «Sector» elegida. Mismo error que ya se corrigió en el reporte de Conexiones. |
| M-21 a M-27, M-29 a M-32 | Ver sección 5 | |

### Frontend ayuda, el resto es de otro carril

| ID | Qué puede hacer Frontend | Qué falta y de quién |
|---|---|---|
| DEF-009 (nombres de cuenta repetidos) | Comprobar antes de enviar contra las cuentas cargadas y mostrar el error junto al nombre. Distinguir cuentas iguales con tipo y últimos 4 (M-27). | **Backend/DBA**: unicidad por junta, sin distinguir mayúsculas ni acentos. Sin eso, la regla se salta con otro cliente o dos envíos simultáneos. |
| DEF-011 (gasto mayor al saldo de una caja) | Advertir o bloquear junto al monto, usando `saldoCalculado` de la cuenta. | **Backend**: la regla de negocio definitiva y su mensaje. **Decisión del responsable**: bloquear o pedir confirmación (sección 6). |
| DEF-012 (cierre lista cuentas creadas después del corte) | Nada fiable: `cuentaSchema` y la fila de conciliación no traen la fecha de creación. | **Backend/DBA**: devolver la fecha de creación o excluir esas cuentas del corte. Luego Frontend las oculta o las muestra con L 0.00. |
| DEF-013 (sector repetido con otras mayúsculas) | Comprobar contra la lista de sectores y mostrar el error junto al nombre. | **Backend/DBA**: índice único normalizado y mensaje 409. |
| SUS-02 (la bitácora no guarda el motivo de la suspensión forzada) | Mostrar el motivo en el detalle de bitácora cuando llegue en `detalle`. | **Backend/DBA**: guardar el motivo (sin datos personales, como indica SPEC §I.bitacora). QA debe abrir un DEF propio para este caso. |
| M-28 (corregir o anular un saldo registrado) | Hacer clicable la fila ya registrada y abrir un detalle de solo lectura. | **Decisión del responsable** y Backend: hoy el cierre es permanente a propósito (V59, modal de peligro del 24/11). Corregirlo exige una regla nueva. |

## 3. Solicitudes de traspaso por preparar (no se crean sin aprobación)

Cada una iría a `docs/solicitudes/<área>/` con su fila en `docs/solicitudes/INDICE.md`.

1. **Backend/DBA · unicidad de nombres.** Cuenta (por junta) y sector (por junta), sin distinguir mayúsculas ni acentos; Zod del número de cuenta solo con dígitos. (DEF-009, DEF-010, DEF-013)
2. **Backend · gasto de caja.** Regla y mensaje cuando un gasto supera el saldo de una caja. (DEF-011)
3. **Backend/DBA · fecha de creación de la cuenta** en `saldos-bancarios/conciliacion` o exclusión de cuentas posteriores al corte. (DEF-012)
4. **Backend/DBA · bitácora de suspensión forzada** con el motivo en `detalle`. (SUS-02)
5. **Backend · corrección de saldo de corte (M-28).** Solo si el responsable decide permitirla.

Mientras no se atiendan, las tareas de Frontend que dependen de ellas se marcan como bloqueadas en la bitácora (RULES §5).

## 4. Plan por fases

Convención: **S** = cambio pequeño y local, **M** = varios archivos o pruebas nuevas, **L** = diseño más pruebas amplias. Cada fase termina con `tsc`, `oxlint`, pruebas E2E del módulo, entrada en bitácora y nombre de commit.

### Fase 1 · Integridad de datos en Finanzas (DEF-009, DEF-010, DEF-011, M-25, M-27)

| # | Tarea | Archivos | Tamaño |
|---|---|---|---|
| 1.1 | **Número de cuenta solo dígitos** (DEF-010): `inputMode="numeric"`, validación `^\d+$` con mensaje junto al campo («Escribe solo números, sin espacios ni guiones») y el botón deshabilitado hasta corregir. | `components/finanzas/cuenta-drawer.tsx` | S |
| 1.2 | **Nombre de cuenta repetido** (DEF-009): comparar el nombre normalizado (recortado, sin mayúsculas ni acentos) contra todas las cuentas de la junta, activas e inactivas, y mostrar «Ya existe una cuenta con ese nombre» junto al campo. Al editar se excluye la propia cuenta. | `cuenta-drawer.tsx`, `hooks/use-finanzas.ts` | S |
| 1.3 | **Distinguir cuentas iguales** (M-27): helper único `etiquetaCuenta(c)` = nombre + tipo + «•••• últimos 4». Se usa en Cierre de cuentas (columna y selector), registrar gasto, registrar saldo y conciliación. En Cierre de cuentas el tipo y el número salen de cruzar la fila con `useCuentas` por `cuentaId` (la respuesta del corte solo trae alias). | nuevo `lib/finanzas-cuentas.ts`; `pages/finanzas-saldos.tsx`, `saldo-categoria-drawers.tsx`, `gasto-drawer.tsx` | M |
| 1.4 | **Gasto mayor al saldo de la caja** (DEF-011): con la cuenta elegida y el monto escrito, comparar en centavos (BigInt) con `saldoCalculado`. Para caja, mostrar junto al monto «El efectivo no alcanza: la caja tiene L X.XX» y bloquear o pedir confirmación según la decisión D1. Para cuentas bancarias, solo advertencia (admiten sobregiro). | `gasto-drawer.tsx` | M |
| 1.5 | **Mensajes junto a cada campo inválido** (M-25): monto ≤ 0 o con texto, banco y número obligatorios en cuentas bancarias, tarifa y fecha. Mismo estilo que «La fecha no puede ser futura.». Hecho ya en Registrar saldo (24/11); falta Nueva cuenta, Registrar gasto y Nueva tarifa. | `cuenta-drawer.tsx`, `gasto-drawer.tsx`, `catalogo-drawers.tsx` (tarifa) | M |

Criterios de aceptación: letras en el número de cuenta, un nombre repetido y un gasto de caja mayor al saldo se rechazan con mensaje pegado al campo; dos cuentas con el mismo nombre se distinguen por tipo y últimos 4. Pruebas E2E: CUE-04, CUE-05, MOV-02 y los mensajes de M-25.

### Fase 2 · Catálogos (DEF-013, M-26, M-29)

| # | Tarea | Archivos | Tamaño |
|---|---|---|---|
| 2.1 | **Sector repetido** (DEF-013): comparación normalizada contra la lista de sectores de la junta y mensaje «Ya existe un sector con ese nombre en la junta» junto al campo. Aplicarlo a Calles (por sector) y Tipos de tarifa solo si el responsable lo confirma (D3). | `components/catalogo-drawers.tsx` | S |
| 2.2 | **Aviso distinto al crear y al editar** (M-26): «Sector creado», «Calle creada», «Tipo creado»… y «Cambios guardados» solo al editar. | `pages/catalogos.tsx` (función `saved`) y páginas de calles, tipos y tarifas | S |
| 2.3 | **Acciones del ⋮ según el estado de la tarifa** (M-29): «Cancelar tarifa» solo en la vigente; en las cerradas, solo «Corregir tarifa» o ninguna. Pendiente confirmar con Backend qué hace «Cancelar» sobre una cerrada (D4). | tabla de tarifas | S |

Criterios: CAT-02 pasa con «brisas» frente a «Brisas»; el aviso dice «creado» o «guardado» según el caso. Nota: la regla definitiva (índice único) es de Backend/DBA (solicitud 1).

### Fase 3 · Asistente de conciliación (DEF-007, DEF-008, M-20)

| # | Tarea | Archivos | Tamaño |
|---|---|---|---|
| 3.1 | **Enmascarar cuentas en todos los pasos y vistas** (DEF-007): helper `cuentaEnmascarada(texto)` que reemplaza toda secuencia de 6 o más dígitos por «•••• últimos 4». Se aplica en `nombreCuenta`, `cuentaTexto`, la tabla de saldos iniciales, movimientos, saldo real, el modal de confirmación, el detalle y el historial. | `lib/conciliaciones.ts`, `pages/conciliacion-nueva.tsx`, `conciliacion-detalle.tsx`, `conciliacion.tsx`, `components/conciliacion/*` | M |
| 3.2 | **Barrido del módulo**: buscar cualquier otro lugar que muestre `numeroCuenta` completo (`finanzas-cuentas.tsx` ya enmascara; revisar informes y reportes). | búsqueda en `src/` | S |
| 3.3 | **Reprueba**: DEF-008 y M-20 ya están resueltos; solo se adjuntan capturas (DEF-007 y DEF-008 no tenían). | QA | — |

Criterio: ningún paso del asistente ni de las vistas de conciliación muestra más de 4 dígitos de un número de cuenta. Prueba E2E con una cuenta de 11 dígitos y un `expect` que busque la cadena completa en todo el recorrido. Opcional (Backend): enmascarar también en la respuesta de la previa; defensa en profundidad.

### Fase 4 · Reportes, impresión y exportación (DEF-014, DEF-015, M-24, M-30)

| # | Tarea | Archivos | Tamaño |
|---|---|---|---|
| 4.1 | **Tabla ajustada al papel** (DEF-014): en la hoja de impresión, la tabla ocupa el 100 % del ancho útil, con `table-layout` fijo, celdas que parten líneas y tamaño de letra proporcional al número de columnas, con un mínimo legible. Se mide la tabla contra su contenedor para que nunca desborde. Es común a todos los reportes, no solo En mora. | `components/reportes/hoja-reporte.tsx` y estilos de impresión en `index.css` | L |
| 4.2 | **Una sola columna Sector en el CSV agrupado** (DEF-015): al agrupar por sector se omite la columna «Sector» de los campos (el grupo ya la aporta). Mismo arreglo que en el reporte de Conexiones. | `lib/reportes/abonados.ts` | S |
| 4.3 | **Cifra «Abonados» marcada por defecto** en En mora y A suspender, más la nota «Una fila por conexión» (M-24). Contar abonados distintos, no filas. | `lib/reportes/abonados.ts`, `components/reportes/reporte-abonados.tsx` | M |
| 4.4 | **Teléfono sin comilla en Excel** (M-30): exportar el teléfono completo sin el «+», o con el código de país en columna aparte, y mantener la neutralización de fórmulas en los demás textos. No se toca la protección contra inyección (REP-09). | `lib/reportes/abonados.ts`, utilidad de CSV | S |

Criterios: REP-13 imprime las 11 columnas sin cortar «Deuda total» ni «A suspender»; REP-14 exporta un solo «Sector». Prueba E2E: medir `scrollWidth` contra `clientWidth` de la tabla con `emulateMedia({ media: 'print' })` y revisar la cabecera del CSV. **Reprueba SUS-02 queda esperando a Backend.**

### Fase 5 · Recibo y tarifa por conexión (M-33, DEF-016)

| # | Tarea | Archivos | Tamaño |
|---|---|---|---|
| 5.1 | **Nombre de la tarifa, no su código** (DEF-016): en la tabla, el resumen tarifario y la ficha, mostrar el nombre del tipo de tarifa. La lista trae `tipoTarifaId`: se resuelve contra el catálogo de tipos (`CatalogosProvider`). El resumen agrupa por la cadena que manda el servidor, así que se agrupa por `tipoTarifaId` si está disponible. Con respaldo al texto del servidor. Verificar con los datos de QA-T2-Junta A (si la causa es que el servidor manda `codigo`, se confirma ahí). | `pages/tarifas-conexiones.tsx`, `components/tarifas/tarifa-conexion-drawer.tsx` | M |
| 5.2 | **Reprueba del sello** (M-33): verificar REC-01 con montos de 1, 2 y 6 dígitos, con y sin sello y en la imagen descargada. | QA | — |

Criterio: TAB-05 muestra «QA-T2-General», igual que en Conexiones, en tabla, resumen y ficha.

### Fase 6 · Backlog de experiencia de usuario (M-21 a M-24, M-28, M-31, M-32, M-34)

| # | Tarea | Archivos | Tamaño |
|---|---|---|---|
| 6.1 | **El ⋮ solo con acciones secundarias** (M-21): quitar la opción que repite el clic (Registrar saldo, Corregir tarifa, Editar, Ver movimientos) en Cierre de cuentas, Cuentas, Tarifas, Sectores, Calles y Tipos. Si una fila se queda sin acciones, no se pinta el ⋮. | páginas indicadas | M |
| 6.2 | **Caja abre el cobro directo** (M-22): con `?q=` que coincide con una sola conexión, abrir su drawer de cobro; con varias, el comportamiento actual. | `pages/cobros-caja.tsx` | M |
| 6.3 | **Volver a la ficha tras cobrar** (M-23): enlace «Volver a la ficha de la conexión X» en el aviso de éxito o en el recibo, con el saldo actualizado. | `pages/cobros-caja.tsx`, `components/cobros/recibo-drawer.tsx` | M |
| 6.4 | **Foco visible en filas** (M-31): anillo interior de 2 px en el color primario en `filaClicable`, para todas las tablas a la vez. Contraste AA. | `lib/fila-clicable.ts` | S |
| 6.5 | **Lectores de pantalla** (M-32): «Acciones del recibo…» y «Acciones del cargo…»: resolver en `AccionesFila` convirtiendo «de el» en «del», para cubrir todas las tablas con una sola corrección. Hay que ajustar los selectores E2E que usan «Acciones de el…». | `components/acciones-fila.tsx` | S |
| 6.6 | **Fila ya registrada en Cierre de cuentas** (M-28, parte Frontend): hacerla clicable y abrir un panel de solo lectura (cuenta, fecha, saldo, diferencia). No habilita corregir: eso depende de D2. | `pages/finanzas-saldos.tsx` | M |
| 6.7 | **Selectores de junta planos** (M-34): buscar otras pantallas con un `Select` de juntas sin buscador y reutilizar el selector con búsqueda del menú lateral. | búsqueda en `src/` | S |

### Fase 7 · Reprueba y cierre documental (QA, no Frontend)

- Repetir los 8 casos fallidos: CUE-04, CUE-05, MOV-02, CIE-04, CAT-02, REP-13, REP-14, SUS-02. Más REC-01, TAB-05, CON-10 y CON-11 (con las capturas pendientes).
- Anotar el ID de defecto en cada caso fallido y abrir un DEF propio para la bitácora de SUS-02.
- Recalcular el Resumen de Ejecución sobre las 73 filas.
- Frontend entrega por fase: bitácora, pruebas E2E que ya fallaban en rojo y pasan en verde, y capturas.

## 5. Mapa hallazgo → fase

| Hallazgo | Fase / tarea | Carril principal |
|---|---|---|
| DEF-007 | 3.1 | Frontend |
| DEF-008 | 3.3 (ya resuelto) | Frontend |
| DEF-009 | 1.2 + solicitud 1 | Frontend + Backend/DBA |
| DEF-010 | 1.1 + solicitud 1 (Zod) | Frontend + Backend |
| DEF-011 | 1.4 + solicitud 2 | Frontend + Backend |
| DEF-012 | solicitud 3 (sin tarea Frontend por ahora) | Backend/DBA |
| DEF-013 | 2.1 + solicitud 1 | Frontend + Backend/DBA |
| DEF-014 | 4.1 | Frontend |
| DEF-015 | 4.2 | Frontend |
| DEF-016 | 5.1 | Frontend |
| SUS-02 | solicitud 4 | Backend/DBA |
| M-19 | hecho | — |
| M-20 | obsoleta | — |
| M-21 | 6.1 | Frontend |
| M-22 | 6.2 | Frontend |
| M-23 | 6.3 | Frontend |
| M-24 | 4.3 | Frontend |
| M-25 | 1.5 (Registrar saldo ya hecho) | Frontend |
| M-26 | 2.2 | Frontend |
| M-27 | 1.3 | Frontend |
| M-28 | 6.6 + D2 + solicitud 5 | Frontend + Backend |
| M-29 | 2.3 + D4 | Frontend |
| M-30 | 4.4 | Frontend |
| M-31 | 6.4 | Frontend |
| M-32 | 6.5 | Frontend |
| M-33 | 5.2 (ya resuelto) | Frontend/QA |
| M-34 | 6.7 (en gran parte obsoleto) | Frontend |

## 6. Decisiones que necesito del responsable

- **D1 · Gasto mayor al saldo de una caja (DEF-011).** Recomiendo **bloquear** en la caja (el efectivo físico no puede ser negativo) y solo advertir en cuentas bancarias (admiten sobregiro). Alternativa: pedir confirmación con modal.
- **D2 · Corregir o anular un saldo de corte (M-28).** Hoy el cierre es permanente a propósito, con modal de peligro. QA pide un camino para corregir errores de captura. Recomiendo mantener el cierre permanente y, si hace falta corregir, hacerlo con una solicitud a Backend que cree un reemplazo con motivo (como en la conciliación), nunca editar en sitio.
- **D3 · Alcance de la regla de duplicados.** ¿Aplicamos la misma comprobación sin distinguir mayúsculas a Calles y Tipos de tarifa, o solo a Sectores como pidió QA?
- **D4 · «Cancelar tarifa» en una cerrada (M-29).** ¿Qué hace en el Backend? Mientras no se confirme, recomiendo ocultarla en las cerradas.
- **D5 · Teléfono en el CSV (M-30).** Recomiendo el teléfono sin «+» en la misma columna; la alternativa es una columna aparte de código de país.

## 7. Riesgos y notas

- **Impresión (4.1)** es la tarea más delicada: toca todos los reportes. Se prueba con impresión simulada en los 9 reportes y no se cambia la apariencia en pantalla.
- **Comprobaciones en el navegador** (nombres repetidos, gasto de caja) mejoran la experiencia pero no sustituyen la regla del servidor (RULES §6.2). Dejarlas sin la solicitud al Backend dejaría un hueco de integridad.
- **Pruebas E2E.** Cada fase añade o ajusta pruebas como excepción de carril QA, anotada en la bitácora. Hay que cambiar los selectores «Acciones de el …» en `dashboard.spec.ts` y `finanzas-morosos.spec.ts` cuando se haga 6.5.
- **Datos de QA.** DEF-016 y DEF-012 dependen de datos creados en las juntas de QA; se reproducirán en la base de pruebas local antes de cerrarlos.
- **Trazabilidad que no es de Frontend:** DEF-007 y DEF-008 citan casos (CON-10, CON-11) que no existen en la hoja de casos; TAB-05 figura aprobado con DEF-016 abierto; REP-13, REP-14 y SUS-02 no tienen su Bug ID. Es trabajo de QA.
