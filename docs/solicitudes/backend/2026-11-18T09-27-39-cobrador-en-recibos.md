# Quién registró el cobro (nombre y rol) en el detalle de un pago
- Fecha y hora (ISO completo): 2026-11-18T09:27:39-06:00
- De (área / persona): Frontend (pedido por el responsable del proyecto)
- Para (área): Backend (con una pregunta al DBA, abajo)
- Urgencia: baja
- Estado: atendida
- Resolución: 2026-11-19 — implementada localmente: `registradoPor {primerNombre, primerApellido, rol|null}` en alta, detalle y lista de pagos, con el rol vigente activo en la junta del pago (decisión del responsable: rol vigente por ahora, sin DBA). La instantánea del rol al cobrar queda diferida (columnas en `pagos`, solicitud al DBA para después). Contrato publicado en `frontend/2026-11-19T03-45-00-contrato-registrado-por-en-recibos.md`.

## Qué se necesita

El recibo debe mostrar **quién firma o sella**: el **primer nombre y el primer apellido** de la persona que registró el cobro y su **rol** en la junta («Administrador», «Tesorero»…), **nunca su usuario**. Hoy el detalle del pago (`GET /juntas/:juntaId/pagos/:registroId`, y la respuesta de `POST /juntas/:juntaId/pagos`) trae solo `usuarioId`, sin nombre ni rol.

Se pide agregar a `pagoDetalleSchema` (y a los ítems de la lista, si no pesa) un campo **`registradoPor`**:

```json
"registradoPor": { "primerNombre": "María", "primerApellido": "Reyes", "rol": "Administrador" }
```

- `primerNombre` y `primerApellido` salen de la cuenta que registró el cobro (`pagos.usuario_id`); no se incluyen segundo nombre, segundo apellido, usuario, DNI ni correo.
- `rol`: el nombre del rol (o los roles, separados por « · ») que esa cuenta tenía **en la junta del pago**. Para el superadmin exacto, «Superadministrador».
- Nulo explícito cuando no se pueda resolver (por ejemplo cuenta eliminada), nunca un valor inventado. Sigue la convención del contrato de pagos: nulos explícitos.
- Se entrega a cualquiera que pueda leer el pago (`cobros.ver`); no exige `usuarios.ver` ni `roles.ver`. El dato es mínimo y se muestra de todos modos en el recibo impreso.

## Cómo lo resuelve Frontend hoy (y por qué no alcanza)

`Frontend/src/hooks/use-firmante-recibo.ts`: si el cobro lo registró la cuenta en sesión, toma nombre y rol de la sesión; si lo registró otra persona, consulta `GET /juntas/:id/usuarios/:id` y la lista de roles **solo si la cuenta tiene `usuarios.ver` y `roles.ver`**. Un tesorero sin esos permisos que abre un recibo hecho por otra persona obtiene el recibo **sin firmante**, y el PNG que descarga o comparte sale incompleto. Con `registradoPor` Frontend elimina esa resolución y siempre imprime lo mismo.

## Para qué (qué desbloquea)

Recibos completos y consistentes para cualquier cuenta con `cobros.ver`, incluido el PNG que se descarga o se comparte, sin depender de permisos de administración.

## Impacto si se hace / riesgos

- **Qué rol se muestra:** el rol **vigente** de la cuenta o el que tenía **al registrar el cobro**. Un recibo antiguo cambia de rol si la persona cambia de cargo. Un recibo contable debería conservar el cargo con que se firmó; eso exige una **instantánea** (ver pregunta al DBA). Recomendación: instantánea; mientras tanto, rol vigente y documentarlo.
- Datos personales mínimos (nombre y apellido) expuestos a quien ya puede ver el recibo; no se expone usuario ni identificadores.
- Una consulta o `JOIN` más en las rutas de pagos (la lista no debería arrastrarlo si pesa; basta el detalle).
- El contrato Zod de Frontend (`pagoDetalleSchema` en `Frontend/src/lib/modulos/contratos.ts`) lo importan pruebas de Backend: el campo nuevo debe publicarse junto con el contrato de Frontend.

## Impacto si no se hace

El recibo imprime el firmante solo cuando el cobro es de la cuenta en sesión o la cuenta es administradora. Para el resto, el recibo sale sin firmante.

## Pregunta al DBA (si se elige la instantánea)

¿Se agregan a `pagos` columnas `registrado_por_nombre varchar(150)`, `registrado_por_apellido varchar(150)` y `registrado_por_rol varchar(150)`, llenadas por `fn_registrar_pago` al insertar (a partir de `usuarios` y `usuarios_roles`/`roles` de la junta)? Las filas anteriores quedarían en `NULL` (el contrato ya admite nulo) o se rellenan con el rol vigente en una migración. Se enviará solicitud al DBA solo si Backend confirma esta opción; no se aplica nada contra Neon (RULES §2.3).

## Criterios de aceptación

- `registradoPor` presente en el detalle del pago con `primerNombre`, `primerApellido` y `rol`, sin segundo nombre ni usuario, y con nulos explícitos cuando no se pueda resolver.
- Una cuenta con solo `cobros.ver` (sin `usuarios.ver` ni `roles.ver`) lo recibe; un pago de otra junta sigue devolviendo 404 (V4).
- Pruebas negativas: el campo nunca incluye usuario, DNI, correo ni hash; un cambio de rol posterior no altera el recibo si se elige la instantánea; el pago anulado conserva el dato.
- Contrato Frontend publicado en `docs/solicitudes/frontend/` y, al integrarse, Frontend retira `use-firmante-recibo.ts` en favor del campo.

## Referencias

`Frontend/src/hooks/use-firmante-recibo.ts`, `Frontend/src/lib/recibo.ts` (`Firmante`, `armarRecibo`), `Frontend/src/components/cobros/recibo-drawer.tsx`; `Backend/src/modules/operacion/pagos.{schema,repository}.ts` (`usuarioId`); `Backend/src/db/generated-development/schema.ts` (`pagos.usuario_id`, `usuarios`, `usuarios_roles`, `roles`); SPEC V4, V34, V35, I.operacion.pago.output; solicitud relacionada `docs/solicitudes/backend/2026-11-18T09-10-09-firma-sello-recibos.md`.
