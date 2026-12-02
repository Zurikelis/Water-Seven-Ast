# 409 con campo duplicado, búsqueda exacta de DNI en Caja y guardia de rutas (QA M-09, M-10, M-13)
- Fecha y hora (ISO completo): 2026-11-18T23:05:51-06:00
- De (área / persona): Backend (rama `fix/qa-backend-correcciones`)
- Para (área): Frontend
- Urgencia: media
- Estado: pendiente
- Resolución: —

## Qué se necesita
1. **409 por duplicado (B2, M-09).** En toda operación autenticada, un duplicado responde `409 {error:{code:'CONFLICT',message,details:{campo}}}`. `campo` es el nombre del campo del cuerpo enviado: `username`, `email`, `dni` (cuentas y abonados), `code` (roles), `nombre` (juntas, sectores, calles, tipos de tarifa y categorías), `codigo` (tipos de tarifa y conexiones), `numeroCuenta`, `fechaCorte` y `numeroRecibo`. Mostrar `message` junto al input de `details.campo`, conservando lo escrito (V15). Si no hay `details`, mostrar el mensaje general como hoy. Registro público e invitaciones no cambian (mensaje genérico, sin `details`).
2. **Caja (B5, M-10).** `GET /juntas/:juntaId/cobros/conexiones?q=` busca código y nombre por fragmento, pero el DNI **solo completo** (13 dígitos). El DNI llega como `0801-••••-•••••`, igual que en abonados, usuarios y morosos. Ajustar el texto de ayuda de `components/cobros/buscador-conexion.tsx:27` (por ejemplo: «Código, nombre o DNI completo del abonado…»).
3. **Guardia de rutas (B6, M-13).** Sin cambio de contrato: `/auth/me`, el login y el refresh ya entregan `user.superadmin` y `juntas[].permissions` de la junta activa, y `auth.can()` ya los usa. El servidor sigue respondiendo 403 sin permiso, y 401 cuando un cambio de rol invalida la sesión.

## Para qué (qué desbloquea)
Cierra M-09, M-10 y M-13 de QA del lado de la interfaz.

## Impacto si se hace / riesgos
Bajo: los campos son aditivos y una respuesta sin `details` mantiene el comportamiento actual.

## Impacto si no se hace
El formulario sigue mostrando un mensaje general sin señalar el campo, y la ayuda de Caja promete una búsqueda por DNI parcial que ya no existe.

## Criterios de aceptación
- Un correo repetido al crear una cuenta marca el campo Correo con el mensaje del servidor y conserva el resto del formulario.
- En Caja, el DNI parcial no encuentra nada, el DNI completo encuentra la conexión y la máscara es `0801-••••-•••••`.

## Referencias (archivos, V#, T#)
`Backend/src/errors/duplicados.ts`, `Backend/src/modules/operacion/caja-conexiones.repository.ts`, `docs/analisis/backend/2026-11-18T22-25-44-incidencias-qa-b2-b5-b6-b7.md`; V4, V15, V23, V58; SPEC T40.
