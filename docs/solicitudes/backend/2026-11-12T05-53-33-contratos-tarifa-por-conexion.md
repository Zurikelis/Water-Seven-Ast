# Contratos de «Tarifa aplicada por conexión» (módulo Tarifas)
- Fecha y hora (ISO completo): 2026-11-12T05:53:33-06:00
- De (área / persona): Frontend
- Para (área): Backend
- Urgencia: baja
- Estado: atendida
- Resolución: 2026-11-16T08:24:44-06:00. API consumida por tarifa de conexión y catálogos; demostración retirada, permisos y conservación de formulario comprobados junto con Cobros. Implementado y verificado localmente; CI remoto, despliegue y aceptación QA pendientes.

> Borrador v1. Convenciones: `2026-11-12T05-53-30-convenciones-y-permisos-modulos-figma.md`. Rutas bajo `/juntas/:juntaId`. Reutiliza permisos existentes `catalogos.ver` / `catalogos.editar`.

## Qué se necesita

| Método y ruta | Permiso | Descripción |
|---|---|---|
| `GET /conexiones-tarifa?sectorId&tipoTarifaId&excepcion&terceraEdad&cisterna&q&limit&offset` | `catalogos.ver` | Lista paginada (`vw_conexiones_tarifa`) |
| `GET /conexiones-tarifa/:conexionId` | `catalogos.ver` | Detalle con desglose de la tarifa |
| `PATCH /conexiones/:conexionId/excepcion-tarifa` | `catalogos.editar` | Cuerpo `{ tipoTarifaId: number\|null }`. `null` = vuelve a la tarifa del abonado |

**Ítem de lista:**
`{ conexionId, codigo, abonadoId, abonado, fechaNacimiento|null, edad|null, esTerceraEdad, tieneCisterna, tieneExcepcion, tipoTarifaId|null, tarifa (código del tipo)|null, montoVigente|null }`
- `montoVigente` es texto decimal; `null` si la junta no tiene tarifa vigente para esa combinación.
- **Detalle** agrega: `tipoTarifaNombre`, `requiereTerceraEdad`, `requiereCisterna`, `vigenteDesde`, `vigenteHasta|null`, `origen: "excepcion"|"abonado"` y `edadTerceraEdadJunta`.

**Escritura:** cambia solo `conexiones.tipo_tarifa_id`. El trigger `trg_conexion_valida_tarifa` ya rechaza combinaciones sin tarifa activa; Backend debe traducir ese rechazo a `409`/`422` con causa legible. Auditoría `EDITAR_EXCEPCION_TARIFA` en la misma transacción, sin volcar filas completas.
- `tiene_cisterna` y el cambio de tarifa del **abonado** (decidido por la base según edad) quedan fuera de esta solicitud.

## Para qué (qué desbloquea)
Pantalla «Tarifa aplicada por conexión» (vista de solo lectura con drawer de detalle y acción de excepción).

## Impacto si se hace / riesgos
La escritura toca la tabla `conexiones`, cuyo CRUD completo aún no existe en Backend: solo se pide este `PATCH` puntual. Riesgo bajo.

## Impacto si no se hace
La pantalla queda en solo demostración; la excepción de tarifa se seguiría gestionando fuera del sistema.

## Criterios de aceptación
- La lista coincide con `vw_conexiones_tarifa` para la junta autorizada y nunca devuelve conexiones de otra.
- Una excepción hacia un tipo inactivo o de otra junta es rechazada.
- Pruebas negativas de permisos y de aislamiento entre juntas.

## Referencias
Diccionario: `vw_conexiones_tarifa`, `fn_tarifa_conexion`, `fn_tipo_tarifa_para`, `trg_conexion_valida_tarifa`; SPEC V4, V26, V31.

---

## Anexo v1.1 (2026-11-12, tras revisar la pantalla en el Figma)

Esquemas Zod vigentes en `Frontend/src/lib/modulos/contratos.ts`.

- **Respuesta de `GET /conexiones-tarifa`:** `{ items, total, resumen }`. `resumen` describe las conexiones **activas** (las que se facturan) y **no depende de filtros ni paginación**:
  `{ conexiones, conExcepcion, terceraEdad, conCisterna, proyeccionMensual, porTarifa: [{ tarifa, conexiones, montoMensual|null, montoTotal }] }`
  donde `proyeccionMensual` = suma del `montoVigente` de las activas y `Σ porTarifa.montoTotal = proyeccionMensual`.
- **Filtros:** además de los ya definidos, `terceraEdad` y `cisterna` (`true`/`false`). Orden: código ascendente. `q` busca por código y nombre del abonado.
- **`PATCH /conexiones/:conexionId/excepcion-tarifa`:** el frontend elige el `tipoTarifaId` entre los tipos **activos** de la junta (los de `/tipos-tarifa`). Un tipo inexistente, inactivo o de otra junta debe rechazarse; la combinación sin tarifa activa la rechaza el trigger.
- **Elementos del Figma que no se construyen por no tener respaldo en el diccionario:** variación contra el ciclo anterior, descuento «−25 %» y marco legal, «subsidios absorbidos», `Simular cambio de tarifas`, exportaciones a Excel, documento de identidad en la tabla (se muestra el código y el nombre), tarifa «institucional exenta» (no existe en `tipos_tarifa`) y el resumen por sector.
