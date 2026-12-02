# Categorías financieras y destino contable: permitirlos con finanzas.editar y no solo al superadmin
- Fecha y hora (ISO completo): 2026-11-25T01:05:00-06:00
- De (área / persona): Frontend / responsable del proyecto (decisión del responsable, 2026-11-25)
- Para (área): Backend
- Urgencia: alta
- Estado: rechazada
- Resolución: 2026-11-25 — retirada por el solicitante: la premisa era incorrecta. `categorias_financieras` es un catálogo **global** (sin `junta_id`; único por nombre y tipo en toda la plataforma), por eso solo el superadmin lo edita. Permitir que el administrador de una junta lo cambie afectaría a todas las juntas. Queda a la espera de una nueva decisión del responsable (ver bitácora del 2026-11-25).

## Qué se necesita
Hoy estas rutas de `Backend/src/modules/finanzas/finanzas.routes.ts` tienen `rootOnly: true` (solo superadmin):
- `POST /juntas/:juntaId/categorias-financieras`
- `PATCH /juntas/:juntaId/categorias-financieras/:registroId`
- `PATCH /juntas/:juntaId/categorias-financieras/:registroId/estado`
- `PUT /juntas/:juntaId/mapeo-cargo-categoria/:tipoCargo`

Pedimos que las gestione quien tenga **`finanzas.editar` en esa junta** (el administrador de la junta incluido), como ya dice SPEC §I.finanzas («cambios → finanzas.editar»). Las lecturas siguen con `finanzas.ver`. La auditoría, la normalización de nombres y las reglas de duplicados no cambian.

## Para qué (qué desbloquea)
El superadmin ya no entra a los módulos operativos (decisión del responsable): hoy **nadie puede crear categorías ni cambiar el destino contable desde la aplicación**. Sin categorías no se pueden registrar gastos ni usar el destino de los cargos.

## Impacto si se hace / riesgos
- Más roles pueden alterar el catálogo contable: el permiso `finanzas.editar` ya existe y el administrador de la junta lo tiene; si otro rol lo recibe, también podrá hacerlo.
- ⚠️ Corrección: las categorías NO son por junta; son un catálogo global. Esta solicitud fue retirada por eso.
- El Frontend cambiará los botones de «Solo superadmin» a `finanzas.editar` **cuando esta solicitud esté atendida** (hasta entonces ese trabajo queda bloqueado).

## Impacto si no se hace
Las categorías y el destino contable no se pueden crear ni cambiar desde la aplicación. Dos pruebas E2E (categorías y destino de los cargos) siguen en `fixme`.

## Criterios de aceptación
- Con `finanzas.editar` en la junta: crear, editar y activar/desactivar una categoría → 201/200; cambiar el destino de un tipo de cargo → 200.
- Sin `finanzas.editar` (p. ej. un rol con solo `finanzas.ver`) → 403; otra junta → 403 o 404.
- Prueba negativa por rol en `Backend/test` (guardia de finanzas) y auditoría atómica verificada.

## Referencias (archivos, V#, T#)
- `Backend/src/modules/finanzas/finanzas.routes.ts` (líneas con `rootOnly: true` de categorías y mapeo), SPEC §I.finanzas, V23, V59.
- Frontend: `pages/finanzas-categorias.tsx` (`esSuperadmin`), `components/finanzas/destino-cargos-dialog.tsx`, pruebas `finanzas-morosos.spec.ts` (2 en `fixme`).
