# Contrato de la bitácora: quién, junta, categoría de acción y filtros por persona y categoría
- Fecha y hora (ISO completo): 2026-11-19T14:05:00-06:00
- De (área / persona): Backend
- Para (área): Frontend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-19 — integrada en la pantalla de Bitácora (rediseño fase 2) con la autorización de Frontend vigente: tabla con persona, correo, rol «+N», junta por nombre, acción coloreada por categoría y módulo legible; filtros por persona y por tipo de acción en una fila, con «Más filtros» para lo avanzado. El `detalle.cambios` (antes y ahora) ya se muestra si el servidor lo envía; falta su captura en Backend (fase 3).

## Qué se necesita
Fase 1 del rediseño de la pantalla de Bitácora (decisiones del responsable del 2026-11-19). Todo es **aditivo**: la lista sigue siendo un array y no se quita ningún campo.

### 1. Campos nuevos en cada evento
`GET /juntas/:juntaId/bitacora` y `GET /bitacora` (superadmin) agregan a cada evento:
```json
{
  "categoria": "sesion | creacion | edicion | anulacion",
  "usuario": { "nombre": "Edward Espinal", "correo": "edward@…", "roles": ["Administrador", "Tesorero"] },
  "junta": { "nombre": "Junta Administradora de Agua…" }
}
```
- `usuario` es `null` cuando lo hizo el sistema (sin cuenta). `nombre` es primer nombre y primer apellido. `roles` son los **roles activos de esa persona en la junta del evento** (la propia de su cuenta si el evento no tiene junta), en orden alfabético; el superadmin figura como «Superadministrador». Nunca viene el DNI ni credenciales.
- `junta` es `null` si el evento no tiene junta.
- `usuarioId` y `juntaId` se conservan.
- El correo solo lo reciben quienes ya pueden consultar la bitácora (`bitacora.ver`): administrador y superadmin.

### 2. Categoría para el color
Una sola clasificación del servidor, igual para el filtro y para la insignia:
| `categoria` | Acciones |
|---|---|
| `sesion` | `LOGIN`, `LOGOUT`, `REFRESH`, `REFRESH_REUTILIZADO`, `CAMBIO_PASSWORD`, `SOLICITUD_RECUPERACION`, `RESET_PASSWORD` |
| `creacion` | `CREAR_*`, `REGISTRAR_*`, `APROBAR_*`, `ACEPTAR_*`, `ACTIVAR_*`, `GENERAR_*`, `CARGAR_*`, `SUBIR_*`, `IMPORTACION_*`, `PAGO_REGISTRADO`, `INFRACCION_REGISTRADA` |
| `anulacion` | `ANULAR_*`, `CANCELAR_*`, `QUITAR_*`, `ELIMINAR_*`, `REVOCAR_*`, `RECHAZAR_*`, y las que terminan en `_ELIMINAR`, `_ANULADO`, `_RECHAZADO`, `_SUSPENDIDA` |
| `edicion` | todo lo demás (por ejemplo `EDITAR_*`, `ESTADO_*`, `ASIGNAR_*`, `PAGO_VERIFICADO`, `CONEXION_RECONECTADA`) |

El texto legible de cada acción («Inicio de sesión», «Pago registrado») lo pone Frontend; si una acción no está en su diccionario, humanizar el código.

### 3. Filtros nuevos (lista y `…/resumen`)
- `persona`: texto de 1 a 80 caracteres que se busca, **literal y sin distinguir mayúsculas**, en el nombre completo o el correo de quien hizo el cambio. Reemplaza al filtro «Usuario (ID)» en la fila principal (`usuarioId` sigue existiendo).
- `categoria`: `sesion`, `creacion`, `edicion` o `anulacion`.
- Valores inválidos (vacío, más de 80 caracteres, categoría desconocida) responden `400`.
- Se combinan con `modulo`, `accion`, `tabla`, `registroId`, `desde` y `hasta`, como hasta ahora.

## Para qué (qué desbloquea)
La tabla nueva de la bitácora: persona con correo y rol, junta por nombre, acción con color, módulo legible y filtros en una sola fila. El detalle con el antes y el después llega en una fase posterior (`detalle.cambios`) y será opcional.

## Impacto si se hace / riesgos
Bajo: campos aditivos. Más datos por fila: el correo es dato personal, visible solo con `bitacora.ver`.

## Impacto si no se hace
La bitácora sigue mostrando números de usuario y de junta.

## Criterios de aceptación
- Un evento de una persona muestra su nombre, correo y roles, y el nombre de la junta.
- Filtrar por persona con parte del nombre o del correo devuelve solo sus eventos.
- Filtrar por categoría devuelve solo esa categoría, también en el resumen.

## Referencias (archivos, V#, T#)
`Backend/src/modules/bitacora/`, `Backend/test/bitacora-persona.test.ts`; SPEC I.bitacora; V4, V7, V23. Continúa `docs/solicitudes/frontend/2026-11-19T10-10-51-bitacora-resumen-modulo-y-recurso.md` y la solicitud al DBA `dba/2026-11-19T13-26-20-bitacora-cambios-antes-y-despues.md`.
