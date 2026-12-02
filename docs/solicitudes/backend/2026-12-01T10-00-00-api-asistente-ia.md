# API del Asistente IA: consultas en lenguaje natural de solo lectura
- Fecha y hora (ISO completo): 2026-12-01T10:00:00-06:00
- De (área / persona): Frontend (por petición del responsable)
- Para (área): Backend (y DBA para el permiso nuevo)
- Urgencia: media
- Estado: pendiente
- Resolución: —

## Qué se necesita
Frontend entrega solo el **maquetado** de la pantalla `/asistente-ia` con datos de ejemplo (sin lógica ni llamadas): `Frontend/src/pages/asistente-ia.tsx` y `Frontend/src/lib/modulos/ia-mock.ts`. Este archivo documenta lo que Backend debe construir. Origen: «Requerimiento de incorporación del módulo de IA» (Seminario-Taller, tercer parcial).

### Endpoint propuesto
`POST /juntas/:juntaId/asistente-ia/consultas` con `{ pregunta: string (1–500) }` (esquema Zod estricto: campos desconocidos → 400). Devuelve `{ texto, respuesta }`, donde `respuesta` es una unión por `tipo` (ver `RespuestaIA` en `ia-mock.ts`):
- **IA-01 `abonados`**: `{total, activos, inactivos, fechaConsulta}` — resumen de abonados.
- **IA-02 `cuentas`**: `{alDia, enMora, poblacion, fechaCorte}` — estado de cuentas.
- **IA-03 `recaudacion`**: `{desde, hasta, monto (texto, 2 decimales), moneda:"HNL", pagosValidos}` — pagos válidos entre fecha inicial y final.
- **`rechazo`**: `{motivo: fuera_de_alcance | sin_permiso | argumentos_invalidos, mensaje}` — respuesta para lo que no esté aprobado (pagos, saldos, otras juntas, temas generales, rango de fechas inválido).
Fechas civiles AAAA-MM-DD; dinero como texto con 2 decimales (V35).

### Catálogo de preguntas (al menos dos formulaciones por capacidad)
Está en `CAPACIDADES` de `ia-mock.ts`: 4 formulaciones por capacidad. Backend puede ampliarlo; Frontend lo mostrará si se expone, por ejemplo con `GET /juntas/:juntaId/asistente-ia/catalogo` (versionado, solo las capacidades habilitadas para el rol).

### Restricciones del requerimiento
- Sesión válida y junta activa autorizada por el servidor; permisos verificados en cada solicitud antes de ejecutar funciones; sesiones revocadas rechazadas.
- **El superadmin no tiene acceso** (la ruta y el menú ya lo bloquean en Frontend; el servidor debe devolver 403).
- Lista cerrada de funciones, catálogo versionado y habilitado, argumentos con esquema estricto, filtro obligatorio por junta.
- Solo lectura: sin herramientas de escritura; sin Internet ni fuentes externas; respuestas respaldadas por una consulta exitosa a la base.
- Errores con el formato `{error:{code,message,details?}}`.

### Mensaje de bienvenida (informativo; lo implementa Frontend)
El asistente se llama **Mizu**. Con el chat funcional:
- Con cero mensajes se ve solo la bienvenida: «Hola, <primer nombre de la cuenta activa>», «¿Cómo puedo ayudarte hoy?» y tres preguntas rápidas.
- Al enviar el primer mensaje, la bienvenida se oculta y queda la conversación.
Backend no necesita devolver nada para esto: el nombre sale de la sesión que Frontend ya tiene y la bienvenida no es un mensaje del asistente ni se guarda.

### Mejora futura (no se implementa ahora)
Historial de conversaciones («ver conversaciones pasadas»). Decisión del responsable (2026-12-01): queda fuera de esta entrega. Implicaría guardar preguntas y respuestas (tabla nueva del DBA, aislamiento por junta y usuario, retención y borrado, auditoría) y mostrar la fecha de cada respuesta, porque las cifras caducan.

## Para qué (qué desbloquea)
Conectar la pantalla del asistente y cumplir IA-01, IA-02 e IA-03.

## Impacto si se hace / riesgos
Nuevo módulo de Backend. Riesgo principal: inyección de instrucciones; mitigarlo con lista cerrada de funciones y validación Zod de los argumentos que proponga el modelo. Pruebas negativas obligatorias (RULES §9): sin permiso, otra junta, superadmin, sesión revocada, acciones de escritura, campos desconocidos.

## Impacto si no se hace
La pantalla queda como maqueta.

## Criterios de aceptación
1. Cada capacidad responde con exactitud contra datos reales de la junta activa, con al menos dos formulaciones equivalentes.
2. Peticiones fuera de alcance reciben `rechazo`.
3. Superadmin 403; otra junta 403/404; sin permiso 403.
4. Ninguna operación de escritura es posible desde el asistente.

## Referencias
- `Frontend/src/lib/modulos/ia-mock.ts`, `Frontend/src/pages/asistente-ia.tsx`.
- **Permiso nuevo (DBA):** `ia.consultar` en `permisos`/`roles_permisos`, por migración del DBA (RULES §6.3). Mientras no exista, la ruta del Frontend solo exige no ser superadmin (`TODO` en `App.tsx` y `app-sidebar.tsx`).
- V4, V23, V39, V56.
