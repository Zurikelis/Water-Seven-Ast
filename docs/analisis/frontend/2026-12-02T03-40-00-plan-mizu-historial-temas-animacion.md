# Mizu: historial, temas y animación — plan de implementación

> **Para agentes:** ejecución acordada con el responsable: Codex como subagente (`codex exec --sandbox workspace-write`) por tarea, revisión de Claude (diff + pruebas) antes de la siguiente. Pasos con casillas (`- [ ]`). **Commits: los hace el usuario** (RULES §2.1); donde un plan normal dice «commit», aquí es «Claude revisa y deja el cambio listo para que el usuario lo confirme».

**Objetivo:** historial de chats privado (90 días desde la última actividad), pantalla de Mizu que sigue el tema activo y Mizu animado por estados.

**Arquitectura:** dos tablas nuevas (`ia_conversaciones`, `ia_mensajes`) y una función de purga, aplicadas por el responsable en `Branch-Equipo-Miguel`; el módulo `asistente-ia` del Backend gana lectura/borrado del historial y guarda cada turno en la misma transacción que la segunda autorización; el Frontend reorganiza la página en panel de historial + conversación con un escenario de Mizu hecho de tokens del tema y animado con `motion`.

**Tecnologías:** Fastify + Zod + `pg` (PGlite en pruebas), React + Vite + Tailwind v4 + shadcn, `motion` (ya instalada), Playwright.

**Diseño:** `docs/analisis/frontend/2026-12-02T03-19-09-diseno-mizu-historial-temas-animacion.md`

## Restricciones globales
- Sin dependencias nuevas; sin tocar `package.json` ni lockfiles.
- La IA no ejecuta SQL de escritura en Neon; el responsable aplica el script (RULES §2.3).
- IDs bigint como texto en el contrato (`^[1-9]\d{0,18}$`); fechas/instantes ISO con zona (V35, V67).
- Historial siempre filtrado por `usuario_id` del actor **y** `junta_id` de la ruta; ajeno → 404; superadmin → 403; guardia `ia.consultar`.
- Al proveedor solo va la pregunta actual (nunca historial).
- Retención: `sp_purgar_conversaciones_ia(90)` sobre `actualizada_en`, al arrancar y cada 24 h.
- Lectura del historial: cifras de IA-01 exigen `abonados.ver`, de IA-02/IA-03 `cobros.ver` vigentes; si faltan, ese mensaje se entrega como `{tipo:'rechazo',motivo:'sin_permiso',mensaje:'Ya no tienes permiso para ver este dato.'}` con el mismo texto en `texto`.
- Título de conversación: primera pregunta con espacios colapsados, recortada a 80 caracteres.
- Frontend: tokens semánticos, Tailwind v4 sin `bg-[--var]`, shadcn existente, `useReducedMotion` apaga toda animación.

## Foco de revisión
1. **Cambiar de junta con un chat abierto** → el panel y la conversación se vacían y se cargan los de la nueva junta (V14); una respuesta tardía no aparece en la otra junta. Prueba en Tarea 5 (E2E).
2. **Enviar en un chat que otra pestaña acaba de borrar** → 404 y el Frontend abre un chat nuevo con la pregunta conservada en el campo. Prueba en Tarea 3 (404) y Tarea 5 (E2E).
3. **Proveedor caído (502) o límite (429) en la primera pregunta** → no se crea conversación vacía ni aparece en el historial. Prueba en Tarea 3.
4. **Pregunta de 500 caracteres o con saltos de línea como título** → título de una línea ≤ 80. Prueba en Tarea 3.
5. **Tema cambiado con la pantalla abierta** (preset y claro/oscuro) → el escenario cambia sin recargar, porque solo usa variables CSS. Revisión visual en Tarea 4.

---

### Tarea 1: Script DBA del historial (Claude)

**Archivos:**
- Crear: `docs/solicitudes/dba/<timestamp>-historial-asistente-ia.md` (plantilla RULES con el SQL)
- Crear: `Backend/test/dba-historial-ia.test.ts`

**Interfaces producidas:** tablas `public.ia_conversaciones(conversacion_id bigint identity PK, junta_id int FK juntas, usuario_id int FK usuarios, titulo varchar(80) NOT NULL CHECK (btrim(titulo)<>''), creada_en timestamptz DEFAULT now(), actualizada_en timestamptz DEFAULT now())`, índice `ix_ia_conversaciones_usuario(usuario_id, junta_id, actualizada_en DESC)`; `public.ia_mensajes(mensaje_id bigint identity PK, conversacion_id bigint FK ON DELETE CASCADE, rol varchar(10) CHECK IN ('usuario','asistente'), texto varchar(2000) NOT NULL, respuesta jsonb NULL, creado_en timestamptz DEFAULT now(), CHECK ((rol='usuario') = (respuesta IS NULL)))`, índice `ix_ia_mensajes_conversacion(conversacion_id, mensaje_id)`; función `public.sp_purgar_conversaciones_ia(p_dias integer) RETURNS integer` (rechaza `p_dias < 1`).

- [ ] Prueba `dba-historial-ia.test.ts` (extrae el bloque ```sql del documento y lo ejecuta en el fixture): crea tablas; idempotente (`CREATE … IF NOT EXISTS`, `CREATE OR REPLACE`); CHECK de rol/respuesta rechaza asistente sin respuesta; borrar conversación borra mensajes; `sp_purgar_conversaciones_ia(90)` borra solo las de `actualizada_en` > 90 días y devuelve 1; `p_dias=0` lanza error.
- [ ] Ejecutar: `cd Backend && npx vitest run test/dba-historial-ia.test.ts` → PASS.
- [ ] Mostrar el script al responsable.

### Tarea 2: Aplicación y referencia (responsable + Claude)

- [ ] **Responsable:** aplica el script en `Branch-Equipo-Miguel` (SQL Editor) y corre la verificación del final.
- [ ] **Claude:** verificación de solo lectura (tablas, índices, función presentes).
- [ ] **Claude, con permiso del responsable** (comando que se conecta a la rama en lectura): `cd Backend && npm run db:pull` para regenerar `src/db/generated-development/` y `database/reference/development-behavior.sql` (V25).
- [ ] Ejecutar: `cd Backend && npx vitest run --maxWorkers=2` → 0 fallidas (las fixtures contrastan tablas, vistas, rutinas y triggers contra `schema.ts` y la referencia). Si la Tarea 1 creaba las tablas sobre una referencia que ya las tiene, la prueba sigue pasando por ser idempotente.
- [ ] Marcar la solicitud DBA como atendida y regenerar `docs/solicitudes/INDICE.md`.

### Tarea 3: Backend del historial (Codex)

**Archivos:**
- Modificar: `Backend/src/modules/asistente-ia/asistente-ia.schema.ts`, `asistente-ia.repository.ts`, `asistente-ia.routes.ts`
- Crear: `Backend/src/modules/asistente-ia/purge.ts`
- Modificar: `Backend/src/server.ts` (arrancar purga como `startInvitacionesPurge`)
- Test: `Backend/test/asistente-ia-historial.test.ts` (y ajustar `asistente-ia-integration.test.ts` al nuevo campo)

**Interfaces producidas (contrato HTTP, bajo `/juntas/:juntaId`, guardia `ia.consultar`, superadmin 403):**
- `POST /asistente-ia/consultas` cuerpo `{pregunta, conversacionId?: string}` → 200 `{conversacionId: string, texto, respuesta}`.
- `GET /asistente-ia/conversaciones?limit(1–100, def. 30)&offset` → `{items:[{conversacionId, titulo, actualizadaEn}], total}` orden `actualizada_en DESC, conversacion_id DESC`.
- `GET /asistente-ia/conversaciones/:conversacionId` → `{conversacionId, titulo, mensajes:[{mensajeId, rol:'usuario'|'asistente', texto, respuesta: RespuestaIa|null, creadoEn}]}` orden `mensaje_id ASC`.
- `DELETE /asistente-ia/conversaciones/:conversacionId` → 204; ajena o inexistente → 404.
- `purgeConversacionesIa(connection: SqlConnection): Promise<number>` y `startConversacionesIaPurge(connection, log)`.

- [ ] Pruebas que deben fallar primero (OpenAI simulado, PGlite con tipos de texto):
  - `crea conversación en la primera pregunta y agrega turnos con conversacionId` → 2 consultas dan el mismo `conversacionId`, el GET devuelve 4 mensajes en orden y la lista muestra 1 item con `actualizadaEn` del último turno.
  - `título de una línea ≤ 80` con una pregunta de 500 caracteres y saltos de línea.
  - `no guarda nada ante 502, 429, 403 ni 400` → `SELECT count(*) FROM ia_conversaciones` sigue en 0.
  - `guarda los rechazos de negocio` (fuera_de_alcance, sin_permiso).
  - `privacidad`: conversación de otro usuario de la misma junta, del administrador, de otra junta → 404 en GET/DELETE/POST con su id; superadmin → 403; lista nunca incluye ajenas.
  - `permiso vigente al leer`: tras quitar `cobros.ver` al rol, el mensaje IA-03 llega como rechazo `sin_permiso` con `texto` = «Ya no tienes permiso para ver este dato.» y sin cifras en el cuerpo; IA-01 sigue visible si conserva `abonados.ver`.
  - `DELETE` borra conversación y mensajes; segundo DELETE → 404.
  - `purga`: conversación con `actualizada_en` hace 91 días se borra, una de 89 no.
  - `al proveedor solo va la pregunta actual` en el segundo turno (el cuerpo enviado no contiene la primera pregunta).
- [ ] Ejecutar las nuevas → FAIL.
- [ ] Implementar: validar `conversacionId` propio en `work` (404 antes de llamar al proveedor); guardar turno (crear conversación si falta, insertar pregunta y respuesta, `actualizada_en = now()`) dentro del `withActor` de `afterCommit`, después de la segunda autorización; enmascarado por permiso vigente en el GET; rutas nuevas con `createGuardedRoute`; purga en `server.ts`.
- [ ] Ejecutar: `cd Backend && npx tsc --noEmit -p . && npx vitest run test/asistente-ia-historial.test.ts test/asistente-ia-integration.test.ts` → PASS; luego `npx vitest run --maxWorkers=2` → 0 fallidas.
- [ ] Claude revisa el diff (filtros por usuario y junta en cada SQL, sin la pregunta en logs) y vuelve a correr la suite.

### Tarea 4: Escenario de Mizu, temas y animación (Codex)

**Archivos:**
- Modificar: `Frontend/public/asistente-ia.png` (optimizada)
- Crear: `Frontend/src/components/asistente-ia/mizu-animado.tsx`
- Modificar: `Frontend/src/pages/asistente-ia.tsx` (usar el componente)

**Interfaces producidas:** `MizuAnimado({ estado, tamano, className? }: { estado: 'reposo' | 'pensando' | 'alegre' | 'confundido'; tamano: 'sm' | 'lg'; className?: string })` — `lg` para la bienvenida (escenario completo: círculo `primary`→`primary/60`, olas SVG con `fill` de tokens, brillo), `sm` para avatar en burbujas y carga (solo castor sobre círculo del tema). `alegre` y `confundido` duran una vez y vuelven a `reposo` (el componente lo resuelve por sí mismo con `onAnimationComplete`).

- [ ] Optimizar la imagen sin dependencias: redimensionar a 384 px de ancho con .NET `System.Drawing` desde PowerShell (o pedir al responsable una versión exportada) y comprobar `≤ 200 KB` y que el fondo siga transparente.
- [ ] Implementar `MizuAnimado` con `motion/react`: reposo = flotación vertical lenta y escala de respiración en bucle + olas desplazándose; pensando = rebote corto en bucle + 3 burbujas que suben; alegre = salto con ligera rotación; confundido = inclinación lateral y vuelta. `useReducedMotion()` → imagen fija sin bucles. Imagen con `alt="Mizu, asistente IA"` en `lg` y `alt=""` + `aria-hidden` en `sm` dentro de burbujas.
- [ ] Conectar estados en la página: `pensando` mientras `enviando`; `alegre` al llegar respuesta con datos; `confundido` al llegar rechazo o error; `reposo` el resto.
- [ ] Ejecutar: `cd Frontend && npm run build && npm run lint` → build OK, sin avisos nuevos en archivos de Mizu.
- [ ] Revisión visual (Claude o responsable): presets azul, rosa, ámbar y zinc × claro/oscuro, y con «reducir movimiento» activado; cambiar el tema con la página abierta.

### Tarea 5: Historial en la pantalla (Codex)

**Archivos:**
- Modificar: `Frontend/src/lib/modulos/contratos-asistente-ia.ts` (esquemas de lista, detalle y `conversacionId`), `Frontend/src/lib/modulos/asistente-ia-api.ts`
- Crear: `Frontend/src/components/asistente-ia/historial-chats.tsx`
- Modificar: `Frontend/src/pages/asistente-ia.tsx`
- Test: `Frontend/e2e/asistente-ia.spec.ts`

**Interfaces consumidas:** contrato HTTP de la Tarea 3; `MizuAnimado` de la Tarea 4.
**Interfaces producidas:** `listarConversacionesIA(juntaId, {limit, offset}, signal)`, `leerConversacionIA(juntaId, conversacionId, signal)`, `borrarConversacionIA(juntaId, conversacionId)`, `consultarAsistenteIA(juntaId, pregunta, conversacionId | null, signal)`; `HistorialChats({ juntaId, activa, onAbrir, onNuevo, onBorrada, recarga })`.

- [ ] E2E (API simulada con `page.route`) que deben fallar primero:
  - `nuevo chat y continuar`: primera pregunta crea chat que aparece arriba en «Hoy»; la segunda envía el mismo `conversacionId`.
  - `abrir chat anterior` muestra sus mensajes y tarjetas; un mensaje `sin_permiso` se ve como aviso.
  - `borrar chat` con confirmación lo quita de la lista y, si estaba abierto, vuelve a la bienvenida.
  - `chat borrado en otra pestaña` (404 al enviar) → abre chat nuevo y conserva la pregunta en el campo.
  - `cambio de junta` vacía panel y conversación.
  - `móvil` (viewport 390×844): el historial abre en `Sheet`.
- [ ] Implementar: layout de dos columnas (panel `w-72` a la izquierda en `lg`, `Sheet` en móvil con botón «Historial»); grupos Hoy / Ayer / Últimos 7 días / Anteriores por `actualizadaEn` en hora local; botón «Nuevo chat»; menú por chat (`DropdownMenu`) con «Borrar» y `AlertDialog`; estados de carga (Skeleton), vacío («Aún no tienes conversaciones»), error con Reintentar; las preguntas sugeridas se muestran en la bienvenida del chat vacío (se retira la columna fija de sugerencias); al recibir respuesta se recarga la lista.
- [ ] Ejecutar: `cd Frontend && npm run build && npm run lint && npx playwright test e2e/asistente-ia.spec.ts` → todo PASS.

### Tarea 6: Prueba real y documentación (responsable + Claude)

- [ ] Responsable reinicia backend y Frontend y prueba con `dylan.flores`: varios chats, abrir, borrar, cambiar tema y junta.
- [ ] Claude escribe en `SPEC.md` (tras aprobación del responsable, RULES §1.2): I.asistente con historial, V74–V76 del borrador previo, V75 ajustada y V77; §G, V16 y T43.
- [ ] Claude agrega la entrada en `docs/BITACORA.md` (incluye la excepción a RULES §7.4 por borrado físico con retención de 90 días), marca la solicitud de Backend del asistente como atendida y regenera el índice.
- [ ] Claude muestra `git status` y propone el mensaje de commit; el usuario confirma.
