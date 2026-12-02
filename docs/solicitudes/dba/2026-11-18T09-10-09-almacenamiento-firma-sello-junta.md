# Almacenamiento de la firma o sello de la junta para los recibos
- Fecha y hora (ISO completo): 2026-11-18T09:10:09-06:00
- De (área / persona): Frontend (pedido por el responsable del proyecto)
- Para (área): DBA
- Urgencia: baja
- Estado: pendiente
- Resolución: —

## Qué se necesita

Un lugar donde guardar **una imagen de firma o sello por junta** (PNG sin fondo, hasta 1 MiB) que se imprime en cada recibo de cobro, solo la imagen, sin línea ni nombre. Hoy Frontend la guarda solo en el navegador (`localStorage`, una por junta y por equipo), así que cada computadora imprime un recibo distinto y la imagen se pierde si se limpian los datos del navegador. Se pide al DBA **decidir y entregar** el esquema; Backend lo expondrá después (solicitud paralela `backend/2026-11-18T09-10-09-firma-sello-recibos.md`).

### Opciones (recomendación: A, por coherencia con `usuarios_fotos`)

| Opción | Descripción | A favor | En contra |
|---|---|---|---|
| **A (recomendada)** | Tabla `juntas_sellos` con la **referencia** al objeto en el bucket privado, igual que `usuarios_fotos`. | Mismo patrón, mismas variables `AWS_*` y la misma compensación que ya implementó Backend para fotos de perfil. | Un bucket nuevo (`sellos-juntas`) y su política; riesgo de objetos huérfanos si falla un borrado. |
| **B** | Tabla `juntas_sellos` con la imagen en una columna `bytea` (máx. 1 MiB). | Sin servicio externo ni credenciales; el respaldo de la BD ya la incluye; hay una sola fila por junta (pocas filas). | La BD crece algo (≤ 1 MiB × número de juntas); la columna no debe entrar nunca en listados ni en bitácora. |

### Esquema propuesto (opción A; para B se reemplazan `bucket`/`clave` por `imagen bytea NOT NULL`)

```sql
CREATE TABLE juntas_sellos (
  junta_id       integer      PRIMARY KEY REFERENCES juntas(junta_id) ON DELETE CASCADE,
  bucket         varchar(63)  NOT NULL DEFAULT 'sellos-juntas',
  clave          varchar(255) NOT NULL,
  tipo           varchar(10)  NOT NULL DEFAULT 'image/png',
  tamano_bytes   integer      NOT NULL,
  ancho          smallint     NOT NULL,
  alto           smallint     NOT NULL,
  sha256         char(64)     NOT NULL,
  usuario_id     integer      NOT NULL REFERENCES usuarios(usuario_id),
  actualizada_en timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT ux_juntas_sellos_objeto UNIQUE (bucket, clave),
  CONSTRAINT ck_juntas_sellos_tipo   CHECK (tipo = 'image/png'),
  CONSTRAINT ck_juntas_sellos_tamano CHECK (tamano_bytes BETWEEN 1 AND 1048576),
  CONSTRAINT ck_juntas_sellos_lado   CHECK (ancho BETWEEN 1 AND 2000 AND alto BETWEEN 1 AND 2000)
);
```

Es una propuesta de partida: el DBA decide nombres, tipos, índices y si conviene guardar historial de versiones (en ese caso, PK `(junta_id, version)` con una fila vigente única mediante índice parcial) o solo la vigente (recomendado: solo la vigente; el historial queda en la bitácora de auditoría).

## Reglas que Frontend y Backend asumen (a confirmar)

- **Una sola imagen vigente por junta.** Reemplazarla sustituye la anterior; quitarla elimina la referencia.
- **Formato:** solo PNG, **sin fondo** (con canal alfa y esquinas transparentes), 1 byte a 1 MiB, lado máximo 2000 px. El Frontend ya reduce la imagen a un lado máximo de 800 px y la reexporta como PNG RGBA de 8 bits; el servidor valida de nuevo (firma, tamaño, dimensiones, canal alfa) y no confía en el cliente.
- **Aislamiento (V4):** una junta solo ve y cambia su propia imagen; el superadmin puede verla y quitarla. Una cuenta o junta inactiva no la obtiene.
- **Permisos (decisión pendiente del responsable):** recomendación, **reutilizar los códigos existentes**, sin ampliar el catálogo de 35 permisos ni tocar V56: lectura con `cobros.ver` (hace falta para imprimir recibos) y alta o baja con `juntas.editar` (la firma o sello es el sello legal de la junta). Si se prefiere un código propio (`recibos.sello`), hace falta una carga de permisos del DBA por entorno antes del código.
- **Auditoría (V7):** cargar, reemplazar y quitar se registran con actor, junta y acción (`CARGAR_SELLO_JUNTA`, `QUITAR_SELLO_JUNTA`) en la misma transacción, **sin guardar la imagen, su contenido ni su clave** en el detalle.
- **Retención:** se conserva mientras exista la junta; sin borrado físico en el alcance actual (RULES §7.4), la baja de una junta (estado `inactivo`) no la elimina.

## Para qué (qué desbloquea)

Recibos idénticos en cualquier equipo y para cualquier cajero, con la firma o sello de la junta guardada en el servidor y no en cada navegador. Permite además que, más adelante, el servidor genere el comprobante (PDF o PNG) con el mismo sello.

## Impacto si se hace / riesgos

- Una tabla nueva (opción A además un bucket y su política de acceso privada; opción B crecimiento de la BD).
- **Datos sensibles de autoridad:** el sello es el aval de la junta; por eso la baja y el cambio van restringidos y auditados.
- El recuento de tablas de referencia sube (hoy 37) y los fixtures de PGlite deben reconstruirlas; Backend ajusta las pruebas de inventario (`Backend/test/reference-inventory.ts`) sin fijar cifras.
- No se aplica nada contra Neon desde Frontend ni desde la IA (RULES §2.3): el DBA revisa, aplica en development, qa y production y regenera la referencia (`Backend/database/reference/`).

## Impacto si no se hace

Frontend sigue con el sello solo en el navegador: se pierde al limpiar datos, no se comparte entre cajeros ni equipos y los recibos varían según la computadora. No se pierde funcionalidad existente.

## Criterios de aceptación

- Script SQL entregado para la opción elegida (idempotente, con las restricciones anteriores), aplicado en development, qa y production, y reflejado en la referencia del DBA.
- Restricciones comprobables: tipo distinto de `image/png`, tamaño 0 o mayor a 1 MiB, lados fuera de rango y `junta_id` inexistente se rechazan; una junta no puede tener dos imágenes vigentes; al eliminar una junta se elimina su fila.
- Decisiones registradas por escrito: opción A o B, historial sí o no, permisos (reutilizar o código nuevo).
- Pruebas negativas acordadas con Backend: otra junta no puede ver ni cambiar la imagen; archivo que no es PNG, con fondo o mayor a 1 MiB se rechaza; la bitácora no contiene bytes ni claves.

## Referencias

`Frontend/src/lib/sello-recibo.ts` (validación y almacenamiento local actuales), `Frontend/src/components/cobros/control-sello.tsx` (botón «Cargar firma o sello»), `Frontend/src/lib/recibo.ts`; `Backend/src/db/generated-development/schema.ts` (`usuarios_fotos`, `juntas.logo`), `docs/solicitudes/dba/2026-11-13T12-48-41-almacenamiento-foto-de-perfil.md`; SPEC V4, V7, V56, V66; RULES §2.3, §5, §7.4. Solicitud paralela: `docs/solicitudes/backend/2026-11-18T09-10-09-firma-sello-recibos.md`.
