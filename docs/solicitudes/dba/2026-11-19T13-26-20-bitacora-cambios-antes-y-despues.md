# Bitácora: convención `cambios` (antes y después) en los eventos que escribe la base y dos índices
- Fecha y hora (ISO completo): 2026-11-19T13:26:20-06:00
- De (área / persona): Backend (pedido por el responsable del proyecto)
- Para (área): DBA
- Urgencia: media
- Estado: en curso
- Resolución: 2026-11-19 — el DBA respondió (script 025 para pagos, anulación, suspensión y reconexión; sin cambio en fn_registrar_pago; índices: no por ahora, volver a medir hacia 50 000 eventos). 2026-11-22 — comprobado en solo lectura: 025 aplicado en development; QA y production pendientes. Se cierra como atendida cuando esté en las tres ramas.

## Qué se necesita
La pantalla de Bitácora va a mostrar, en lenguaje humano, **qué cambió y cuál era el valor anterior** («Se anuló el pago SIS-000042: estaba registrado y ahora está anulado»). **No hace falta ninguna columna nueva**: `bitacora.detalle` ya es `jsonb` y recibe cualquier objeto. Lo que se pide es una **convención** para los eventos que escribe la propia base con `fn_bitacora`, y dos índices de apoyo.

### 1. Convención de `detalle.cambios`
Backend escribirá, en los eventos que genera la API, esta clave dentro de `detalle`:
```json
{ "cambios": [ { "campo": "estado", "antes": "pendiente", "despues": "verificado" } ] }
```
- `campo`: nombre del dato (en minúsculas, sin espacios; Frontend lo traduce a una etiqueta legible).
- `antes` y `despues`: valor escalar (texto, número, booleano o `null`). Nunca objetos, filas completas, contraseñas, tokens, DNI, correos ni números de cuenta completos.
- Dinero como texto con 2 decimales (`"110.00"`), igual que el resto del contrato.
- Opcionalmente `motivo` (texto) cuando la operación lo recibe.

### 2. Funciones que hoy escriben un detalle pobre o vacío
Se pide que agreguen `cambios` (y los datos de contexto indicados) en sus llamadas a `fn_bitacora`. Hoy:

| Función (acción) | Detalle actual | Se pide |
|---|---|---|
| `sp_pago_verificar` (`PAGO_VERIFICADO` y `PAGO_RECHAZADO`) | `{}` (vacío) | `recibo`, `total` y `cambios`: `estado_verificacion` de `pendiente` a `verificado` o `rechazado` |
| `sp_anular_pago` (`PAGO_ANULADO`) | `{motivo}` | Agregar `recibo`, `total` y `cambios`: `estado` de `registrado` a `anulado` |
| `sp_reconectar_conexion` (`CONEXION_RECONECTADA`) | `{}` (vacío) | `cambios`: `estado` de `suspendida` a `activa` y `mesesAdeudados` |
| `sp_suspender_conexion` (`CONEXION_SUSPENDIDA`) | `{meses_adeudados, forzada}` | Agregar `motivo` y `cambios`: `estado` de `activa` a `suspendida` |
| `fn_registrar_pago` (`PAGO_REGISTRADO`) | `{recibo, total, metodo, cargos}` | Sin cambio (ya es suficiente: es un alta, no hay «antes») |

`TARIFA_TERCERA_EDAD_ACTUALIZADA`, `GENERAR_MENSUALIDADES`, `IMPORTACION_ABONADOS` e `INFRACCION_REGISTRADA` quedan como están por ahora.
Las claves actuales (`recibo`, `total`, `motivo`, `meses_adeudados`, `forzada`) **no se renombran ni se quitan**: Backend y las pruebas las leen hoy; solo se agregan claves.

### 3. Índices para los filtros nuevos de la bitácora (solo si la medición lo justifica)
La lista pagina por `bitacora_id DESC` con `junta_id` y, ahora, también por persona. Hoy existen `ix_bitacora_junta_fecha (junta_id, fecha)` e `ix_bitacora_usuario_id (usuario_id)`. Se propone evaluar:
- `(junta_id, bitacora_id DESC)`: la consulta principal de la pantalla.
- `(usuario_id, bitacora_id DESC)`: filtrar por persona (reemplazaría a `ix_bitacora_usuario_id`).

Con el volumen actual (≈1 200 eventos en desarrollo) no es urgente; se pide **medirlo con `EXPLAIN` en QA o producción** y decidir. No se pide ningún otro cambio de esquema.

## Para qué (qué desbloquea)
La pantalla de Bitácora podrá explicar los cambios de **pagos y conexiones**, que son las operaciones más sensibles y justo las que hoy escribe la base: «el pago quedó verificado», «la conexión se reconectó con 3 meses de deuda». Sin esto, los eventos de la API sí mostrarán el antes y el después, pero los de pagos seguirán diciendo solo «Pago verificado» sin más información.

## Impacto si se hace / riesgos
- Solo se **agregan** claves al `jsonb` de funciones existentes; no cambia ninguna firma ni columna. Riesgo bajo.
- La base de pruebas local se reconstruye desde `development-behavior.sql`: al regenerar la referencia, Backend actualiza sus pruebas.
- Cada cambio lo aplica el DBA en development, qa y production (RULES §2.3). Mientras no esté en una rama, los eventos de esa rama muestran el detalle actual sin romperse: Frontend trata `cambios` como opcional.

## Impacto si no se hace
Los eventos de pagos y conexiones seguirán sin mostrar qué cambió. El resto de la bitácora no depende de esta solicitud.

## Criterios de aceptación
1. Tras verificar, rechazar o anular un pago, la fila de bitácora trae `detalle.cambios` con `campo`, `antes` y `despues` y los datos de contexto de la tabla.
2. Reconectar y suspender una conexión dejan `cambios` de `estado`; la suspensión incluye `motivo`.
3. Ninguna clave existente de `detalle` desaparece o cambia de nombre.
4. Los valores no contienen datos personales ni números de cuenta completos.
5. Respuesta sobre los índices: sí o no, con el resultado de `EXPLAIN` si se midió.

## Referencias (archivos, V#, T#)
`Backend/database/reference/development-behavior.sql` (`fn_bitacora`, `sp_anular_pago`, `sp_pago_verificar`, `sp_reconectar_conexion`, `sp_suspender_conexion`), `Backend/src/audit/write-audit.ts`, `Backend/src/modules/bitacora/`; V7, V34, V36; RULES §6.6 y §7.5; análisis de la bitácora del 2026-11-19 (fases 1 a 3).
