# Registro de juntas con aprobación
- Fecha y hora (ISO completo): 2026-11-12T23:17:36-06:00.
- De (área / persona): Backend / coordinación.
- Para (área): Frontend.
- Urgencia: media.
- Estado: atendida.
- Resolución: 2026-11-13T20:01:00-06:00. Integración implementada y verificada localmente en E4 del plan secuencial; aprobación con DNI obligatorio y consulta pública de disponibilidad. El interruptor de los entornos permanece apagado; correo real, despliegue y aceptación QA pendientes.

## Qué se necesita
Integrar el formulario público y la revisión del superadmin (ya con la tabla del DBA aplicada). El módulo está **siempre activo** cuando hay seguridad configurada; no existe interruptor de entorno. Las rutas siguientes llevan API_PREFIX si está configurado; en despliegue de un servicio usan `/api`.

| Método / ruta relativa | Acceso | Respuesta |
|---|---|---|
| POST /registro-juntas | Público | 202 `{message}` genérico |
| GET /solicitudes-registro?estado&q&limit&offset | Superadmin exacto | `{items,total}` |
| GET /solicitudes-registro/:solicitudId | Superadmin exacto | Solicitud |
| POST /solicitudes-registro/:solicitudId/aprobacion | Superadmin exacto | `{solicitud,juntaId,correoEnviado,aviso?}` |
| POST /solicitudes-registro/:solicitudId/rechazo | Superadmin exacto | Solicitud |

Formulario público estricto:

```json
{
  "junta": { "nombre": "Junta de ejemplo", "direccion": "Centro", "telefono": "99990000", "correo": "junta@example.test" },
  "solicitante": { "primerNombre": "Ana", "segundoNombre": "Maria", "primerApellido": "Lopez", "segundoApellido": "Perez", "correo": "solicitante@example.test" }
}
```

Solo nombre de junta, primer nombre, primer apellido y correo del solicitante son obligatorios. Nombres/apellidos 1–150; dirección hasta 250; teléfono hasta 20; correos válidos hasta 120. Campos opcionales se omiten; no se envían contraseñas, roles, estado, juntaId ni usuario elegido. El sistema crea `admin_j<N>` al aprobar, conforme al patrón del rol local. La contraseña se genera aleatoriamente y solo viaja en el correo de aprobación.

La respuesta 202 es idéntica si ya hay una solicitud pendiente del correo, una cuenta con ese correo o una junta con ese nombre. Esos casos no crean nada. No debe prometerse que se registró una fila ni que se envió correo. Hay límite de **3 peticiones por hora por IP**; la cuarta devuelve 429. Entrada inválida 400, cuerpo excesivo 413. Conservar datos ante error y permitir reintento de forma controlada.

Solicitud privada:

```text
{ solicitudId, junta:{nombre,direccion|null,telefono|null,correo|null},
  solicitante:{primerNombre,segundoNombre|null,primerApellido,segundoApellido|null,correo},
  estado:pendiente|aprobada|rechazada, fechaSolicitud:ISO-con-zona, ipSolicitud|null,
  resueltoPor|null, resueltoEn:ISO-con-zona|null, motivoRechazo|null, juntaId|null }
```

Lista: estado opcional; q busca nombre de junta, nombres/apellidos y correo; limit 1–100, inicial 25; offset inicial 0, máximo 1000000. Pendientes primero; fecha e ID ascendentes. Total conserva filtros sin depender de paginación. Correo/teléfono/IP solo se entregan a superadmin, sin permisos nuevos; admin de cualquier junta y roles desconocidos reciben 403.

Aprobación exige `{dni}`: DNI del administrador, texto de exactamente 13 dígitos, escrito por el superadmin al confirmar. El formulario público no pide DNI. DNI ausente o inválido devuelve 400; DNI ya registrado devuelve 409 seguro sin identificar a su titular. Solo desde pendiente; conflicto de DNI/nombre/correo/usuario o resolución previa devuelve 409 sin estado parcial. Junta, rol, administrador y auditorías se confirman juntos. El correo se intenta después del commit. `correoEnviado:false` conserva la aprobación y añade aviso «correo pendiente» para usar el reinicio administrativo existente; no intentar aprobar otra vez para reenviar. Este indicador informa el intento de la respuesta y no se guarda como nuevo estado en la tabla propuesta. La API nunca devuelve la contraseña temporal ni el hash.

Rechazo exige `{motivo}` con 1–200 caracteres. Solo desde pendiente; no crea junta ni usuario. No se envía el aviso opcional de rechazo en esta versión. Se puede presentar otra solicitud del mismo correo después del rechazo.

## Para qué (qué desbloquea)
Disponibilidad (adición E4): `GET /registro-juntas/disponibilidad` devuelve únicamente `{disponible:true}` sin autenticación cuando el módulo está habilitado; apagado responde 404. Sirve para presentar el formulario y el menú exclusivo del superadmin, sin leer solicitudes ni datos personales. No cambia el interruptor predeterminado.

Cambiar `/registro`, que actualmente redirige a `/login`, por un formulario real; añadir lista/detalle y acciones del superadmin. Los botones de la landing ya apuntan a esa pantalla. El administrador aprobado debe cambiar su contraseña al primer ingreso y queda aislado en su junta.

## Impacto si se hace / riesgos
Endpoint público limitado y respuesta genérica; sin cuentas hasta aprobación. Una aprobación doble crea una sola junta. El transporte de correo requiere SMTP y remitente autorizados y usa AUTH_FRONTEND_URL para la URL `/login`; no contiene enlaces con tokens. Entrega real de correo pendiente de aceptación.

## Impacto si no se hace
La ruta pública visual sigue redirigiendo al login. La API debe mantenerse apagada hasta contar con tabla DBA; no activar demostración ante un error real de recurso, permiso o almacenamiento.

## Criterios de aceptación
- Formulario sin contraseña, éxito genérico, manejo de 400/413/429 y conservación de edición.
- Solo superadmin accede a datos y acciones; 401 sin sesión/cuenta inactiva, 403 sin acceso, 404 de solicitud inexistente y 409 de estado/conflicto.
- Pantalla interpreta «correo pendiente» sin deshacer aprobación; nunca muestra credenciales de una respuesta API.
- Confirmar aceptación junto con DBA y QA antes de habilitar. Implementado localmente; CI y QA pendientes.

## Referencias (archivos, V#, T#)
Plan aprobado `2026-11-12T23-20-00-plan-registro-de-juntas.md`, T1–T6/D1–D11; `Backend/src/modules/registro/registro.*`; `Backend/test/registro-juntas.test.ts`; solicitud DBA de 22:57:00. V4, V7, V8, V9, V23, V24; propuesta de V16 pendiente, SPEC sin editar.
