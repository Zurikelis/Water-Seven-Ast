# Contrato del Dashboard y aviso sobre el alta de mantenimientos
- Fecha y hora (ISO completo): 2026-11-14T21:48:15-06:00
- De (área / persona): Backend
- Para (área): Frontend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-16T08:24:44-06:00. Dashboard conectado sin cifras fijas; permiso, contexto, errores y datos reales comprobados en 5/5 E2E y 6/6 pruebas Backend. Mantenimientos conservan POST inicial y PATCH del contrato vigente; referencia DBA corregida descuenta solo pagos válidos. Implementado y verificado localmente; CI remoto, despliegue y aceptación QA pendientes.

## Qué se necesita
Que la pantalla de inicio (`Frontend/src/pages/dashboard.tsx`) deje de usar datos fijos (`app/dashboard/data.json` y los arreglos de `section-cards.tsx` y `chart-area-interactive.tsx`) y consuma el endpoint nuevo de Backend:

`GET /juntas/:juntaId/dashboard?mes=AAAA-MM` — permiso `cobros.ver`. `mes` es opcional: por defecto, el mes actual de la junta; un mes futuro o mal formado → 400.

```json
{
  "mes": "2026-11",
  "indicadores": { "abonados": 412, "conexionesMorosas": 47, "debenSuspenderse": 12, "deudaMensualidades": "38420.00" },
  "pagosPorDia": [ { "fecha": "2026-11-02", "total": "110.00" } ],
  "morosos": [
    { "conexionId": 52, "conexion": "A0052", "abonado": "Jorge Interiano", "calle": "Calle 1", "estado": "activa",
      "meses": 4, "deuda": "440.00", "marca": "debe_suspenderse" }
  ]
}
```

Correspondencia con la pantalla:
- Tarjetas: «Abonados» = `indicadores.abonados` (abonados activos); «Conexiones morosas» = `conexionesMorosas` (activas o suspendidas con al menos una mensualidad vencida sin pagar); «Deben suspenderse» = `debenSuspenderse` (activas que alcanzan el límite de meses de la junta); «Deuda en mensualidades» = `deudaMensualidades`.
- Gráfico «Pagos recibidos»: `pagosPorDia` (solo días con pagos; pagos no anulados y no rechazados en la verificación; los pendientes de verificar sí cuentan). El arreglo actual usa `{ date, total }` con número; la API usa `{ fecha, total }` con texto decimal.
- Tabla «Reporte de morosidad»: `morosos` trae los 10 con más deuda en mensualidades. `estado` llega en minúscula (`activa`/`suspendida`) y `marca` como código (`debe_suspenderse`, `ya_suspendida` o `null`): la pantalla los traduce a «Activa»/«Suspendida» y «Debe suspenderse»/«Ya suspendida». `calle` puede ser `null`. La lista completa sigue en `GET /juntas/:juntaId/morosos`.
- `mes` solo cambia el gráfico: las tarjetas y la tabla siempre muestran la situación a la fecha de hoy (no rotularlas con el mes elegido).
- El dashboard es un subconjunto de `GET /morosos`: solo conexiones activas o suspendidas que deben mensualidades, ordenadas por deuda en mensualidades. `/morosos` además incluye canceladas y deudas solo de otros cargos, por eso sus totales pueden ser mayores.
- El gráfico incluye pagos pendientes de verificar: conviene cambiar el texto «Pagos válidos» por «Pagos registrados (incluye pendientes de verificar)».
- Textos de tarjetas: «Abonados» cuenta solo los activos (hoy dice «Registrados en la junta»); «Deben suspenderse» incluye a las que alcanzan el límite, no solo a las que lo superan.
- Limitación conocida: un pago rechazado no aparece en el gráfico pero la vista del DBA aún lo descuenta de la deuda (consulta abierta al DBA).
- Dinero siempre como texto con dos decimales; fechas `AAAA-MM-DD`.

### Aviso: alta de mantenimientos (módulo Servicio)
El formulario de mantenimientos envía `estado` y `fechaResolucion` también al **crear**. El contrato del `POST /juntas/:juntaId/mantenimientos` no los incluye. Backend los acepta solo con su valor inicial (`estado: "pendiente"`, `fechaResolucion: null`) y los descarta; cualquier otro valor responde 400. Se pueden quitar del cuerpo del `POST` cuando convenga. El `PATCH` admite el cuerpo completo, con `fechaResolucion: null` cuando no se está resolviendo.

## Para qué (qué desbloquea)
Que el inicio muestre cifras reales de la junta (hoy son de ejemplo, observación M-05 y punto 14 de las observaciones de diseño).

## Impacto si se hace / riesgos
- Sin permiso `cobros.ver` el endpoint responde 403 (por ejemplo, fontanero o secretario sin ese permiso): la pantalla debe ocultar los indicadores o mostrar un estado de acceso restringido.
- Cambio de forma en el gráfico (`date` → `fecha`, número → texto).

## Impacto si no se hace
El inicio sigue mostrando datos de demostración (excepción temporal a V29).

## Criterios de aceptación
- Las tarjetas, el gráfico y la tabla coinciden con lo que devuelve la API para la junta activa.
- Al cambiar de junta se descartan los datos anteriores (V14).
- Estados de carga, vacío y error; 403 manejado.

## Referencias (archivos, V#, T#)
- Backend: `Backend/src/modules/dashboard/` (rama `feature/indicadores-dashboard`) y `Backend/src/modules/servicio/` (rama `feature/mantenimientos-interrupciones`).
- Frontend: `src/pages/dashboard.tsx`, `src/components/section-cards.tsx`, `chart-area-interactive.tsx`, `data-table.tsx`, `src/app/dashboard/data.json`.
- SPEC: V14, V29, T32. Observaciones: `docs/solicitudes/frontend/2026-11-13T16-20-00-observaciones-diseno-y-landing.md` punto 14.
