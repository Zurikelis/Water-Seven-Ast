# Contratos API del Sprint 2 y matriz de permisos de roles
- Fecha y hora (ISO completo): 2026-11-12T06:20:34-06:00
- De (área / persona): Backend / Edward
- Para (área): Frontend
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-16T08:24:44-06:00. Abonados, conexiones, cargos y pagos consumen API; RBAC dinámico ya integrado. Estados y dinero alineados; regresión local de 21 E2E de Abonados/Conexiones y suite completa al cierre. Implementado y verificado localmente; CI remoto, despliegue y aceptación QA pendientes.

## Qué se necesita
1. **Reemplazar los datos en memoria** de `Frontend/src/components/abonados-provider.tsx` (`ABONADOS_INICIALES`, `CONEXIONES_INICIALES`, `CARGOS_INICIALES`, `PAGOS_INICIALES`) por llamadas a la API, con el patrón de `catalogos-provider.tsx` (`useApiResource`).
2. **Alinear estados con la base real** (no los del mock):
   - Conexión: `solicitada | activa | suspendida | cancelada` (hoy el mock usa "En trámite" e "Inactiva").
   - Cargo: `pendiente | parcial | pagado | anulado`.
   - Pago: `registrado | anulado`; verificación `no_requerida | pendiente | verificado | rechazado`; método `efectivo | transferencia | deposito | cheque` (los no efectivo exigen referencia).
3. **Dinero como texto** con 2 decimales (`"150.00"`); no convertir a `Number` para sumar.
4. **Operar con cuenta `admin_jN` o superadmin**: mientras no haya RBAC dinámico, los demás roles tienen cero permisos (V23). La UI debe ocultar acciones según `auth.can('<modulo>.<accion>')`, pero el servidor es quien decide (V4).
5. **RBAC (bloqueado por DBA):** cuando existan las tablas de permisos se entregará el contrato para la matriz módulo × acción en `rol-drawer.tsx` (mapear a los slugs `modulo.accion`). Hasta entonces no implementar.

## Para qué (qué desbloquea)
Pantallas de abonados, conexiones, cargos y pagos con datos reales y persistentes (V29).

## Impacto si se hace / riesgos
Los textos de error de reglas de negocio vienen en español desde la base (409); mostrarlos tal cual en un aviso accesible. Cambio de junta debe descartar datos previos (V14).

## Impacto si no se hace
El Sprint 2 queda como mockup; nada persiste.

## Criterios de aceptación
- Recarga de página conserva abonados, conexiones, cargos y pagos.
- Un pago mayor a la deuda muestra el mensaje del servidor sin perder lo escrito (V15).

## Referencias (archivos, V#, T#)
Contratos: ver sección "API que se construye" del plan de Backend y `/docs` (OpenAPI) una vez desplegado local. V4, V14, V15, V23, V29.

## Disponibilidad al cierre de Parte 1
Solo se entregan GET /juntas/:juntaId/usuarios/:usuarioId, POST /juntas/:juntaId/usuarios/:usuarioId/reset-password (password, 12–128 caracteres) y PATCH /roles/:rolId/estado (active booleano). Los contratos de §3.3 son futuros: no consumir endpoints operativos hasta la Parte 2. Sin RBAC dinámico ni matriz editable.

## Actualización Parte 2 — 2026-11-12T07:04:59-06:00

Backend T9–T12 disponible localmente: abonados, conexiones, cargos/mensualidades y pagos, cableados en registerOperacion. Los 24 endpoints operativos de §3.3 del plan Parte 2 se publican en /docs/json con bearerAuth. Los tres endpoints S1 de la Parte 1 siguen disponibles. La sección anterior registra disponibilidad histórica al cerrar Parte 1.

Dinero de operación: texto decimal con dos posiciones; entradas positivas estrictamente texto, nunca Number. Estados y permisos conservan contrato de esta solicitud. Reconexión pendiente puede crear cargo y devuelve reconectada=false con deuda; no mostrar éxito de reconexión hasta reconectada=true. Pegue manual.

Evidencia local: 237 pruebas aprobadas en 29 archivos y typecheck correcto. CI verde y aceptación QA no acreditadas. RBAC dinámico continúa bloqueado por DBA y decisión de reglas; solo superadmin/admin_jN reciben permisos operativos. Frontend debe validar el consumo y UX según V14/V15; no se modificaron pantallas en este trabajo.

Plan: docs/analisis/backend/2026-11-12T05-55-51-plan-parte2-s2-modulos-operacion.md. Propuesta SPEC pendiente: docs/analisis/backend/2026-11-12T07-03-20-propuesta-spec-s2.md.
