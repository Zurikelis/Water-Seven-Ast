# Bitácora: módulo, resumen por actor y consulta de recurso
- Fecha y hora (ISO completo): 2026-11-19T10:10:51-06:00
- De (área / persona): Backend / responsable del proyecto
- Para (área): Frontend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-19 — API y consumo de la pantalla implementados localmente en la misma tarea por autorización expresa de ambos carriles. Pruebas enfocadas y E2E locales aprobadas; aceptación del equipo QA y despliegue pendientes.

## Qué se necesita

Contrato entregado e integrado en `Frontend/src/pages/bitacora.tsx` y `Frontend/src/lib/operaciones-api.ts`:

- `GET /juntas/:juntaId/bitacora` y `GET /bitacora` conservan el array y sus filtros actuales. Agregan `modulo` como filtro exacto opcional (1–60 caracteres) y campo de salida por evento. La ruta global sigue siendo solo superadmin.
- `registroId` se transmite como texto decimal positivo hasta `9223372036854775807`. Nunca convertir a `Number`. En la pantalla, elegir tabla al consultar un registro evita mezclar entidades con el mismo número.
- Nuevos `GET /juntas/:juntaId/bitacora/resumen` y `GET /bitacora/resumen`. Mismos filtros (`usuarioId`, `accion`, `tabla`, `registroId`, `modulo`, `desde`, `hasta`). `limit` 1–100 (defecto 25), `offset` 0–1000000 (defecto 0); aquí paginan actores.
- Respuesta: `{totalEventos,totalActores,porActor:[{usuarioId:number|null,eventos,primeraActividad,ultimaActividad}]}`. Fechas ISO con zona. Orden: eventos DESC y usuarioId ASC, null al final. Totales independientes de la página; sin coincidencias: ceros y array vacío. Actor null agrupa eventos sin usuario y cuenta como grupo, sin atribuirlos a una persona.
- Lista y resumen usan peticiones independientes; puede entrar actividad entre ambas. La pantalla pide cinco actores por página y permite filtrar por una persona desde el resumen.
- Seguridad local: `bitacora.ver`, sesión/cuenta/junta/rol vigentes, aislamiento por junta; global solo superadmin. Error no se convierte en cero: muestra causa y reintento. Cambio de junta descarta filtros, resumen y detalle previos.

### Módulos

Tiene prioridad `detalle.module` cuando es texto no vacío. Para registros históricos sin módulo se usa este mapa de tablas; no se modifica la historia:

| Módulo | Tablas de respaldo |
|---|---|
| cobros | pagos, pago_detalle, cargos, suspensiones, reconexiones |
| finanzas | cuentas_bancarias, movimientos, saldos_bancarios, categorias_financieras, mapeo_cargo_categoria |
| operacion | abonados, conexiones, conexion_estado_historial |
| catalogos | sectores, calles, tipos_tarifa, tarifas, distribucion_programada |
| security | usuarios, usuarios_roles, roles, roles_permisos, auth_sesiones, auth_recuperaciones |
| juntas | juntas |
| sello_recibo | juntas_sellos |
| foto_perfil | usuarios_fotos |
| invitaciones | invitaciones, invitaciones_roles |
| registro | solicitudes_registro_junta |
| reclamos | reclamos |
| servicio | mantenimientos, interrupciones |
| sin_clasificar | resto sin módulo explícito |

Un evento histórico de suspensión en `conexiones` puede clasificarse como `operacion`; la tabla no permite inferir siempre el módulo de negocio. Los módulos explícitos desconocidos se conservan y se pueden filtrar por API, aunque la pantalla ofrece los conocidos.

### Privacidad y trazabilidad

No agregar nombres de usuario, DNI, correos ni montos al resumen. Detalle sigue con proyección permitida (`module`, `fields`, `roleIds`, `active`), ampliada únicamente con `tipoCargo`: identifica el recurso de mapeo contable, cuya clave es textual. En estos eventos `registroId` es null; no confundir con el ID de categoría asignada.

Los eventos nuevos de gasto y saldo apuntan al movimiento y saldo propios, respectivamente. Los eventos históricos con ID incorrecto no se reescriben. Los cargos anticipados dejan `GENERAR_CARGOS_ANTICIPADOS` sobre `conexiones`, registroId de la conexión, en la misma transacción.

## Para qué (qué desbloquea)
Revisar actividad del tesorero u otra cuenta por persona, módulo y recurso. Aporta trazabilidad; no implementa separación de funciones ni cambia quién verifica o anula un pago (T3).

## Impacto si se hace / riesgos
API aditiva sin DDL ni dependencia nueva. El resumen agrupa el historial filtrado: no se hicieron mediciones sobre volumen real; cualquier índice nuevo corresponde al DBA. El inventario de auditoría clasifica rutas y referencia suites; su prueba de OpenAPI por sí sola no demuestra ejecución de cada operación.

## Impacto si no se hace
La interfaz no puede mostrar conteos de toda la consulta ni segmentar por módulo; el número de filas de la página no representa el total.

## Criterios de aceptación
- Filtro por módulo y consulta por tabla/ID sin pérdida de precisión.
- Resumen de todos los eventos filtrados, paginación independiente de actores y de eventos.
- Sin permiso o al cambiar de junta no se muestran datos previos.
- Carga, error y reintento sin métricas inventadas.
- Abrir detalle por teclado; móvil sin desbordamiento de filtros.
- Regresión de filtros, paginación y exportación de la página actual.

## Referencias (archivos, V#, T#)
`Backend/src/modules/bitacora/`, `Backend/test/bitacora-consulta.test.ts`, `Backend/test/auditoria-cobertura.ts`, `Backend/test/finanzas-auditoria.test.ts`, `Frontend/e2e/bitacora.spec.ts`; SPEC V4, V7, V14, V26, V29, V59, V67; plan T2 en `docs/analisis/backend/2026-11-19T09-50-15-plan-t2-y-verificacion-v59.md`.
