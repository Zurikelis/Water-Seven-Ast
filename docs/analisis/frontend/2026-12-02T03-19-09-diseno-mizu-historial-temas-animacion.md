# Diseño: Mizu con historial de chats, adaptación a temas y animación

- Fecha y hora: 2026-12-02T03:19:09-06:00
- Pidió: responsable (también DBA en este proyecto aislado, rama Neon `Branch-Equipo-Miguel`)
- Estado: borrador para aprobación (revisado por Codex como constructor; dudas resueltas por el responsable)
- Base: Mizu ya funciona de punta a punta (I.asistente, borrador SPEC V74–V76 pendiente de aprobación).

## Intención
Que Mizu se sienta como un asistente moderno y propio de la app: que **se vea bien con cualquier tema**, que **recuerde las conversaciones** como ChatGPT y que **Mizu tenga vida** (movimiento). Uso: la entrega del «Módulo de IA» del parcial y el trabajo diario de los administradores de junta.

## Objetivos
1. **Temas.** Toda la pantalla de Mizu sigue el tema activo (claro/oscuro y los 9 colores de `data-preset`) en todo momento, también al cambiarlo con la pantalla abierta.
2. **Historial.** Panel de conversaciones tipo ChatGPT: nuevo chat, lista agrupada por fecha, abrir una conversación anterior, borrarla. Guardado en el servidor, privado por persona y junta, borrado automático a los 90 días.
3. **Animación.** Mizu con estados de ánimo: reposo, pensando, alegre, confundido.

## No objetivos
- Mizu no usa la conversación anterior para interpretar: cada pregunta se sigue enviando sola al proveedor (decisión previa: preguntas autónomas).
- Sin renombrar conversaciones, sin compartirlas, sin búsqueda en el historial, sin exportar.
- Sin cambiar las tres capacidades (IA-01/02/03) ni el proveedor (Gemini por el endpoint compatible).

## Anti-objetivos (fallaría aunque funcione)
- Que una persona pueda ver chats de otra (incluidos administrador de junta y superadmin).
- Que el historial o su contenido se envíe al proveedor de IA.
- Animación que distraiga, bloquee la escritura o ignore «reducir movimiento».
- Colores fijos que rompan algún tema (p. ej. azul sobre el tema rosa) o contraste por debajo de AA.

## Alcance de entorno
Solo la rama Neon `Branch-Equipo-Miguel` (proyecto aislado, igual que `ia.consultar`). Sin coordinación con otras ramas ni entornos compartidos.

## Restricciones
- RULES: Zod en servidor, SQL parametrizado, carriles, sin dependencias nuevas, IA no aplica SQL en Neon (el responsable aplica como DBA), shadcn y tokens semánticos, Tailwind v4 sin `bg-[--var]`.
- V14 (al cambiar de junta se descarta lo anterior), V15, V23, V67 (bigint/numeric como texto en pruebas), V75 se ajusta (ver abajo).
- `motion` ya es dependencia del Frontend (`cargando-logo.tsx`, `intro-logo.tsx`).

## Enfoques considerados
| Tema | Opción | Decisión |
|---|---|---|
| Guardado del historial | **A. Servidor** (tablas, multi-equipo, privado) · B. Navegador (localStorage) | **A**, elegido por el responsable: equipos compartidos en las juntas. |
| Forma de las tablas | **A. `ia_conversaciones` + `ia_mensajes`** · B. Una tabla con la conversación en JSON | **A**, elegido: patrón del esquema, paginación y sin reescrituras concurrentes. |
| Animación | **A. `motion`** · B. Solo CSS | **A**, elegido: transiciones entre estados suaves, ya instalada. |
| Imagen y temas | **A. Castor recortado sobre fondo del tema** · B. Mantener disco azul · C. Redibujar en SVG | **A**: el responsable ya reemplazó `Frontend/public/asistente-ia.png` por el castor recortado. |
| Retención | Hasta que se borre · **90 días** | **90 días**, elegido por el responsable. |

## Diseño

### Base de datos (SQL preparado por la IA, aplicado por el responsable)
- `ia_conversaciones`: `conversacion_id` bigint identity PK, `junta_id` FK juntas, `usuario_id` FK usuarios, `titulo` varchar(80) not null, `creada_en` timestamptz default now(), `actualizada_en` timestamptz default now(). Índice `(usuario_id, junta_id, actualizada_en DESC)`.
- `ia_mensajes`: `mensaje_id` bigint identity PK, `conversacion_id` FK con `ON DELETE CASCADE`, `rol` varchar(10) CHECK in ('usuario','asistente'), `texto` varchar(2000) not null, `respuesta` jsonb null (solo asistente: la unión validada por el contrato), `creado_en` timestamptz default now(). Índice `(conversacion_id, mensaje_id)`.
- `sp_purgar_conversaciones_ia(p_dias integer) returns integer`: borra conversaciones con `actualizada_en < now() - p_dias días`; devuelve cuántas.
- Borrado físico permitido aquí como excepción explícita a RULES §7.4 (datos personales con retención decidida por el responsable, no historial de negocio). Se anota en la bitácora.
- Script en `docs/solicitudes/dba/`, probado en PGlite y en la referencia de fixtures; snapshot `schema.ts`/referencia regenerados según el procedimiento vigente.

### Backend (`Backend/src/modules/asistente-ia/`)
Todas bajo `/juntas/:juntaId/`, guardia `ia.consultar`, superadmin 403, y **siempre filtradas por `usuario_id` del actor y `junta_id`** (conversación ajena o de otro → 404):
- `GET /asistente-ia/conversaciones?limit&offset` → `{items:[{conversacionId,titulo,actualizadaEn}],total}`, orden `actualizada_en DESC, id DESC`.
- `GET /asistente-ia/conversaciones/:conversacionId` → `{conversacionId,titulo,mensajes:[{mensajeId,rol,texto,respuesta|null,creadoEn}]}`.
- `DELETE /asistente-ia/conversaciones/:conversacionId` → 204 (idempotente sobre lo propio).
- `POST /asistente-ia/consultas` acepta `conversacionId?` opcional. Sin él crea conversación con título = primera pregunta recortada a 80. Tras obtener la respuesta (o el rechazo de negocio), guarda pregunta + respuesta y actualiza `actualizada_en` **en una transacción**; la respuesta incluye `conversacionId`. Errores 4xx/5xx (proveedor caído, 429) **no** guardan nada.
- **Permiso vigente al leer el historial** (decisión del responsable, 2026-12-02): `GET` de una conversación devuelve siempre los textos de las preguntas, pero cada respuesta de IA-01 exige `abonados.ver` y cada una de IA-02/IA-03 exige `cobros.ver` **en ese momento**; si falta, esa respuesta se entrega como rechazo `sin_permiso` («Ya no tienes permiso para ver este dato») sin cifras, y su `texto` guardado (que contiene cifras) tampoco se envía. Los rechazos guardados se muestran tal cual.
- **Retención** (decisión del responsable, 2026-12-02): 90 días **desde la última actividad** del chat (`actualizada_en`); un chat en uso no se purga; se borra la conversación completa con sus mensajes.
- **Reintento** (decisión de la IA): sin idempotencia en `POST /consultas`; si la red se pierde después de guardar y la persona reintenta, la pregunta puede quedar dos veces en el chat. Aceptable por ser solo lectura.
- Purga: `sp_purgar_conversaciones_ia(90)` al arrancar y cada 24 h sin solapar (patrón `invitaciones/purge.ts`).
- Sin bitácora de negocio para el contenido (privacidad); IDs bigint como texto en el contrato.

### Frontend (`Frontend/src/pages/asistente-ia.tsx` y componentes de la página)
- **Diseño**: dos columnas en escritorio — panel de historial a la izquierda (botón «Nuevo chat», grupos Hoy / Ayer / Últimos 7 días / Anteriores, menú por chat con «Borrar» con confirmación), conversación a la derecha. En móvil el panel es un `Sheet` lateral. Las preguntas sugeridas pasan al estado vacío del chat (bienvenida) en lugar de una columna fija.
- **Temas**: escenario de Mizu = círculo con degradado `primary`→`primary/60`, olas SVG con `fill` de tokens y brillo con `primary`; todo con tokens semánticos, verificado en los 9 presets × claro/oscuro.
- **Animación (`motion`)**: reposo = flotación y respiración lentas + olas en movimiento; pensando = rebote corto y burbujas que suben; alegre = salto breve al llegar respuesta; confundido = inclinación al recibir rechazo o error. `useReducedMotion` desactiva todo. Mizu grande en la bienvenida y pequeño (avatar animado) en las burbujas/cabecera.
- **Imagen**: optimizar el PNG recortado (1,8 MB) a ≤150 KB (p. ej. 512 px, WebP o PNG optimizado) con una herramienta ya disponible o pidiéndoselo al responsable; sin dependencias nuevas.
- Estados completos para el historial (carga, vacío, error con reintento) y descarte al cambiar de junta (V14).

### Contrato y reglas
- Ajuste a V75 (borrador): «…la pregunta y la respuesta se guardan solo en el historial privado del usuario en la base del sistema, con borrado automático a los 90 días; nunca en logs ni bitácora; al proveedor solo va la pregunta actual».
- Nueva V77 (borrador): historial privado por usuario y junta (ajeno → 404, ni admin ni superadmin lo leen), guardado atómico pregunta+respuesta, purga a 90 días desde la última actividad, y cifras guardadas visibles solo con el permiso vigente del módulo.

## Verificación
- Backend: pruebas de privacidad (otro usuario, otra junta, admin, superadmin), guardado atómico, sin guardado ante 502/429, borrado, purga, paginación; suite completa.
- DBA: script probado en PGlite.
- Frontend: build, lint, E2E con API simulada (historial, nuevo chat, borrar, cambiar de junta), revisión visual en varios temas y con reducir movimiento.

## Queda a criterio de quien construye
Duraciones y curvas exactas de animación, forma de las olas, textos de grupos y confirmaciones, tamaño final de la imagen, distribución de componentes dentro de la página.
