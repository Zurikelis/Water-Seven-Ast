# Convenciones comunes y permisos para los módulos del Figma (Cobros, Finanzas, Tarifa por conexión, Servicio)
- Fecha y hora (ISO completo): 2026-11-12T05:53:30-06:00
- De (área / persona): Frontend
- Para (área): Backend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-16T08:24:44-06:00. Backend y consumo Frontend integrados para módulos acordados; catálogos de permisos y contratos actuales, sin fallback de navegador. Ver reporte de integración del 16 de noviembre. Implementado y verificado localmente; CI remoto, despliegue y aceptación QA pendientes.

> Documento base. Las solicitudes `contratos-cobros`, `contratos-finanzas`, `contratos-tarifa-por-conexion` y `contratos-servicio` (mismo día) lo referencian. Todo es **borrador v1**: Frontend ajusta o anexa campos al construir cada pantalla y lo deja anotado aquí o en la solicitud correspondiente.

## Qué se necesita
Que Backend adopte estas convenciones al implementar los endpoints de las solicitudes hermanas, o responda con las objeciones.

### 1. Alcance de ruta y seguridad
- Todo cuelga de `/juntas/:juntaId/...`. Sesión, cuenta activa, junta, rol y recurso se verifican en **cada** operación, incluidas las lecturas (SPEC V4, V26). Operación y auditoría en la misma transacción (V7). Entradas validadas con Zod.
- Errores con el formato vigente `{error:{code,message,details?}}`. Frontend distingue: `401/403` → sesión/permiso, `422/400` → mostrar `message`/`details` y conservar el formulario (V15), `409` → conflicto con causa legible, `5xx` → error con reintento.

### 2. Tipos de datos en el contrato (camelCase)
| Dato | Formato |
|---|---|
| Identificadores | `number` entero (incluye `bigint` de `cargos`, `pagos`, `movimientos`; no superan 2^53) |
| Dinero | **texto decimal con 2 decimales**, p. ej. `"110.00"`, en respuestas **y** cuerpos (RULES §7.2). Nunca `number` |
| Fecha civil | `"AAAA-MM-DD"` (`date`), sin conversión a UTC |
| Hora civil | `"HH:MM"` o `"HH:MM:SS"` (`time`) |
| Instante real | ISO 8601 con zona (`timestamptz`), p. ej. `"2026-11-12T05:53:30-06:00"` |
| Nulos | `null` explícito, nunca cadena vacía |
| Listas largas | `?limit=50&offset=0` → `{ "items": [...], "total": n }`. Listas cortas de catálogo pueden seguir siendo arreglo plano como hoy |
| Estados/enum | exactamente los valores del diccionario de datos (6-nov-2026) |

### 3. Detección de «módulo aún no disponible» (clave para la demostración)
Mientras un endpoint no exista, Frontend mostrará datos de demostración **solo en desarrollo**. Para no confundirlo con errores reales, Frontend usa únicamente esta señal ya existente en `Backend/src/errors/error-handler.ts`:
`404` con `error.code === "NOT_FOUND"` y `error.message` que empieza por `Ruta no encontrada:`.
- **Ruego no cambiar ese mensaje** sin avisar. Un `404 NOT_FOUND` con otro mensaje («Recurso no encontrado», «Usuario no encontrado en la junta») es un error real y **nunca** activa la demostración.
- `401`, `403`, `5xx` y errores de red tampoco activan la demostración.
- Al registrarse la ruta real, la marca de demostración desaparece sin cambiar la pantalla (criterio de retiro, ver §5).

### 4. Permisos nuevos (slugs `modulo.accion`, mapa estático)
Frontend solo usa `auth.can('<slug>')` para mostrar rutas y botones; la autoridad es de Backend (V4).

| Slug | Para qué |
|---|---|
| `cobros.ver` | Leer cargos, pagos, pagos por verificar, morosos, suspensiones |
| `cobros.editar` | Registrar pagos, generar mensualidades y cargos anticipados |
| `cobros.verificar` | Aprobar/rechazar pagos pendientes de verificación |
| `cobros.anular` | Anular pagos y cargos |
| `cobros.suspender` | Suspender y reconectar conexiones |
| `finanzas.ver` | Cuentas, movimientos, saldos de corte, categorías, informes |
| `finanzas.editar` | Crear/editar cuentas, gastos, saldos de corte, anular movimientos |
| `servicio.ver` | Interrupciones y mantenimientos |
| `servicio.editar` | Crear/editar interrupciones y mantenimientos |

- **Tarifa aplicada por conexión** reutiliza `catalogos.ver` / `catalogos.editar` (ya existen), por pertenecer al módulo Tarifas.
- Sugerencia de separación de funciones: quien registra un pago (`cobros.editar`) **no** debería verificarlo (`cobros.verificar`). La asignación por rol es decisión de Backend (rol desconocido = cero permisos, V23).
- `categorias_financieras` y `mapeo_cargo_categoria` **no tienen `junta_id`** (ver solicitud al DBA). Se propone que sus escrituras sean solo del superadmin, como el catálogo de roles (V5).

### 5. Criterios de retiro de la demostración (por módulo)
Frontend retira la demostración de un módulo cuando todos sus endpoints responden en desarrollo y QA. No requiere acción de Backend más que publicar el endpoint con este contrato.

## Para qué (qué desbloquea)
Pantallas de Cobros, Finanzas, Tarifa por conexión e Interrupciones/Mantenimientos del Figma «Juntas de Agua», hoy visibles con datos de demostración en desarrollo.

## Impacto si se hace / riesgos
- Backend define 9 permisos nuevos y los asigna a roles. Riesgo: dar `cobros.editar` y `cobros.verificar` al mismo rol anula el control dual.
- Dinero como texto decimal difiere de algunos endpoints actuales que devuelven `number` (p. ej. `montoMensual`); conviene unificar a futuro, no es bloqueante.

## Impacto si no se hace
Frontend sigue en demostración sin fecha de retiro; los contratos quedan sin acordar y habrá retrabajo.

## Criterios de aceptación
- Cada endpoint de las solicitudes hermanas cumple §1–§3.
- Pruebas negativas: sin permiso, otra junta, cuenta inactiva, datos inválidos y doble envío (RULES §9).
- OpenAPI actualizado.

## Referencias
SPEC V4, V7, V14, V15, V23, V26, V29; RULES §6, §7; diccionario de datos 6-nov-2026; `Backend/src/security/policy.ts`; `Backend/src/errors/error-handler.ts`.
