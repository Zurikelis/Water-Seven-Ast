# Precisar errores de unicidad al aceptar invitaciones
- Fecha y hora (ISO completo): 2026-11-16T01:28:43-06:00
- De (área / persona): Backend / revisión del plan de invitaciones
- Para (área): DBA
- Urgencia: media
- Estado: pendiente

## Qué se necesita

Revisar la captura `unique_violation` de `sp_invitacion_aceptar` del 022. Solo reconoce `usuarios_usuario_key` como IV004; una colisión con `ux_usuarios_usuario_norm` (DEMO.ROOT frente a demo.root) acaba en IV002, presentado como correo existente aunque el correo invitado esté libre. El duplicado de `ux_usuarios_dni` también se transforma en IV002, sin distinguirlo del correo.

Backend comprueba usuario normalizado y DNI antes de llamar a la función, sin revelar titulares. Sigue existiendo una ventana concurrente donde la restricción manda y el código IV002 no distingue la causa. No se propone modificar ni ejecutar la referencia desde Backend.

## Para qué (qué desbloquea)

Mensajes precisos ante colisiones concurrentes de usuario o DNI al aceptar una invitación.

## Impacto si se hace / riesgos

El DBA puede ampliar el diagnóstico de CONSTRAINT_NAME conservando rollback y bloqueo. Coordinar el código seguro para DNI con Backend; nunca incluir datos del titular.

## Impacto si no se hace

La transacción seguirá protegida y devolverá 409, pero en una carrera el mensaje puede atribuir al correo una colisión de usuario/DNI. El precheck cubre los casos ya existentes.

## Criterios de aceptación

- Usuario exacto o normalizado duplicado produce IV004 sin cuenta ni invitación parcialmente aceptada.
- DNI duplicado produce un conflicto seguro y distinguible del correo, también bajo concurrencia.
- IV001/IV002/IV003/IV005 mantienen su contrato; pruebas locales y aplicación por DBA en las ramas autorizadas.

## Referencias (archivos, V#, T#)

- `Backend/database/reference/development-behavior.sql`: sp_invitacion_aceptar.
- `Backend/src/modules/invitaciones/invitaciones.service.ts`; `Backend/test/invitaciones-integration.test.ts`.
- SPEC V65; plan invitaciones 2026-11-16T00-30-41.
