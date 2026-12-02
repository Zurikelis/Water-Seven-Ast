# Regla de morosidad, vista trimestral y pagos rechazados
- Fecha y hora (ISO completo): 2026-11-14T21:48:14-06:00
- De (área / persona): Backend (Sprint 3: suspensiones, informes trimestrales, dashboard)
- Para (área): DBA
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-15 — reemplazada por dba/2026-11-15T13-06-45-solicitud-unica-dba.md (puntos 1, 2 y 3).

## Qué se necesita

Revisar tres puntos de la referencia development (`Backend/src/db/generated-development/0000_tired_richard_fisk.sql` y `Backend/database/reference/development-behavior.sql`). No se piden tablas nuevas: se pide confirmar reglas y, si corresponde, ajustar vistas y funciones para que den cifras coherentes entre sí. Backend no modifica el esquema; las rutas actuales leen las vistas tal como están.

### 1. Regla oficial de morosidad y fecha de referencia

Hoy hay **dos definiciones de «candidata a suspensión»** y **dos fechas de referencia** distintas:

| Objeto | Cómo cuenta los meses | Fecha de referencia |
|---|---|---|
| `fn_meses_adeudados` (la usan `sp_suspender_conexion` y `sp_reconectar_conexion`) | Total de meses de mensualidad vencidos y no pagados | `fn_hoy()` |
| `vw_reporte_morosos` → `vw_candidatas_suspension_por_meses` | Total de meses, igual que la función | `fn_hoy()` |
| `vw_conexiones_candidatas_suspension` | Racha más larga de meses consecutivos | `CURRENT_DATE` |
| `vw_abonados_morosos` | Cargos vencidos | `CURRENT_DATE` |

- Ejemplo: una conexión que debe enero, marzo y mayo, con umbral de 3 meses, aparece en `vw_candidatas_suspension_por_meses` y el procedimiento la suspende, pero no aparece en `vw_conexiones_candidatas_suspension`.
- `CURRENT_DATE` depende de la zona de la sesión (en Neon suele ser UTC). Entre las 18:00 y la medianoche, hora de Honduras, ya es el día siguiente en UTC, y la lista de morosos y el procedimiento dan resultados distintos.

**Se pide:** confirmar con la junta la regla oficial (total de meses o consecutivos) y que todas las vistas y funciones de morosidad usen esa misma regla y `fn_hoy()`. Si una vista tiene otro propósito (por ejemplo, un reporte informativo de consecutivos), basta con documentarlo y renombrarla para que no se confunda. Si la regla oficial es la de consecutivos, también hay que ajustar `fn_meses_adeudados` y, con ella, los dos procedimientos.

Mientras tanto, `GET /morosos`, la regla de suspensión y el dashboard usan `vw_reporte_morosos` y `fn_meses_adeudados`, que coinciden con el procedimiento.

### 2. Vista `vw_resumen_trimestral`

Backend la expone tal cual en `GET /juntas/:juntaId/informes/resumen-trimestral`. Tiene cinco comportamientos que conviene confirmar o ajustar:

1. **No muestra trimestres sin movimientos.** El CTE `trim` se arma con los movimientos registrados, así que un trimestre sin movimientos no aparece, aunque tenga saldo inicial o saldo de corte. ¿Deberían salir los cuatro trimestres del año?
2. **Da una diferencia engañosa si no todas las cuentas tienen saldo de corte.** `saldo_registrado` suma solo las cuentas con saldo de corte, mientras que `saldo_calculado` incluye todas. Con dos cuentas y saldo de corte en una sola, la diferencia aparenta un faltante que no existe. ¿Debería ser `NULL` cuando falte el saldo de alguna cuenta activa?
3. **Usa un criterio de saldo de corte distinto al de la conciliación.** La vista toma el último saldo con fecha menor o igual al fin del trimestre; la conciliación por cuenta usa el de la fecha exacta. Además, `saldo_inicial` suma también las cuentas inactivas, y la conciliación solo considera las activas.
4. **Descuadra si falta el mapeo de mensualidades.** Si no hay fila `mensualidad` en `mapeo_cargo_categoria`, las comparaciones dan `NULL`: `ingresos_mensualidades` y `otros_ingresos` salen en 0, pero el `saldo_inicial` del trimestre siguiente sí cuenta esos ingresos, y los trimestres dejan de encadenar. ¿Se garantiza el mapeo en todos los entornos o la vista debe tratar ese caso?
5. **Puede tomar saldos de corte muy viejos.** Al usar el último saldo hasta el fin del trimestre, puede comparar contra un saldo de hace meses o años. ¿Debería limitarse a saldos dentro del trimestre, o exponer la fecha del saldo usado?

### 3. Pagos rechazados en `vw_reporte_morosos`

El CTE `aplicado` suma `pago_detalle` de todos los pagos con `estado = 'registrado'`. Un pago rechazado en la verificación sigue en `registrado`, porque `fn_verificar_pago` solo cambia `estado_verificacion`, así que **sigue descontando deuda**. Una conexión puede dejar de verse morosa, o de ser candidata a suspensión, por un pago que no entró.

**Se pide** una de estas dos:
- que `aplicado` exija también `estado_verificacion <> 'rechazado'`;
- que rechazar un pago libere lo aplicado a los cargos, o lo anule.

El dashboard ya excluye esos pagos de «Pagos recibidos», pero sus cifras de deuda vienen de la vista.

## Para qué (qué desbloquea)

- Que la lista de candidatas que ve el usuario coincida con lo que el procedimiento acepta suspender, sin depender de la hora del día.
- Que el informe trimestral, la conciliación y el dashboard muestren cifras coherentes y no señalen diferencias o deudas falsas.

## Impacto si se hace / riesgos

- Cambian los resultados de `/morosos`, el dashboard, la regla de suspensión y el informe trimestral para los casos descritos.
- Si se renombra o elimina una vista, avisar antes a Backend: `Backend/src/db/generated-development/` y el fixture de pruebas dependen de ella.
- Mientras se conserven las columnas, Backend no necesita cambios de código.

## Impacto si no se hace

- Conexiones que aparecen o no como candidatas según la vista o la hora.
- Trimestres ausentes y diferencias engañosas en el informe.
- Deuda reducida por pagos rechazados.

Los casos de QA de esas pantallas no deberían darse por aprobados contra Neon hasta tener la respuesta.

## Criterios de aceptación

- Respuesta para cada punto: se mantiene o se ajusta, y cómo.
- Una sola regla de candidata a suspensión, con `fn_hoy()` en todas las vistas y funciones de morosidad.
- Un pago rechazado no reduce `deuda_*` ni `meses_adeudados`.
- Si cambia alguna vista: snapshot de development actualizado, réplica en `qa` con el identificador del cambio, y aviso a Backend para volver a introspeccionar y correr sus pruebas.

## Referencias (archivos, V#, T#)

- Referencia: `Backend/src/db/generated-development/0000_tired_richard_fisk.sql` (`vw_reporte_morosos`, `vw_candidatas_suspension_por_meses`, `vw_conexiones_candidatas_suspension`, `vw_abonados_morosos`, `vw_resumen_trimestral`) y `Backend/database/reference/development-behavior.sql` (`fn_meses_adeudados`, `sp_suspender_conexion`, `sp_reconectar_conexion`, `fn_verificar_pago`).
- Backend: `Backend/src/modules/cobros/` (rama `feature/suspensiones-reconexiones`), `Backend/src/modules/finanzas/` (rama `feature/informes-trimestrales`), `Backend/src/modules/dashboard/` (rama `feature/indicadores-dashboard`).
- SPEC: V36, V58, V59, V61. Bitácora: entradas del 2026-11-14 de Backend. Solicitud relacionada: `dba/2026-11-12T05-53-35-preguntas-modelo-cobros-finanzas-servicio.md`.
