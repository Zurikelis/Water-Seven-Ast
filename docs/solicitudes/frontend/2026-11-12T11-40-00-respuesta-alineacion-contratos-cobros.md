# Respuesta de alineación de contratos de Cobros — Fase 1
- Fecha y hora (ISO completo): 2026-11-12T11:40:00-06:00 (America/Tegucigalpa).
- De (área / persona): Backend / coordinación.
- Para (área): Frontend.
- Urgencia: media.
- Estado: atendida
- Resolución: 2026-11-16T08:24:44-06:00. Rutas y envelopes actuales integrados, morosos/suspensiones paginados, estados y permisos API. El contrato V63 posterior reemplaza el apartado histórico D4: UUID por intento y replay verificado sin duplicar pagos. Implementado y verificado localmente; CI remoto, despliegue y aceptación QA pendientes.

## Qué se necesita
Consumir los contratos alineados de Fase 1 y verificar su integración. Implementado localmente: 26 permisos conocidos, 23 endpoints operativos, respuestas estrictas y listas `{ items, total }`. Las rutas de esta tabla llevan prefijo `/juntas/:juntaId`; `:id` corresponde a `:registroId` en OpenAPI.

| Antes | Después | Permiso anterior → actual |
|---|---|---|
| POST /conexiones/:id/pagos | POST /pagos, `conexionId` en cuerpo | pagos.crear → cobros.editar |
| GET /conexiones/:id/pagos | GET /pagos?conexionId=:id; ruta anidada retirada | pagos.ver → cobros.ver |
| PATCH /pagos/:id/anular | POST /pagos/:id/anulacion | pagos.anular → cobros.anular |
| PATCH /pagos/:id/verificacion | POST /pagos/:id/verificacion | pagos.verificar → cobros.verificar |
| PATCH /cargos/:id/anular | POST /cargos/:id/anulacion | cargos.anular → cobros.anular |
| POST /conexiones/:id/suspender | POST /conexiones/:id/suspension | conexiones.estado → cobros.suspender |
| POST /conexiones/:id/reconectar | POST /conexiones/:id/reconexion | conexiones.estado → cobros.suspender |
| GET /pagos y /pagos/:id | Mismas rutas | pagos.ver → cobros.ver |
| GET /conexiones/:id/cargos | Se conserva hasta Fase 2 | cargos.ver → cobros.ver |
| POST /conexiones/:id/cargo-pegue, /cargos-anticipados | Mismas rutas | cargos.crear → cobros.editar |
| POST /mensualidades/generar | Misma ruta | mensualidades.generar → cobros.editar |

Abonados y conexiones conservan sus permisos; activar/cancelar conservan `conexiones.estado`. Finanzas y Servicio incorporan `ver/editar` al catálogo sin habilitar endpoints. Roles desconocidos siguen sin permisos; RBAC dinámico pendiente.

`POST /pagos`: `{ conexionId, monto, metodo, referenciaComprobante?, fecha?, cuentaId?, anticipar?, serie?, numeroRecibo?, descripcion? }`; respuesta 201 `pagoDetalleSchema` de `contratos.ts`. `referencia` y `fechaPago` no son campos de entrada. La lista acepta `conexionId, metodo, estado, estadoVerificacion, desde, hasta, q, limit, offset`. El detalle y las acciones devuelven los campos de pago, metadatos y líneas del contrato. Importes con dos decimales como texto, fechas civiles `AAAA-MM-DD`, instantes ISO con zona y nulos explícitos.

Las tres listas devuelven `{ items, total }`, con total filtrado incluso si `offset` deja la página vacía; orden por fecha e ID descendentes. Suspensión responde solo `{ suspensionId }`. Reconexión responde `{ reconectada, mensualidadesAdeudadas, deudaMensualidades, cargoReconexionId, saldoReconexion }`: `reconectada:false` es respuesta de negocio 200. Anulaciones exigen `{ motivo }`; verificación `{ aprobado }`.

**Reintentos (D4):** no hay soporte de `Idempotency-Key`. Frontend debe conservar un `numeroRecibo` explícito y la misma serie para reintentar la misma operación. Un recibo repetido en la junta responde 409 sin duplicar el pago; no devuelve el éxito anterior. Sin número explícito, cada envío puede registrar un pago distinto. Deshabilitar el botón durante el envío y conciliar el resultado tras incertidumbre de red. Una idempotencia persistente requiere contrato y entrega del DBA.

## Para qué (qué desbloquea)
Integración de pagos, acciones de Cobros y listas sin traducciones de nombres o formas. El mensaje `Ruta no encontrada:` de los 404 permanece intacto para detectar módulos no disponibles.

## Impacto si se hace / riesgos
Las rutas anteriores ya no existen; deben cambiarse método y URL juntos. La autorización continúa en servidor con junta y cuenta activa; mostrar controles según permisos no sustituye la guardia. Verificar fechas y ausencia de coerción monetaria en cliente.

## Impacto si no se hace
Consumidores de rutas retiradas recibirán 404; consumidores de arrays sin envelope no podrán paginar correctamente. Un reintento sin recibo estable puede duplicar una operación válida.

## Criterios de aceptación
- Consumir exclusivamente rutas nuevas, envelopes y campos de `contratos.ts`; comprobar recibo duplicado 409 y actualización de estado tras acciones.
- Confirmar 401 sin sesión/cuenta inactiva, 403 sin permiso/junta ajena y 400 por entrada inválida. Mantener tratamiento de errores `{error:{code,message,details?}}`.
- Diferidos a Fase 2: GET /cargos y su detalle global, vista previa de mensualidades, morosos, listado de suspensiones, pagos por verificar y vista de conexiones de Cobros. La ruta anidada de cargos se conserva mientras tanto. Tarifa por conexión, Finanzas y Servicio quedan para fases posteriores.
- CI verde y aceptación QA pendientes; esta solicitud queda pendiente de respuesta e integración de Frontend.

## Referencias (archivos, V#, T#)
- Plan aprobado `docs/analisis/backend/2026-11-12T10-54-19-plan-fase1-alineacion-contratos-frontend.md`, D1–D7, T1–T6.
- Contratos y solicitudes `Frontend/src/lib/modulos/contratos.ts`, `docs/solicitudes/backend/2026-11-12T05-53-30-convenciones-y-permisos-modulos-figma.md`, `2026-11-12T05-53-31-contratos-cobros.md`; leídos de `origin/develop`, sin integrar cambios.
- `Backend/src/modules/operacion/`, `Backend/test/fase1-contratos.test.ts`, `Backend/test/operacion-flujo.test.ts`, `Backend/test/operacion-concurrencia.test.ts`; V4, V7, V14, V23.
- Propuesta `docs/analisis/backend/2026-11-12T07-03-20-propuesta-spec-s2.md`: pendiente de confirmación; RBAC propuesto como T33 y aceptación externa T24 pendiente.
