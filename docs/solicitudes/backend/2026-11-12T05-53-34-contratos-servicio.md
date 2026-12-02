# Contratos del módulo Servicio: interrupciones y mantenimientos
- Fecha y hora (ISO completo): 2026-11-12T05:53:34-06:00
- De (área / persona): Frontend
- Para (área): Backend
- Urgencia: baja
- Estado: atendida
- Resolución: 2026-11-16T08:24:44-06:00. Interrupciones y mantenimientos con API real, foto y filtros/acciones. PATCH de interrupción conserva precisión y solo envía cambios; catálogos recuperables y errores preservan campos. Contratos HTTP y E2E locales aprobados. Implementado y verificado localmente; CI remoto, despliegue y aceptación QA pendientes.

> Borrador v1. Convenciones, tipos y permisos: `2026-11-12T05-53-30-convenciones-y-permisos-modulos-figma.md`. Rutas bajo `/juntas/:juntaId`. El Calendario de turnos ya existe y **no** se toca.

## Qué se necesita

### Interrupciones (`interrupciones`) — `servicio.ver` / `servicio.editar`
| Método y ruta | Descripción |
|---|---|
| `GET /interrupciones?sectorId&calleId&programada&estado&desde&hasta&limit&offset` | `estado`: `abierta` (sin `fechaFin`) o `cerrada` |
| `POST /interrupciones` | Registra |
| `PATCH /interrupciones/:interrupcionId` | Edita o cierra (`fechaFin`) |

Interrupción: `{ interrupcionId, calleId, calleNombre, sectorId, sectorNombre, motivo, programada, fechaInicio, fechaFin|null, notificada, medioNotificacion|null, usuarioId }`.
- `POST`: `{ calleId, motivo (1–250), programada? (por defecto true), fechaInicio, fechaFin?, notificada?, medioNotificacion? (≤80) }`. La calle debe pertenecer a un sector de la junta autorizada (la tabla no tiene `junta_id`; se valida por `calles → sectores`).
- `fechaInicio` y `fechaFin` son instantes con zona; `fechaFin` posterior a `fechaInicio` (`ck_interrupciones_fechas`).
- Sin borrado ni anulación: la tabla no tiene columnas para ello (ver DBA, punto 9). Auditoría `CREAR_INTERRUPCION` / `EDITAR_INTERRUPCION`.

### Mantenimientos (`mantenimientos`) — `servicio.ver` / `servicio.editar`
| Método y ruta | Descripción |
|---|---|
| `GET /mantenimientos?sectorId&tipo&estado&desde&hasta&q&limit&offset` | Lista paginada |
| `GET /mantenimientos/:mantenimientoId` | Detalle |
| `POST /mantenimientos` | Registra |
| `PATCH /mantenimientos/:mantenimientoId` | Edita datos y cambia estado |
| `GET /mantenimientos/:mantenimientoId/foto` | Binario (`image/*`), `404` si no hay |
| `PUT /mantenimientos/:mantenimientoId/foto` | Sube o reemplaza la foto |

Mantenimiento: `{ mantenimientoId, sectorId|null, sectorNombre|null, movimientoId|null, titulo, descripcion|null, tipo: "preventivo"|"correctivo", fechaReporte, fechaResolucion|null, estado: "pendiente"|"en_proceso"|"resuelto"|"cancelado", costo, responsable|null, tieneFoto, usuarioId }`.
- `POST`: `{ titulo (1–150), descripcion? (≤500), tipo, sectorId?, fechaReporte?, costo? (≥0, decimal texto), responsable? (≤100) }`.
- Reglas: `fechaResolucion` no anterior a `fechaReporte` (`mantenimientos_check`); `costo >= 0`; `sectorId` de la junta.
- **Opcional:** al pasar a `resuelto` con `costo > 0`, aceptar `registrarGasto: { cuentaId, categoriaId }` para crear el movimiento de egreso y enlazar `movimientoId` **en la misma transacción**. Si Backend prefiere desacoplarlo, el frontend lo enlazará desde Finanzas.
- Foto: límite de tamaño y tipo a definir por Backend/DBA (propuesta: ≤ 2 MB, `image/jpeg|png|webp`). No se expone `bytea` dentro del JSON.

## Para qué (qué desbloquea)
Pantallas «Interrupciones y cortes de agua» (el marco del Figma solo trae el menú, se diseña desde el diccionario) y «Mantenimientos» (módulo Servicio sin pantalla en el Figma).

## Impacto si se hace / riesgos
Subida de archivos: validar tipo y tamaño en servidor, sin exponer rutas internas. Riesgo bajo en el resto.

## Impacto si no se hace
Ambas pantallas quedan en demostración (solo desarrollo).

## Criterios de aceptación
- Una calle de otra junta es rechazada al registrar una interrupción.
- `fechaFin` anterior o igual a `fechaInicio` devuelve error legible.
- La foto no se serializa dentro del JSON y respeta el límite de tamaño.
- Pruebas negativas de permisos y de aislamiento entre juntas.

## Referencias
Diccionario: `interrupciones`, `mantenimientos`, `calles`, `sectores`; SPEC V4, V26, V32; solicitud DBA 2026-11-12T05-53-35.

---

## Anexo v1.1 (2026-11-12)

Esquemas Zod vigentes en `Frontend/src/lib/modulos/contratos.ts`. El diseño del Figma para Interrupciones está vacío (solo trae el menú): la pantalla se diseñó desde el diccionario.

### Interrupciones — `GET /interrupciones`
- Respuesta `{ items, total, resumen }`. `resumen` **no depende de filtros ni paginación**:
  `{ enCurso, programadas, sinNotificar }` — `enCurso`: sin fecha de fin e inicio ya pasado; `programadas`: sin fecha de fin e inicio futuro; `sinNotificar`: sin fecha de fin y `notificada = false`.
- Filtros: `programada` (`true`/`false`), `estado` = `abierta` (sin fin) o `cerrada` (con fin), `desde`/`hasta` sobre la **fecha civil del inicio**, `q` busca en motivo, calle y sector. Orden: inicio descendente.
- **Instantes:** se envían y esperan con zona. El frontend usa la hora de la junta (`America/Tegucigalpa`, UTC−6 fijo): `2026-11-12T14:30:00-06:00`. Si Backend los devuelve en UTC (`…Z`), el frontend los convierte a la hora de la junta.
- `PATCH /interrupciones/:id` acepta cuerpo **parcial** (p. ej. solo `{ fechaFin }` para «Finalizar»). Sin aviso (`notificada: false`) el `medioNotificacion` se guarda como `null`.

### Mantenimientos — `GET /mantenimientos`
- Respuesta `{ items, total, resumen }`; `resumen` independiente de filtros: `{ pendientes, enProceso, resueltos, costoTotal }` (`costoTotal` **no** cuenta los cancelados).
- Filtros: `estado`, `tipo`, `sectorId`, `desde`/`hasta` sobre `fechaReporte`; `q` busca en título, responsable y sector. Orden: reporte descendente.
- `PATCH` con cuerpo completo o parcial; `costo` como texto decimal ≥ 0 con a lo sumo dos decimales; `fechaResolucion` no anterior a `fechaReporte`.
- **Decisiones de v1:** no se sube foto desde la pantalla (queda `tieneFoto`; el `PUT …/foto` espera el límite de tamaño y tipo que defina Backend/DBA) y el gasto del mantenimiento se registra **por separado en Finanzas** (sin `registrarGasto` anidado). El `movimientoId` ya enlazado se conserva al editar.

### Elementos del Figma de Servicio que no se construyen
El módulo Servicio solo trae en el Figma el Calendario (ya implementado) y el marco vacío de Interrupciones; no hay diseño de Mantenimientos.
