# Water 7 — Reglas de trabajo

Fuente única de reglas de **proceso** para todo el equipo (humanos e IA, cualquier herramienta).
Las reglas del **producto** (qué debe cumplir el sistema) viven en `SPEC.md` §V. El historial vive en `docs/BITACORA.md`.

## 1. Autoridad y modificación de estas reglas

1. Las instrucciones explícitas y vigentes del responsable del proyecto prevalecen sobre automatismos de cualquier herramienta. Una excepción se registra en la bitácora con su motivo.
2. Estas reglas están **abiertas a cambio, pero nunca se editan de forma directa**. Si alguien pide agregar o cambiar una regla (aquí o en `SPEC.md` §V), la IA **primero pregunta si se desea modificar**, explica qué cambia, por qué, riesgos y beneficio, y solo con confirmación lo aplica. El cambio se registra en la bitácora.
3. `Frontend/CLAUDE.md` y `.agents/skills/` se conservan. Si chocan con este archivo, prevalece este archivo.

## 2. Reglas innegociables

1. **Commits, ramas y publicación son del usuario.** La IA no hace `git commit`, `push`, crear ramas, ni cambios en GitHub. Puede preparar cambios, mostrar `git status`/`git diff` y sugerir el mensaje. Ni el modo automático lo autoriza.
2. **Infraestructura solo con permiso explícito.** Incluye variables de entorno reales, servicios externos (Neon, correo, GitHub, DNS, despliegue), dependencias (`package.json`), configuración de build/CI y cualquier cosa fuera del directorio local. Ver §4 (plan antes de actuar).
3. **Cero DDL/DML contra Neon por parte de la IA.** El DBA revisa y aplica SQL. La IA prepara SQL y pruebas locales.
4. **Credencial pegada en el chat = credencial comprometida.** La IA avisa de inmediato y pide **rotarla ya** (aunque sea de desarrollo). No la reutiliza ni la copia a archivos.

## 3. Cómo trabaja la IA

1. **Duda → preguntar.** Si algo no queda claro, la IA pregunta hasta confirmar que lo entendido es lo deseado. No asume ni inventa.
2. **Planear antes de ejecutar.** Todo trabajo empieza con un plan breve y claro de lo que se hará. Se ejecuta tras el visto bueno.
3. **Lluvia de ideas y análisis → resumen breve.** La IA responde con lo más importante y **pregunta** si se desea el análisis completo estructurado. Si sí, se guarda en **una sola ubicación**: `docs/analisis/<area>/AAAA-MM-DDTHH-MM-SS-titulo.md`, con la fecha y hora completas (formato 24 h, hora local) para trazar cuándo se hizo. El archivo también lleva el timestamp ISO completo en su encabezado. Nunca se deja regado por el proyecto.
4. **Respuestas y reportes con evidencia.** Al cerrar una tarea: qué cambió, archivos relevantes, verificación ejecutada y límites. Distinguir «implementado localmente», «CI verde» y «aceptado por QA».

## 4. Comandos y cambios: qué puede hacer la IA

**Permitido sin preguntar (solo lectura / local inocuo):** listar y leer archivos, buscar, `git status`, `git diff`, `git log`, y comprobaciones locales que no cambien estado compartido. También, **solo lectura** contra servicios externos: `gh` para listar y ver PR, checks, ejecuciones y anotaciones, y consultas a Neon dentro de `BEGIN READ ONLY` con `ROLLBACK` desde un script temporal (fuera del repositorio), sin imprimir credenciales ni filas con datos personales (conteos y metadatos del esquema). Nunca se lee ni se copia el contenido de `.env` al chat (§2.4).

**Prohibido ejecutar (la IA guía paso a paso al usuario):** instalar o actualizar dependencias, migraciones, scripts que escriban en BD, cualquier operación git que modifique historial o remoto, comandos de **escritura** contra Neon/GitHub/servicios (DDL/DML, comentarios, crear, aceptar o cerrar PR, ejecutar de nuevo flujos de CI), despliegues, borrados.

**Cualquier otro comando:** se pregunta primero y el usuario decide si se permite.

**Antes de cualquier cambio relevante** (y siempre antes de infraestructura), la IA indica:
- **Qué** se va a cambiar.
- **Para qué** (qué objetivo habilita).
- **Qué implica** y sus **riesgos**.
- **Qué se gana**, y **qué pasa si no se hace**.

Y espera confirmación.

## 5. Carriles por área y traspasos

Cada persona (o IA trabajando para ella) modifica **solo su carril**. Si detecta algo en otro carril, **no lo omite ni lo toca**: lo comunica.

| Carril | Zona | Si necesita algo de otro carril |
|---|---|---|
| **Frontend** | `Frontend/` | API nueva o cambio de contrato → solicitud a Backend |
| **Backend** | `Backend/src`, `Backend/test`, contratos API | SQL, esquema, índices → solicitud al DBA; ajuste de pantalla → solicitud a Frontend |
| **DBA** | Esquema, SQL de referencia, Neon | Es el único que aplica DDL |
| **QA** | `Frontend/e2e`, evidencia de aceptación | No modifica código de producto; reporta defectos al carril dueño |
| **Docs/CI** | `.github`, `.husky`, documentos raíz | Cambios al pipeline solo con permiso explícito (§2.2) |

**Solicitud de traspaso:** archivo en `docs/solicitudes/<area-destino>/AAAA-MM-DDTHH-MM-SS-titulo.md` (timestamp completo, hora local 24 h) con la plantilla del [anexo](#plantilla-solicitud). Mientras no sea atendida, el trabajo que depende de ella queda marcado como bloqueado en la bitácora.

**Trazabilidad de solicitudes:** el nombre del archivo **no cambia nunca** (así los enlaces en bitácora, planes y reportes siguen válidos). El estado vive en la línea `Estado:` de la propia solicitud, con uno de estos valores: `pendiente`, `en curso`, `atendida` o `rechazada`; al cambiarlo se anota fecha y motivo en una línea `Resolución:`. Cada cambio de estado se refleja en `docs/solicitudes/INDICE.md` (archivo, carril destino, urgencia, estado, fecha), que se mantiene al día en la misma tarea. Una solicitud que se reemplaza o se consolida en otra se marca con la nota «reemplazada por <archivo>» en el índice. No se responde por archivo a otro carril una solicitud ya atendida: basta cambiar el estado y avisar por el canal del equipo.

**Mejoras detectadas durante el trabajo:** no se implementan fuera del carril. Se anotan agrupadas por área destino en la solicitud o en la bitácora, para decidirlas después.

## 6. Seguridad y acceso

1. **Denegar por defecto.** Rol desconocido o ausencia de roles = cero permisos. Nunca se concede acceso por falta de datos (V23).
2. El servidor verifica sesión, cuenta activa, junta, rol y recurso en **cada** operación, incluidas lecturas. Ocultar botones o rutas en React es UX, no seguridad (V4).
3. **Autorización por rol en base de datos:** permisos asignados a cada rol en las tablas `permisos` y `roles_permisos` (catálogo de códigos fijo con slugs `modulo.accion`, alta de códigos solo por migración del DBA), una sola función de guardia que los lee en cada petición, sin escalada de privilegios y con pruebas negativas. La asignación la editan el superadmin y, en su junta, el administrador (decisión del responsable, 2026-11-13; SPEC §C y V54–V57).
4. **Validación con Zod en el servidor** para toda entrada. La validación del formulario es UX.
5. **Secretos:** solo en `.env` / `.env.local`, nunca en el repositorio, logs ni con prefijo `VITE_`. `.env.example` sin credenciales. Falta de variable requerida → fallo claro al arrancar.
6. **Auditoría:** cambios sensibles y su bitácora comparten transacción; si la auditoría falla, se revierte (V7). Registrar actor, ámbito, acción e ID; nunca contraseñas, hashes, tokens ni filas completas. Separar auditoría de negocio de logs técnicos.
7. **Errores:** nunca exponer stack traces ni mensajes internos al cliente; formato `{error:{code,message,details?}}`.
8. **Contraseñas:** la política vigente (12–128) no se cambia en silencio. Referencia para revisarla: NIST SP 800-63B-4 (sin mezclas obligatorias, comprobar contraseñas comunes). Cambiarla requiere análisis y autorización.

## 7. Datos y SQL

1. **Prohibido concatenar valores de usuario en SQL.** SQL parametrizado (`pg`) es válido; identificadores dinámicos solo desde listas controladas.
2. Cambios relacionados van en transacción. Dinero como texto/decimal, nunca aritmética financiera con `Number`.
3. Instantes reales con zona; fechas y horas civiles como `date`/`time`, sin convertir a UTC.
4. IDs, cascadas, borrados y retención se deciden **por entidad** con el DBA según el esquema vigente. Desactivar/cancelar cuando hay historial. Sin borrado físico en el alcance actual.
5. Esquema: lo define el DBA. La IA introspecciona (solo lectura), prueba en PostgreSQL embebido y propone SQL; nunca lo aplica.

## 8. Frontend y accesibilidad

1. Respetar el sistema visual aprobado, `Frontend/CLAUDE.md` y los tokens existentes. No cambiar fuentes ni paleta por documentos externos.
2. Tailwind v4: usar clases directas del tema o `bg-(--variable)`; **nunca** `bg-[--variable]` (compila a CSS inválido sin avisar).
3. Elementos semánticos, `label` asociado a cada campo, foco y teclado, nombres accesibles, contraste AA (4.5:1 texto normal, 3:1 grande).
4. Estados completos: carga, vacío, error, éxito, reintento y prevención de doble envío. El formulario conserva datos ante un fallo (V15). Al cambiar de junta se descartan datos previos (V14).
5. Sin dependencias nuevas para cumplir una plantilla: evaluar necesidad, mantenimiento y confirmar con el usuario (§2.2).

## 9. Pruebas y lineamientos de QA

**Pruebas (todas las áreas):**
- Cobertura por riesgo: reglas de negocio, cálculos, seguridad, errores y límites. No pruebas que repitan una implementación trivial.
- Obligatorias en cambios sensibles: permisos **negativos**, aislamiento entre juntas, rollback, concurrencia/idempotencia donde aplique.
- Bases de datos de prueba desechables (PGlite / PostgreSQL embebido). Nunca contra Neon ni con credenciales reales.
- Sin pausas fijas en E2E: sincronizar con petición y render (V20).

**Lineamientos de QA:**
1. QA parte de criterios de aceptación escritos antes de probar (en la solicitud o el plan).
2. Registrar evidencia: pasos, datos usados, resultado esperado y obtenido, captura o salida relevante.
3. Probar el camino feliz **y** los negativos: sin permiso, otra junta, cuenta inactiva, datos inválidos, doble envío.
4. Un defecto se reporta al carril dueño con pasos para reproducirlo; QA no lo corrige en código de producto.
5. Verificar en móvil y escritorio y con navegación por teclado en pantallas nuevas.
6. «CI verde» no equivale a «QA aprobado» ni a «listo para desplegar».

## 10. Commits, bitácora y entrega

1. Commits solo los hace el usuario (§2.1). Los PR siguen §11. Formato: `feat:` `fix:` `refactor:` `style:` `types:` `db:` `test:` `docs:` `chore:`. Ramas: `feature/…`, `fix/…`, `chore/…`.
2. **Bitácora:** toda tarea terminada agrega una entrada **al inicio** de `docs/BITACORA.md` (fecha, área, qué cambió, por qué, archivos, quién lo pidió, bloqueos). Entradas breves.
3. `SPEC.md` mantiene objetivo, restricciones técnicas, interfaces, invariantes §V, tareas **pendientes/activas** y causas de bugs §B. Tareas terminadas pasan a la bitácora.
4. Un bug nuevo → §B + evaluar si requiere un §V nuevo (skill `backprop`).
5. Checklist antes de dar algo por terminado: entradas validadas con Zod · permisos verificados en servidor · auditoría atómica · SQL parametrizado · estados de UI completos · pruebas negativas · sin `console.log` de depuración · sin secretos · migraciones **preparadas, no aplicadas** · bitácora actualizada.

## 11. Pull requests y ramas

1. **Nadie acepta un pull request por su cuenta.** La IA nunca abre, aprueba ni acepta (merge) un PR. Solo los **coordinadores** aceptan PR.
2. **Hacia `develop`** (rama donde van todos los PR de desarrollo): pueden aceptarlos el **coordinador de Backend** y el **coordinador de Frontend**, cada uno en su carril. Un PR que toca ambos carriles lo revisan los dos.
3. **De `develop` hacia `main`:** solo el **coordinador de QA** puede abrir ese PR, y únicamente cuando la funcionalidad, el feature o el fix (o el sistema completo, según el caso) ya fue **validado** con evidencia (§9). Lo acepta únicamente la **coordinadora de QA**, cuando esté segura de la validación y con la aprobación de los coordinadores de las demás áreas.
4. Nadie hace push directo a `develop` ni a `main`; todo entra por PR.
5. Quien abre un PR a `develop` deja la bitácora actualizada (§10.2) y enlaza las solicitudes de traspaso relacionadas.

---

<a id="plantilla-solicitud"></a>
## Anexo — Plantilla de solicitud de traspaso

Archivo: `docs/solicitudes/<area-destino>/AAAA-MM-DDTHH-MM-SS-titulo.md` (timestamp completo, hora local 24 h)

```markdown
# <Título corto>
- Fecha y hora (ISO completo):
- De (área / persona):
- Para (área):
- Urgencia: baja | media | alta
- Estado: pendiente | en curso | atendida | rechazada
- Resolución: (fecha y motivo al cambiar de estado; se refleja en `docs/solicitudes/INDICE.md`)

## Qué se necesita
## Para qué (qué desbloquea)
## Impacto si se hace / riesgos
## Impacto si no se hace
## Criterios de aceptación
## Referencias (archivos, V#, T#)
```
