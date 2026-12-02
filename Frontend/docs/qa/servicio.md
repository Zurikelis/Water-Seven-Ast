<!-- Actualización 2026-11-16: integración API. Códigos/importes de ejemplos requieren preparación local; no existe demostración en memoria ni reinicio por F5. -->
# Módulo Servicio · Interrupciones y Mantenimientos

Registra lo que afecta el servicio de agua: **cortes por calle** (Interrupciones) y **trabajos sobre la red** (Mantenimientos).

> Los datos describen escenarios locales de prueba del **12-nov-2026**; las fechas de ejemplo son **relativas a hoy** (ver [Cómo probar §3](00-como-probar.md#3-los-datos-dependen-de-la-fecha)).

## Mapa de pantallas

| Pantalla | Ruta | Permisos | Para qué sirve | Diccionario de datos |
|---|---|---|---|---|
| **Interrupciones** | `/servicio/interrupciones` | `servicio.ver` · editar: `servicio.editar` | Registrar y seguir cortes del agua por calle | `interrupciones` |
| **Mantenimientos** | `/servicio/mantenimientos` | `servicio.ver` · editar: `servicio.editar` | Registrar trabajos preventivos y correctivos con su costo | `mantenimientos` |

El **Calendario de turnos** **ya existía** y no se modificó: sigue en el menú **Administración → Calendario** (las pruebas E2E dependen de ese enlace). **Fuera de alcance:** marcar el inicio y el fin reales de un turno (`sp_distribucion_iniciar` / `sp_distribucion_finalizar`) todavía no tiene pantalla.

**Quién lo usa:** el administrador y la persona encargada del servicio.

> **Nota de diseño:** el diseño de Interrupciones en el Figma solo trae el marco vacío; la pantalla se **diseñó a partir del diccionario de datos**. Mantenimientos tampoco tenía diseño. Es un buen candidato para recibir sugerencias de flujo (ver [mejoras de flujo](mejoras-de-flujo.md)).

---

## 1. Interrupciones

### Flujo
1. Entrás por **Servicio → Interrupciones**. Tres indicadores: **En curso**, **Programadas** y **Sin avisar**.
2. Filtrás por texto (motivo, calle o sector), **estado** (abiertas/finalizadas), **tipo** (programadas/imprevistas), **sector** y **rango de fechas** de inicio.
3. **Registrar interrupción** (drawer): calle, motivo, si es programada, inicio, fin (opcional), si se avisó a los abonados y el medio del aviso.
4. En una fila **«En curso»**, **Finalizar** cierra la interrupción con la hora actual en un clic. El lápiz edita cualquier dato.

### Reglas
- La **situación** se deduce de las fechas: **Finalizada** (tiene fin), **Programada** (sin fin y el inicio es futuro), **En curso** (sin fin y el inicio ya pasó).
- El **fin**, si se indica, debe ser **posterior al inicio**.
- El **sector** sale de la calle elegida.
- El **medio del aviso** solo se guarda si se marcó que se avisó; si no, queda vacío.
- Las horas se muestran y se capturan en la **hora de Honduras (UTC−6)**.
- No se borra nada: la tabla no tiene estado de anulación (pendiente de decisión del DBA).

### Escenario local a preparar
4 registros (fechas relativas a hoy): una **programada** futura (Calle El Mirador, sin avisar), una finalizada hace 2 días (Calle Principal, avisada), una **imprevista** finalizada (Calle Los Pinos, sin avisar) y una programada finalizada hace 20 días.
Indicadores: **En curso 0 · Programadas 1 · Sin avisar 1**.

### Criterios de aceptación
| ID | Criterio |
|---|---|
| SER-INT-01 | Los indicadores y las 4 filas coinciden con los datos de arriba, ordenadas de la más reciente a la más antigua |
| SER-INT-02 | Registrar una interrupción en **Calle El Mirador**, imprevista, que empiece hace una hora y **sin fin**: queda «En curso», el sector es «Sector Norte» y «En curso» sube a 1 |
| SER-INT-03 | «Finalizar» la saca de «En curso» (indicador vuelve a 0) y muestra la hora de fin |
| SER-INT-04 | Un fin igual o anterior al inicio no deja guardar y el campo muestra «El fin debe ser posterior al inicio» |
| SER-INT-05 | Sin motivo o sin calle el botón queda deshabilitado |
| SER-INT-06 | Marcar «Se avisó a los abonados» muestra el campo del medio; desmarcarlo lo oculta y no lo guarda |
| SER-INT-07 | Los filtros (estado, tipo, sector, fechas) combinan; fechas invertidas muestran el aviso |
| SER-INT-08 | Las horas coinciden con las que se capturaron (sin corrimiento por zona horaria), también cerca de la medianoche |
| SER-INT-09 | Sin `servicio.editar` no aparecen «Registrar», «Finalizar» ni el lápiz |

---

## 2. Mantenimientos

### Flujo
1. Entrás por **Servicio → Mantenimientos**. Cuatro indicadores: **Pendientes**, **En proceso**, **Resueltos** y **Costo total**.
2. Filtrás por texto (título, responsable o sector), **estado**, **tipo**, **sector** y rango de fechas del reporte.
3. **Registrar mantenimiento** (drawer): título, tipo (preventivo o correctivo), sector (opcional: «Sin sector» = toda la red), estado, fecha del reporte, fecha de resolución (opcional), costo, responsable y descripción.
4. El lápiz edita; cambiar el estado a «Resuelto» sin fecha de resolución **usa la de hoy**.

### Reglas
- La **resolución** no puede ser anterior al **reporte**.
- El **costo** no puede ser negativo y admite hasta dos decimales.
- El **Costo total** no cuenta los mantenimientos **cancelados**.
- Registrar un mantenimiento **no crea** el gasto: para reflejar el costo en el libro se registra el **gasto en Finanzas** (el mantenimiento puede quedar enlazado a ese gasto y editarlo conserva el enlace).
- **Versión 1:** todavía no se sube una foto desde la pantalla (se muestra «Con foto» si el registro la tiene).

### Escenario local a preparar
5 registros: **1** pendiente, **1** en proceso, **2** resueltos (limpieza del tanque L 450.00 y reparación de fuga L 320.00), **1** cancelado.
Indicadores: **Pendientes 1 · En proceso 1 · Resueltos 2 · Costo total L 770.00**.

### Criterios de aceptación
| ID | Criterio |
|---|---|
| SER-MAN-01 | Indicadores y filas coinciden con los datos de arriba |
| SER-MAN-02 | Registrar «Cambio de medidor general», correctivo, Sector Norte, costo `125.5`: aparece con **L 125.50**, Pendientes pasa a 2 y el Costo total a L 895.50 |
| SER-MAN-03 | Editarlo a «Resuelto» sin fecha de resolución: se guarda con la fecha de hoy y Resueltos sube a 3 |
| SER-MAN-04 | Editarlo a «Cancelado»: el Costo total vuelve a L 770.00 |
| SER-MAN-05 | Una fecha de resolución anterior al reporte no deja guardar y el campo lo explica |
| SER-MAN-06 | Un costo negativo o con tres decimales se marca inválido |
| SER-MAN-07 | Buscar `mario` devuelve los 2 trabajos de ese responsable; los filtros de estado, tipo y sector combinan |
| SER-MAN-08 | Los mantenimientos **sin sector** muestran «Toda la red» |
| SER-MAN-09 | Editar un mantenimiento enlazado a un gasto no pierde el enlace |
| SER-MAN-10 | Sin `servicio.editar` no aparecen «Registrar» ni el lápiz |

## Casos negativos (ambas pantallas)
- Cancelar el drawer o pulsar **Esc** no guarda nada y no deja datos a medias.
- Un error de validación **conserva** lo escrito en el drawer.
- Con la API caída: mensaje de error y **Reintentar**, sin datos falsos.
