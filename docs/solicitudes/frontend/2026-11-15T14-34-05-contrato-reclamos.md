# Conectar reclamos, solicitudes y consultas con la API
- Fecha y hora (ISO completo): 2026-11-15T14:34:05-06:00
- De (área / persona): Backend / implementación del plan aprobado por el responsable
- Para (área): Frontend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-16T08:24:44-06:00. Pestaña de conexión integrada: categoría/tipo, cuatro estados, permisos independientes, foto binaria y conservación ante 409. B49 corregida por DBA en tres ramas, referencia varchar(500); alta/PATCH distribucion sin truncar verdes. Cierre 17/17 E2E y 19/19 Backend. Implementado y verificado localmente; CI remoto, despliegue y aceptación QA pendientes.

## Qué se necesita

Conectar la pantalla de reclamos, solicitudes y consultas al módulo `Backend/src/modules/reclamos/`. API implementada localmente; despliegue condicionado a que el DBA aplique el script 019 del punto 8 de la solicitud única en cada entorno (V56, T36). Esta solicitud no autoriza desplegar ni cambia pantallas.

### Correspondencia con la pantalla actual

- «Tipo» (Reclamo, Solicitud, Consulta) corresponde a `categoria` (`reclamo`, `solicitud`, `consulta`).
- Incorporar un campo separado para el `tipo` del problema: `fuga`, `sin_agua`, `calidad`, `cobro`, `derrame`, `valvula`, `distribucion`, `otro`.
- Estados: `abierto`, `en_proceso`, `resuelto`, `rechazado`. No existe «Cerrado» en el contrato; distinguir resuelto y rechazado.
- Una sola foto opcional por registro. Reemplazarla usa el mismo PUT; no hay colección ni ruta para borrar fotos.
- Mostrar/ocultar acciones según `reclamos.ver`, `reclamos.crear`, `reclamos.responder` y agrupar estos tres códigos en el panel de roles. El Backend comprueba permisos en cada petición. El catálogo total pasa de 29 a 32; no hay concesión automática a operadores por su nombre de rol.

### Rutas y permisos

Rutas relativas a `API_PREFIX`, bajo `/juntas/:juntaId`; todas requieren `Authorization: Bearer <accessToken>`. IDs enteros positivos. Usar la junta autorizada del contexto.

| Método y ruta | Permiso | Éxito |
|---|---|---|
| `GET /reclamos` | `reclamos.ver` | 200 lista |
| `GET /reclamos/:registroId` | `reclamos.ver` | 200 detalle |
| `POST /reclamos` | `reclamos.crear` | 201 detalle |
| `PATCH /reclamos/:registroId` | `reclamos.crear` | 200 detalle |
| `POST /reclamos/:registroId/respuesta` | `reclamos.responder` | 200 detalle |
| `GET /reclamos/:registroId/foto` | `reclamos.ver` | 200 binario o 404 |
| `PUT /reclamos/:registroId/foto` | `reclamos.crear` | 200 detalle |

### Lista

`GET /reclamos?categoria&tipo&estado&conexionId&q&desde&hasta&limit&offset`

- Categoría, tipo y estado usan los catálogos indicados. `conexionId` filtra por una conexión. IDs y paginación se coercionan únicamente en query.
- `q`: texto recortado de 1–100 caracteres; búsqueda literal, sin comodines, en descripción, código de conexión y nombre completo del abonado. `%`, `_` y `\` se buscan literalmente.
- `desde`, `hasta`: fechas reales `AAAA-MM-DD`, inclusivas en la fecha civil de Honduras. Rango invertido → 400. Por ejemplo, `2026-11-13T02:00:00Z` corresponde al día `2026-11-12` de la junta.
- `limit`: 1–100, inicial 25; `offset` ≥ 0, inicial 0. Orden `fecha DESC, reclamo_id DESC`.
- Respuesta `{items: Detalle[], total: number, resumen: {abiertos: number, enProceso: number, resueltos: number, rechazados: number}}`.
- `total` usa los mismos filtros incluso si la página está vacía; `resumen` cuenta **toda la junta**, independiente de filtros y paginación. Query con campos desconocidos → 400.

### Detalle (también cada ítem de lista)

```ts
type Detalle = {
  reclamoId: number;
  conexionId: number | null;
  conexionCodigo: string | null;
  abonadoNombre: string | null;
  categoria: 'reclamo' | 'solicitud' | 'consulta';
  tipo: 'fuga' | 'sin_agua' | 'calidad' | 'cobro' | 'derrame' | 'valvula' | 'distribucion' | 'otro';
  descripcion: string;
  estado: 'abierto' | 'en_proceso' | 'resuelto' | 'rechazado';
  fecha: string;
  respuesta: string | null;
  fechaRespuesta: string | null;
  respondidoPor: number | null;
  usuarioId: number;
  tieneFoto: boolean;
  datosFormulario: Record<string, string | number | boolean>;
};
```

Nulos siempre explícitos; instantes ISO con zona (`-06:00`), sin convertir fechas civiles a UTC. No hay foto/base64/URL de imagen en el JSON. `usuarioId` identifica al registrador; no se inventa nombre de usuario. Foto y JSON llevan `Cache-Control: no-store`.

### Alta y edición

Alta, JSON estricto:

```json
{"categoria":"reclamo","tipo":"fuga","descripcion":"Fuga frente a la vivienda","conexionId":123,"datosFormulario":{"canal":"oficina","urgente":true}}
```

Obligatorios: `categoria`, `tipo`, `descripcion`. Descripción recortada de 1–500 caracteres. `conexionId` es número positivo o `null`, opcional. Omitirlo crea sin conexión y toma la junta de la ruta. Conexión ajena o inexistente → 404. `datosFormulario` opcional (inicial `{}`): objeto plano de hasta 20 claves, valores texto hasta 200 caracteres, número finito o booleano; no acepta arrays, objetos anidados ni valores `null`.

PATCH acepta solo esos cinco campos, todos opcionales, con al menos uno presente. `conexionId:null` desvincula; `datosFormulario` reemplaza el objeto completo. Solo se edita en `abierto`; otro estado → 409. No enviar `estado`, `usuarioId`, `juntaId`, fechas ni foto en alta/edición. El servidor fija `abierto`, el actor y la fecha al crear.

### Respuesta y ciclo de estados

`POST /reclamos/:registroId/respuesta`, JSON estricto:

```json
{"estado":"resuelto","respuesta":"Fuga reparada y suministro restablecido"}
```

| Desde | Destinos permitidos |
|---|---|
| `abierto` | `en_proceso`, `resuelto`, `rechazado` |
| `en_proceso` | `resuelto`, `rechazado` |
| `resuelto`, `rechazado` | Ninguno |

Repetir estado o intentar reabrir → 409. `resuelto` y `rechazado` exigen `respuesta` recortada de 1–500 caracteres; si falta → 400. `en_proceso` la acepta opcional. En estados finales, el servidor fija `respondidoPor` y `fechaRespuesta`. En proceso con texto fija respuesta/actor y deja fecha en `null`; sin texto, los tres quedan `null`. Ante 409 refrescar el detalle: otra petición pudo cambiar el estado. No hay reapertura ni notificaciones al abonado en este contrato.

### Foto binaria

PUT con cuerpo binario crudo (no multipart ni JSON), `Content-Type: image/jpeg`, `image/png` o `image/webp`, máximo 2 MiB (2 097 152 bytes), comprobado por firma. Solo `abierto` o `en_proceso`; finales → 409. Guardado independiente del alta; si falla conservar el ID del reclamo creado y permitir reintentar únicamente la foto.

GET devuelve los mismos bytes con MIME detectado, `Cache-Control: no-store` y `X-Content-Type-Options: nosniff`; sin foto → 404. Descargar mediante petición autenticada y crear/revocar una URL temporal de Blob; una etiqueta `img` con URL directa no añade bearer. No guardar imagen en caché compartida entre juntas.

### Errores

Formato `{error:{code,message,details?}}`. 400 entrada/firma inválida; 401 sesión no válida o cuenta inactiva; 403 sin permiso/junta ajena; 404 recurso o conexión inexistente **en la junta** o sin foto; 409 transición/edición/foto no permitida; 413 foto excesiva; 415 tipo no admitido; 429 límite; 500 error interno genérico. No se exponen mensajes PostgreSQL. Conservar datos y permitir reintento ante fallo, evitar doble envío y descartar respuestas del contexto anterior al cambiar junta (V14, V15).

## Para qué (qué desbloquea)

Retirar los datos de demostración de esta pantalla y registrar, consultar y responder solicitudes reales con aislamiento por junta y capacidades separadas.

## Impacto si se hace / riesgos

Se requiere adaptar categoría/tipo, estados, fotografía única y roles. La API valida el ciclo bajo bloqueo de fila y audita cada cambio en la misma transacción sin texto completo ni imagen. Probar conflictos de edición/respuesta y el caso alta exitosa con foto fallida.

## Impacto si no se hace

La pantalla seguirá mostrando datos de demostración y no consumirá el módulo implementado. Esta integración y su QA quedan pendientes en el carril Frontend.

## Criterios de aceptación

- Consumir las siete rutas con sesión, junta y permisos vigentes; acciones ocultas cuando falte su permiso.
- Listas con filtros, paginación, total filtrado y resumen global, incluyendo página vacía.
- Formularios de alta/edición con categoría y tipo separados; solo abiertos editables; respuesta obligatoria para resolver/rechazar, sin opción de reabrir.
- Una foto con límites y MIME correctos; descarga autenticada y reemplazo, sin imágenes JSON ni datos de otra junta.
- Estados carga/vacío/error/éxito/reintento, conservación de campos, teclado, foco y contraste AA; comprobar 400/401/403/404/409/413/415 y cambio de junta.
- QA con API real después de la carga 019 del DBA, sin declarar aceptación basándose solo en pruebas locales de Backend.

## Referencias (archivos, V#, T#)

- `Backend/src/modules/reclamos/`, `Backend/test/reclamos-integration.test.ts`, `Backend/test/reclamos-schema.test.ts`.
- `SPEC.md`: I.reclamos, I.operacion.permisos, V4, V7, V14, V15, V38, V56, V62, T36.
- [Plan aprobado](../../analisis/backend/2026-11-15T13-26-45-plan-reclamos-backend.md).
- [Solicitud DBA única, punto 8 / script 019](../dba/2026-11-15T13-06-45-solicitud-unica-dba.md).
