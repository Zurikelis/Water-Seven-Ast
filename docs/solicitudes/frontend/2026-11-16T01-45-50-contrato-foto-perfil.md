# Contrato de foto de perfil privada
- Fecha y hora (ISO completo): 2026-11-16T01:45:50-06:00
- De (área / persona): Backend / ejecución del plan del responsable
- Para (área): Frontend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-16T08:24:44-06:00. Mi perfil permite vista previa, guardar y quitar; menú y usuarios piden URL bajo demanda y renuevan. Validación y reintento con almacenamiento en memoria; error opcional no bloquea perfil. 9/9 Backend; cuatro E2E en suite final. Implementado y verificado localmente; CI remoto, despliegue y aceptación QA pendientes.

## Qué se necesita

Conectar la foto de perfil con estas rutas bajo API_PREFIX, siempre con bearer vigente:

| Ruta | Acceso y respuesta |
|---|---|
| PUT `/auth/me/foto` | Propia cuenta; binario crudo JPEG/PNG/WebP; 200 `{url,expiraEn,actualizadaEn}` |
| GET `/auth/me/foto` | Propia cuenta; 200 `{url,expiraEn}` o 404 |
| DELETE `/auth/me/foto` | Propia cuenta; 204 |
| GET `/usuarios/:usuarioId/foto` | Superadmin o usuarios.ver en junta común; 200 `{url,expiraEn}` o 404 |
| DELETE `/usuarios/:usuarioId/foto` | Solo superadmin; 204 |

No multipart, JSON ni base64. Content-Type image/jpeg, image/png o image/webp; 1–2097152 bytes y firma coincidente. El servidor genera la clave; no enviar nombre de archivo ni URL de cliente. Error 415 tipo no admitido, 413 demasiado grande, 400 vacío/firma falsa, 401 sesión inválida, 403 permiso/cambio inicial pendiente, 404 foto ausente o sin junta común. Cuenta desactivada conserva su foto para quienes están autorizados.

URL firmada privada de **5 minutos**; `expiraEn` es un instante ISO con zona. Pedir una URL nueva al mostrar la foto y cuando caduque, sin guardarla como enlace permanente ni enviarla a telemetría/logs. Las lecturas de usuarios no incluyen fotos ni URL. Cache-Control no-store; descartar URL y datos al cambiar cuenta/junta. La imagen puede usar la URL firmada en `img` durante su vigencia, sin adjuntar bearer al almacenamiento.

Formato de errores `{error:{code,message,details?}}`. Sin configuración de almacenamiento: **503 ALMACENAMIENTO_NO_CONFIGURADO**, el resto de la API sigue operativo. Fallo de almacenamiento: **502 ALMACENAMIENTO_NO_DISPONIBLE**, sin detalles privados. Si falla borrar un objeto antiguo después del commit, la actualización continúa siendo éxito: mostrar la foto nueva. No revertir la interfaz por avisos técnicos de limpieza.

## Para qué (qué desbloquea)

Reemplazar iniciales por foto en mi-perfil y consultar foto autorizada bajo demanda; no incorporar URLs a listas de usuarios.

## Impacto si se hace / riesgos

Preparar vista previa, estados de carga/error/reintento y confirmación al quitar. La URL es temporal y quien la posea puede usarla hasta que expire; no compartirla. Requiere script 021 y variables AWS_* de la rama en Render. Implementado localmente con almacenamiento falso; servicios reales y QA pendientes.

## Impacto si no se hace

Se mantienen las iniciales y no se consume la nueva API.

## Criterios de aceptación

- Subir, consultar, reemplazar y borrar propia foto; superadmin puede borrar ajena y administrador no.
- Refrescar URL al mostrarla y al vencer; sin URL en logs ni caché compartida entre juntas.
- Validar límite/tipo en UX y mostrar errores seguros del servidor conservando edición; comprobar 400/401/403/404/413/415/502/503.
- Foto ausente muestra iniciales; almacenamiento ausente no bloquea el resto de la pantalla.
- Teclado, foco, nombres accesibles y contraste; QA con API integrada después de configurar el entorno.

## Referencias (archivos, V#, T#)

- `Backend/src/modules/foto-perfil/`; `Backend/test/foto-perfil.test.ts`, `foto-perfil-storage.test.ts`.
- SPEC I.foto_perfil, V2, V7, V8, V38, V66.
- [Solicitud DBA original](../dba/2026-11-13T12-48-41-almacenamiento-foto-de-perfil.md), reemplazada por solicitud única (punto 6).
