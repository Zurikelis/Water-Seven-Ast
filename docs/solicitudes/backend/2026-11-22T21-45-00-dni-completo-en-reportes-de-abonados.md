# DNI completo (opcional) en los reportes de Abonados
- Fecha y hora (ISO completo): 2026-11-22T21:45:00-06:00
- De (área / persona): Frontend
- Para (área): Backend
- Urgencia: baja
- Estado: pendiente
- Resolución: —

## Qué se necesita
El reporte de Abonados (piloto, botón «Reportes») pidió una opción para imprimir los datos personales completos o enmascarados. El teléfono y el correo ya llegan completos desde la API y el reporte los maneja. **El DNI no**: `GET /juntas/:juntaId/abonados` (lista y detalle) y `GET /juntas/:juntaId/morosos` lo devuelven siempre enmascarado (`maskDni`, decisión QA M-10 / B58), así que Frontend no puede mostrarlo completo.

Se pide decidir y, si se aprueba, publicar una de estas vías:
1. **Permiso propio** (por ejemplo `abonados.dni`, alta solo por migración del DBA) y un parámetro o endpoint de lectura que devuelva el DNI completo únicamente a quien lo tenga, en la junta del recurso.
2. **Endpoint de exportación** para reportes (padrón y mora) que devuelva los campos completos con el mismo permiso y límite de filas mayor al de las listas (hoy 100 por petición; el reporte recorre páginas y se detiene en 2 000 filas).

En cualquiera de las dos, valorar **auditar** quién generó un reporte con datos personales completos (acción, junta y cantidad de filas, nunca los datos).

## Para qué (qué desbloquea)
Que el modal de reportes ofrezca «Mostrar el DNI completo» además de «Mostrar el teléfono completo». Hoy el modal dice que el DNI siempre sale enmascarado, porque el servidor no lo entrega.

## Impacto si se hace / riesgos
Es un dato personal: el permiso, el aislamiento entre juntas, la auditoría y las pruebas negativas (RULES §6 y §9) son obligatorios. Un nuevo permiso exige migración del DBA y actualizar `knownPermissions` (SPEC V56). Sin cambios en las listas existentes: el enmascarado actual sigue siendo el predeterminado.

## Impacto si no se hace
Los reportes siguen mostrando el DNI enmascarado (`0801-••••-•••••`), igual que las pantallas. Es el comportamiento seguro y ya está probado; solo se pierde la opción de imprimirlo completo.

## Criterios de aceptación
- Sin el permiso nuevo (o con el DNI enmascarado por defecto), el servidor nunca devuelve el DNI completo; con él, solo en la junta del recurso.
- Prueba negativa: rol sin permiso y junta ajena reciben 403 o el DNI enmascarado.
- Si se audita: el evento no contiene DNI ni otros datos personales.
- Contrato publicado para Frontend con el nombre del permiso o del parámetro.

## Referencias (archivos, V#, T#)
`Frontend/src/components/reportes/reporte-abonados.tsx` (sección «Datos personales»), `Frontend/src/lib/reportes/abonados.ts`, `Backend/src/modules/operacion/abonados.repository.ts` (`masked`), `Backend/src/modules/cobros/morosos.repository.ts`, SPEC V58 y B58, V23 y V56.
Pendientes de la misma tanda, para decidir con Backend: filtros de fecha de registro y de tercera edad en `GET /abonados`, y un límite mayor por petición o exportación (el filtro por fecha hoy se aplica en el navegador sobre todos los datos cargados).
