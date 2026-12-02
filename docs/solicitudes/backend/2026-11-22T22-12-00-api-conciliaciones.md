# API de Conciliaciones: historial, detalle, asistente, generación y reportes
- Fecha y hora (ISO completo): 2026-11-22T22:12:00-06:00
- De (área / persona): Frontend (por petición del responsable)
- Para (área): Backend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-23 — API implementada (PR #50 lecturas, #51 generación) sobre SQL 028 y Frontend conectado (historial, asistente, detalle, reportes); datos de ejemplo retirados. Cambios al contrato original: origen cuenta|banco en lugar de cuentaIds, sin «dejar fuera» (pendientes bloquean), Idempotency-Key obligatoria, reemplazaId explícito, IDs bigint como texto. Implementado y verificado localmente; CI, QA y despliegue pendientes.

## Qué se necesita
Publicar la API del módulo Conciliación para reemplazar los datos de ejemplo de Frontend (`Frontend/src/lib/conciliacion-mock.ts`). **Depende del DBA** (`dba/2026-11-22T22-10-00-conciliaciones-funcion-estado-y-reportes.md`: función `fn_generar_conciliacion`, tabla `conciliaciones_cuentas`, vista `vw_conciliaciones`, `fn_conciliacion_previa`, `fn_conciliacion_problemas` y `vw_recaudacion_mensual`). Backend puede empezar por lo que solo lee las tablas 026 existentes (historial y detalle) y completar el resto cuando llegue el script 027.

Módulo propuesto: `Backend/src/modules/finanzas/` (o `conciliaciones/`), registrado como el resto de Finanzas, rutas bajo `/juntas/:juntaId`, `createGuardedRoute` → `withActor` → `tx.authorize`. Lecturas → `finanzas.ver`; generar → `finanzas.editar` (como propone el DBA; sin permisos nuevos). Entradas con Zod estricto, errores `{error:{code,message,details?}}`, OpenAPI.

### 1. `GET /conciliaciones` (historial)
Query: `?desde&hasta&cuentaId&estado=vigente|reemplazada|desactualizada&limit&offset` (limit 1–100). Respuesta `{items,total,resumen}`:
- `items[]`: `conciliacionId`, `desde`, `hasta` (fechas civiles), `cuentas[]` (`{cuentaId, banco, cuenta}`), `totalDebe`, `totalHaber`, `saldoFinal`, `diferencia` (total de las cuentas), `generadoPor` (`{primerNombre, primerApellido, rol|null}`, nunca usuario ni DNI), `generadoEn` (instante ISO con zona), `estado`, `cambiosPosteriores` (`{cantidad, ultimoEn}|null`, para explicar «desactualizada»), `reemplazadaPor` (id|null).
- `resumen` de toda la junta, independiente de filtros: `ultimoCierre` (fecha), `mesesConciliados`, `mesesConHuecos[]` (`AAAA-MM`), `diferenciaAcumulada`, `porRevisar` (desactualizadas).
Orden: `hasta` DESC, `generadoEn` DESC, id DESC. Total filtrado también con página vacía.

### 2. `GET /conciliaciones/:registroId` y `GET /conciliaciones/:registroId/detalle`
- Cabecera como en el historial más `cuentas[]` con `saldoInicial`, `totalDebe`, `totalHaber`, `saldoFinal`, `saldoReal`, `diferencia`, `nota`.
- Detalle: `?cuentaId&limit&offset` (hasta 500) → `{items,total}` con `linea`, `tipoLinea` (`saldo_inicial|movimiento`), `cuentaId`, `banco`, `cuenta`, `fecha`, `concepto`, `debe`, `haber`, `saldo`, `movimientoId|null`, `categoria` (nombre). Ordenado por `linea`. Es el reporte exacto tipo «auxiliar de bancos»; Frontend exporta CSV e imprime con estos datos.
- Conciliación ajena o inexistente → 404.

### 3. `GET /conciliaciones/previa` (datos del asistente)
Query: `desde`, `hasta`, `cuentaId` repetido (`?cuentaId=1&cuentaId=2`). Respuesta:
- `cuentas[]`: `cuentaId`, `banco`, `cuenta`, `activa`, `saldoInicial` (arrastre), `arrastreOk`, `ultimaConciliacion` (`{id, hasta}|null`), `siguienteDesde` esperado, `ingresos`, `egresos`, `movimientos`, y `alertaInactivaConSaldo`.
- `periodo`: `{valido, motivo|null}` (continuidad sin huecos ni traslapes, fecha no futura).
- `pagosPorVerificar[]`: `{pagoId, numeroRecibo, fecha, abonado, metodo, monto}` del periodo (reutilizar la consulta de «Pagos por verificar»).
- `problemas[]`: `{movimientoId, fecha, concepto, cuentaId, cuenta, monto, problema, bloquea}` (viene de `fn_conciliacion_problemas`).
Solo lectura; misma regla de permisos y de junta.

### 4. `POST /conciliaciones` (generar)
Cuerpo estricto: `{desde, hasta, cuentaIds:number[], saldosReales:[{cuentaId, saldoReal (texto, 2 decimales), nota?:1–200}], pendientes:"dejar_fuera"}`. Respuesta 201 con la cabecera y `cuentas[]` (mismo contrato que el punto 2).
- En una sola transacción: autorizar → `fn_generar_conciliacion` → **auditoría `CREAR_CONCILIACION`** (junta, periodo, cantidad de cuentas y id; **nunca** montos de saldos reales ni datos personales; V7) → si la auditoría falla se revierte todo.
- Errores del DBA convertidos a 400/409 seguros con mensaje propio y `details` cuando ayude (hueco, traslape, cuenta inactiva o ajena, saldo real faltante, movimiento con categoría contraria, pagos pendientes si se decide bloquear). Sin stack ni texto interno.
- Una generación del mismo periodo y cuentas deja la anterior «reemplazada» y **no** devuelve error; dos solicitudes simultáneas de la misma junta se serializan (el DBA bloquea por junta); idempotencia opcional con `Idempotency-Key` como en pagos (V63), a decidir.
- Sin `PATCH` ni `DELETE`: el historial es inmutable.

### 5. `GET /conciliaciones/reportes?anio=AAAA`
Defecto: año de `fn_hoy()`; año futuro → 400. Solo conciliaciones **vigentes**. Respuesta:
- `serieMensual[12]`: `mes`, `saldoInicial`, `ingresos`, `egresos`, `resultado`, `saldoFinal`, `emitido`, `cobrado`, `pendienteVerificar`, `recaudacionPorcentaje`, `porCobrar` (acumulado), con `null` en meses sin conciliación (no inventar ceros).
- `porCategoria[]`: `categoria`, `tipo`, `monto`, `porcentaje`.
- `indicadores`: `margenAnual`, `mesesDeGastoCubiertos`, `recaudacionAnual`, `mayorGasto` (`{categoria, monto}`).
- `cuentasAlCierre[]`: saldo del libro, saldo real y diferencia al último cierre.
**Dinero siempre `numeric` en SQL entregado como texto con 2 decimales; porcentajes y razones calculados en SQL o con enteros/BigInt, sin aritmética monetaria con `Number`** (V34, V35, RULES §7.2).

### 6. Detalles transversales
- **Tipos (V67):** `conciliacion_id`, `detalle_id` y `movimiento_id` son `bigint` y `pg` los entrega como texto: castear a `::integer` en el SQL de lista y detalle y probar con los tipos de texto de pg por defecto (suite PGlite).
- **Bitácora:** mapear la tabla `conciliaciones` al módulo `finanzas` y a su categoría `creacion` (SPEC I.bitacora) para que el filtro por módulo y el texto humano funcionen; Frontend añade su etiqueta en `lib/bitacora-presentacion.ts` cuando exista.
- **Rutas actuales:** `GET|POST /saldos-bancarios` y `GET /saldos-bancarios/conciliacion` siguen vigentes hasta que el responsable confirme que «Cierre de cuentas» se absorbe en este módulo (decisión 6 del DBA); Frontend las retira entonces y Backend las deprecia.
- **Contrato para Frontend:** publicar `docs/solicitudes/frontend/<fecha>-contrato-conciliaciones.md` con los esquemas finales (nombres, nulos explícitos, instantes ISO con zona, fechas civiles, dinero texto).
- **Fotos o archivos:** ninguno; el CSV y la impresión se arman en el navegador con el detalle.
- **Verificación bancaria (fase 2):** si el DBA aprueba la tabla de verificación por cobro (punto G de su solicitud), una ruta para guardar el resultado de comparar comprobante y extracto por cobro (batch, con `cobros.verificar`), con auditoría. No bloquea los puntos 1 a 5.

## Para qué (qué desbloquea)
Historial con estados, detalle y exportación, asistente de seis pasos con sus bloqueos y reportes con datos reales; así T42 deja de depender de datos de ejemplo y el módulo queda funcional de punta a punta.

## Impacto si se hace / riesgos
Es dinero y un cierre contable: permisos en servidor en cada lectura (V4), aislamiento entre juntas, transacción única con auditoría atómica (V7), sin borrado ni edición, concurrencia por junta y pruebas negativas (RULES §9). Depende del script 027 en cada rama antes del despliegue (como T36, T37 y T41: no desplegar en un entorno sin él). Sin dependencias nuevas.

## Impacto si no se hace
El módulo sigue con datos de ejemplo y no puede mostrarse a las juntas; la conciliación actual solo compara el saldo de corte, sin historial ni reportes.

## Criterios de aceptación
- Pruebas de contrato y de integración (PGlite con tipos de texto de pg): historial con filtros y resumen, detalle paginado y ordenado, previa, generación feliz (una y varias cuentas), reemplazo, hueco, traslape, cuenta ajena o inactiva, saldo real faltante, periodo futuro, doble envío concurrente y rollback si falla la auditoría.
- Negativas: sin `finanzas.ver` no lee; sin `finanzas.editar` no genera; otra junta → 403/404; rol desconocido → cero permisos.
- Dinero con 2 decimales exactos; fechas civiles sin UTC; instantes ISO con zona; `generadoPor` sin usuario ni DNI.
- OpenAPI actualizado; `typecheck`, pruebas y fixtures verdes; contrato publicado para Frontend.
- Frontend lo valida conectando el módulo y retirando `conciliacion-mock.ts`; QA aprueba aparte (RULES §9.6).

## Referencias (archivos, V#, T#)
`dba/2026-11-22T22-10-00-conciliaciones-funcion-estado-y-reportes.md`, `docs/analisis/frontend/2026-11-22T00-35-38-propuesta-modulo-conciliacion.md`, `Frontend/src/lib/conciliacion-mock.ts` y `Frontend/src/pages/conciliacion*.tsx`, `Backend/src/modules/finanzas/`, SPEC T42, I.finanzas, I.bitacora, V4, V7, V34, V35, V59, V63, V67, RULES §6, §7, §9.
