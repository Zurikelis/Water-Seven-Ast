# API para guardar y servir la firma o sello de la junta (recibos)
- Fecha y hora (ISO completo): 2026-11-18T09:10:09-06:00
- De (área / persona): Frontend (pedido por el responsable del proyecto)
- Para (área): Backend (depende de la solicitud al DBA `dba/2026-11-18T09-10-09-almacenamiento-firma-sello-junta.md`)
- Urgencia: baja
- Estado: atendida
- Resolución: 2026-11-19 — implementada localmente: `GET|PUT|DELETE /juntas/:juntaId/sello-recibo` y `GET .../imagen` (módulo `Backend/src/modules/sello-recibo/`), con validación del PNG sin dependencias nuevas, `cobros.ver` para leer y `juntas.editar` para cambiar, auditoría `CARGAR_SELLO_JUNTA` y `QUITAR_SELLO_JUNTA` sin bytes, clave ni hash, y compensación del objeto. Tabla `juntas_sellos` del DBA (development y qa; production pendiente) y bucket `SELLOS_BUCKET` (`sellos-juntas`). No se despliega en un entorno sin la tabla ni el bucket (SPEC T41). Contrato en `frontend/2026-11-19T05-00-00-contrato-sello-cuenta-version-y-suspension.md`.

## Qué se necesita

Tres rutas para que cada junta tenga **una firma o sello en PNG sin fondo** que se imprima en sus recibos, solo la imagen, sin línea ni nombre. Hoy Frontend lo guarda solo en el navegador (`localStorage`); este es el contrato que reemplazaría ese almacenamiento. Todas bajo `API_PREFIX`, con el mismo mecanismo de autorización, auditoría y errores del resto del módulo operativo.

| Ruta | Qué hace | Respuesta |
|---|---|---|
| `GET /juntas/:juntaId/sello-recibo` | Datos de la imagen vigente | `200 { existe: true, actualizadaEn, ancho, alto, tamanoBytes }` o `200 { existe: false }` |
| `GET /juntas/:juntaId/sello-recibo/imagen` | La imagen | `200` binario `image/png` con `Cache-Control: private, max-age=300` y `ETag` (SHA-256); `404` si no hay |
| `PUT /juntas/:juntaId/sello-recibo` | Carga o reemplaza | Cuerpo binario `Content-Type: image/png`, 1 byte a 1 MiB; `200` con los mismos datos que el primer `GET` |
| `DELETE /juntas/:juntaId/sello-recibo` | Quita la imagen | `204` (idempotente: sin imagen también `204`) |

### Decisión técnica importante: la imagen debe llegar por el propio API, no por una URL firmada de otro origen

Frontend dibuja la imagen dentro de un `<canvas>` para generar el PNG descargable del recibo. Si la imagen viene de otro origen sin CORS, el navegador **marca el lienzo como contaminado y bloquea la exportación**. Por eso se pide que `GET …/imagen` la sirva el API (con el encabezado de sesión `Authorization`, como el resto de rutas) y que, si se usa almacenamiento de objetos, el servidor lea el objeto y lo entregue; Frontend la pide con `fetch` y la convierte en `Blob` local. Si se prefiere una URL firmada, el bucket debería tener CORS para el origen del Frontend; se prefiere la primera opción por no ampliar la superficie.

### Validación en servidor (no se confía en el cliente)

- Firma PNG de 8 bytes y tamaño de 1 byte a 1 MiB; el límite de cuerpo del ruteo se ajusta a ese valor para esta ruta (hoy el cuerpo general está acotado).
- Dimensiones leídas del IHDR: lado máximo 2000 px.
- **Sin fondo:** canal alfa (tipo de color 6 o 4) y, tras decodificar, esquinas transparentes y al menos un 10 % de píxeles con alfa menor que 10 y un 0,2 % de píxeles visibles; mismas reglas que Frontend (`prepararSello` en `Frontend/src/lib/sello-recibo.ts`).
- **Sin dependencias nuevas** (RULES §2.2): Frontend ya reexporta la imagen como **PNG RGBA de 8 bits, sin entrelazado** y de lado máximo 800 px; el servidor puede aceptar solo ese formato y decodificarlo con `node:zlib` (inflate de los IDAT y desfiltrado de las líneas), rechazando con un mensaje claro cualquier otro (paleta, 16 bits, entrelazado). Si se prefiere una librería de imágenes, se pide autorización aparte.
- Errores en el formato del proyecto `{error:{code,message,details?}}`: 400 (cuerpo inválido, no PNG, con fondo, vacío), 413 (más de 1 MiB), 415 (tipo distinto de `image/png`), 403 (sin permiso o junta ajena) y 404 donde corresponda.

### Autorización (V4, V23)

- Lectura (`GET`): `cobros.ver` en la junta del recurso (se necesita para imprimir recibos).
- Alta, reemplazo y baja (`PUT`, `DELETE`): `juntas.editar` en la junta del recurso (es el sello legal de la junta), más el superadmin exacto.
- Recomendación: reutilizar códigos existentes para no ampliar el catálogo de 35 permisos ni tocar V56; si el responsable prefiere un permiso propio (`recibos.sello`), se necesita antes la carga del DBA en cada entorno.
- Cuenta, junta y rol activos y la sesión sin cambio de contraseña pendiente (V8) en cada petición; permisos consultados en base de datos y no tomados del JWT.

### Auditoría y atomicidad (V7)

Siguiendo el patrón de `foto-perfil`: subir el objeto **antes** de la fila y la auditoría, **compensar** (borrar el nuevo) si la transacción falla y **borrar el anterior solo después del commit**. Acciones `CARGAR_SELLO_JUNTA` y `QUITAR_SELLO_JUNTA` con actor, junta y acción; **sin bytes, contenido ni clave** en el detalle.

## Para qué (qué desbloquea)

Frontend reemplaza el `localStorage` por la API: el sello es el mismo en cualquier equipo y para cualquier cajero. Migración prevista por Frontend: si al abrir «Recibos emitidos» no hay imagen en el servidor pero hay una local, se ofrece «Subir al servidor» y luego se descarta la copia local.

## Impacto si se hace / riesgos

- Rutas nuevas y su OpenAPI; si hay almacenamiento de objetos, un bucket más (`sellos-juntas`) con las mismas variables `AWS_*` que fotos de perfil; si el DBA elige `bytea`, no hay servicio externo.
- La imagen es un dato sensible (aval de la junta): la baja y el cambio van restringidos y auditados.
- Hay un decodificador de PNG mínimo que mantener; Frontend siempre envía el formato que acepta, así que el riesgo se limita a clientes ajenos.
- No se despliega hasta que el DBA aplique su script en cada entorno (RULES §2.3).

## Impacto si no se hace

El sello queda solo en cada navegador: se pierde al limpiar datos y los recibos difieren según el equipo. El resto del módulo Cobros funciona igual.

## Criterios de aceptación

- Las cuatro rutas existen con los contratos de arriba, en OpenAPI con `bearerAuth`.
- **Pruebas negativas obligatorias:** sin permiso, junta ajena, cuenta o rol inactivo, sesión con cambio de contraseña pendiente; cuerpo vacío, mayor a 1 MiB, que no es PNG, con firma PNG pero datos corruptos, con fondo opaco, vacío y con dimensiones fuera de rango; tipo `image/jpeg`; `PUT` simultáneos sobre la misma junta (una imagen final coherente); fallo de auditoría o de almacenamiento revierte sin dejar objeto huérfano ni fila; la bitácora no contiene bytes ni clave.
- `GET …/imagen` entrega exactamente los bytes cargados, con `ETag` estable y `404` cuando no hay imagen.
- Contrato Frontend publicado en `docs/solicitudes/frontend/` y SPEC con `I.sello_recibo` y su invariante (la invariante nueva requiere autorización del responsable según RULES §1.2).

## Referencias

`Frontend/src/lib/sello-recibo.ts`, `Frontend/src/hooks/use-sello-recibo.ts`, `Frontend/src/components/cobros/control-sello.tsx`, `Frontend/src/lib/recibo.ts` (dibujo del PNG del recibo); `Backend/src/modules/foto-perfil/` (patrón de binario, almacenamiento y compensación); `Backend/src/modules/juntas/` (`juntas.logo` ya existe como `logoBase64`; no se reutiliza porque tiene otro propósito); SPEC I.foto_perfil, V4, V7, V8, V23, V66; solicitud paralela al DBA `docs/solicitudes/dba/2026-11-18T09-10-09-almacenamiento-firma-sello-junta.md`.
