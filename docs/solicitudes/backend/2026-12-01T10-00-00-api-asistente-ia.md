# API del Asistente IA: consultas en lenguaje natural de solo lectura
- Fecha y hora (ISO completo): 2026-12-01T10:00:00-06:00
- De (área / persona): Frontend (por petición del responsable)
- Para (área): Backend (y DBA para el permiso nuevo)
- Urgencia: media
- Estado: atendida
- Resolución: 2026-12-02 — API implementada (`Backend/src/modules/asistente-ia/`): POST de consultas con Gemini por el endpoint compatible OpenAI, `ia.consultar` más el permiso del módulo, rechazo en 200, superadmin 403, rango inclusivo y dinero como texto; además historial privado (V77). Contrato en SPEC I.asistente y V74–V77; probado por el responsable contra `Branch-Equipo-Miguel`.

## Qué se necesita
Frontend entrega el **maquetado** de la pantalla `/asistente-ia` con datos de ejemplo y sin llamadas a la API. El origen es el «Requerimiento de incorporación del módulo de IA» (Seminario-Taller, tercer parcial).

### Endpoint y respuestas

**Propuesta, confirmar con Backend/DBA.** `POST /juntas/:juntaId/asistente-ia/consultas` con `{ pregunta: string (1–500) }`. El cuerpo usa un esquema Zod estricto y responde HTTP 400 ante campos desconocidos. Publicar en Zod/OpenAPI la respuesta HTTP 200 `{ texto, respuesta }`, con `texto` como resumen para la persona usuaria y `respuesta` como unión discriminada por `tipo` (ver `RespuestaIA` en `ia-mock.ts`).

- `{ tipo: "abonados", codigo: "IA-01", total, activos, inactivos, fechaConsulta }`.
- `{ tipo: "cuentas", codigo: "IA-02", alDia, enMora, poblacion, fechaCorte }`.
- `{ tipo: "recaudacion", codigo: "IA-03", desde, hasta, monto, moneda: "HNL", pagosValidos }`.
- `{ tipo: "rechazo", motivo, mensaje }`. `motivo` es `fuera_de_alcance` para temas o acciones fuera del catálogo, `sin_permiso` si falta el permiso del módulo y `argumentos_invalidos` si una pregunta válida identifica una capacidad con argumentos inválidos, por ejemplo un rango invertido.

**Propuesta, confirmar con Backend/DBA.** Devolver HTTP 403 si falta `ia.consultar`, si la junta solicitada en la ruta es ajena a la cuenta, si la cuenta está inactiva o si es superadmin. Una solicitud autorizada que produzca un rechazo de negocio devuelve HTTP 200 con `respuesta.tipo = "rechazo"`. Una falla temporal devuelve HTTP 5xx. Los errores HTTP usan el formato I.errors de `SPEC.md`, `{error:{code,message,details?}}`.

### Criterios de las cifras

**Propuesta, confirmar con Backend/DBA.** Todas las cifras se limitan a la junta autorizada y se alinean con las consultas vigentes de cada módulo.

- **IA-01.** Contar los abonados registrados una sola vez por ID y distribuirlos según su estado en activos e inactivos a la fecha de consulta.
- **IA-02.** Usar como población los abonados activos a la fecha de corte. Contar a cada abonado una sola vez. Un abonado está en mora si al menos una de sus conexiones cumple el criterio de Morosos y del Dashboard (conexión activa o suspendida con mensualidades vencidas). Clasificar al resto como al día. Usar el estado vigente en la fecha civil de consulta como corte y confirmar con Backend/DBA el criterio para cortes históricos.
- **IA-03.** Contar los pagos válidos y sumar su `total` con el criterio del Dashboard: `estado = 'registrado'` y `estado_verificacion <> 'rechazado'`. Filtrar por `fecha_pago` con ambas fechas incluidas.
- Usar fechas civiles de Honduras en formato AAAA-MM-DD (V35). Si la consulta no encuentra registros, devolver los conteos en `0` y el monto en `"0.00"` cuando corresponda.

**Propuesta, confirmar con Backend/DBA.** Cada pregunta es autónoma y se interpreta sin contexto de conversación. Por ejemplo, «¿Cuántos abonados activos de la junta están en mora?» identifica la población dentro de la misma pregunta.

### Catálogo de preguntas (al menos dos formulaciones por capacidad)
Está en `CAPACIDADES` de `ia-mock.ts`: 4 formulaciones por capacidad. Backend puede ampliarlo; Frontend lo mostrará si se expone, por ejemplo con `GET /juntas/:juntaId/asistente-ia/catalogo` (versionado, solo las capacidades habilitadas para el rol).

### Restricciones del requerimiento

**Decisión del responsable (2026-12-02).** `ia.consultar` habilita Mizu. Cada capacidad exige además el permiso de su módulo. Si falta cualquiera de los dos permisos, se rechaza la consulta.

| Capacidad | Permiso adicional |
|---|---|
| IA-01 · Resumen de abonados | `abonados.ver` |
| IA-02 · Estado de cuentas | `cobros.ver` |
| IA-03 · Recaudación por período | `cobros.ver` |

**Decisión del responsable (2026-12-02).** Aplicar denegación por defecto (V23). Los permisos se resuelven en cada petición a partir de los roles activos de la cuenta en la junta del recurso. El alta de `ia.consultar` se hace solo por migración del DBA y se coordina con su incorporación a `knownPermissions` (V39/V56). La migración debe estar aplicada en cada entorno antes de desplegar el código que exige el permiso. `abonados.ver` y `cobros.ver` ya figuran en `knownPermissions`.

- Sesión válida y junta activa autorizada por el servidor; permisos verificados en cada solicitud antes de ejecutar funciones; sesiones revocadas rechazadas.
- **El superadmin no tiene acceso** (la ruta y el menú ya lo bloquean en Frontend; el servidor debe devolver 403).
- Lista cerrada de funciones, catálogo versionado y habilitado, argumentos con esquema estricto, filtro obligatorio por junta.
- Solo lectura: sin herramientas de escritura; sin Internet ni fuentes externas; respuestas respaldadas por una consulta exitosa a la base.

### Estados al integrar la API (Frontend)

**Propuesta, confirmar con Backend/DBA.** Frontend implementará estos estados al conectar el chat de **Mizu**.

- **Vacío.** Mostrar «Hola, <primer nombre de la cuenta activa>», «¿Cómo puedo ayudarte hoy?» y tres preguntas rápidas. El nombre sale de la sesión y la bienvenida no forma parte de la conversación.
- **Envío en curso.** Al enviar la primera pregunta se oculta la bienvenida. Anunciar la carga y bloquear cualquier segundo envío mientras haya una solicitud pendiente.
- **Respuesta.** Mostrar el resultado o rechazo de negocio en la conversación y permitir otra consulta.
- **Error.** Mostrar un mensaje seguro y ofrecer reintento cuando proceda. Conservar la pregunta para reintentar o corregirla (V15).

Al cambiar de cuenta o junta, reiniciar la conversación y descartar respuestas pendientes del contexto anterior (V14).

### Mejora futura (no se implementa ahora)
Historial de conversaciones («ver conversaciones pasadas»). Decisión del responsable (2026-12-01): queda fuera de esta entrega. Implicaría guardar preguntas y respuestas (tabla nueva del DBA, aislamiento por junta y usuario, retención y borrado, auditoría) y mostrar la fecha de cada respuesta, porque las cifras caducan.

## Para qué (qué desbloquea)
Conectar la pantalla del asistente y cumplir IA-01, IA-02 e IA-03.

## Impacto si se hace / riesgos
Nuevo módulo de Backend. Riesgo principal: inyección de instrucciones; mitigarlo con lista cerrada de funciones y validación Zod de los argumentos que proponga el modelo. Pruebas negativas obligatorias (RULES §9): sin permiso, otra junta, superadmin, sesión revocada, acciones de escritura, campos desconocidos.

## Impacto si no se hace
La pantalla queda como maqueta.

## Criterios de aceptación
1. Cada capacidad responde con exactitud contra datos reales de la junta activa, con al menos dos formulaciones autónomas equivalentes. Un resultado sin registros devuelve ceros explícitos.
2. Con acceso a Mizu, una pregunta fuera de alcance devuelve HTTP 200 con `motivo: fuera_de_alcance` y una consulta sin el permiso del módulo devuelve HTTP 200 con `motivo: sin_permiso`.
3. Sin `ia.consultar`, con cuenta inactiva, con junta ajena en la ruta o como superadmin, el servidor devuelve HTTP 403. Una falla temporal devuelve HTTP 5xx con el formato I.errors.
4. IA-03 incluye pagos en ambas fechas límite y aplica el mismo filtro de pagos válidos que el Dashboard.
5. Ninguna operación de escritura es posible desde el asistente.

## Referencias
- `Frontend/src/lib/modulos/ia-mock.ts`, `Frontend/src/pages/asistente-ia.tsx`.
- `Backend/src/security/policy.ts` y `Backend/src/modules/dashboard/dashboard.repository.ts`.
- **Permiso nuevo (DBA):** `ia.consultar` en `permisos`/`roles_permisos`, por migración del DBA (RULES §6.3). Mientras no exista, la ruta del Frontend solo exige no ser superadmin (`TODO` en `App.tsx` y `app-sidebar.tsx`).
- V4, V23, V39, V56.
