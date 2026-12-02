# Ampliar la capacidad del tipo de reclamo
- Fecha y hora (ISO completo): 2026-11-16T07:05:55-06:00
- De (área / persona): Backend / integración Frontend parte 3 autorizada
- Para (área): DBA
- Urgencia: alta
- Estado: atendida
- Resolución: 2026-11-16T08:23:00-06:00. El responsable confirma corrección del DBA en las tres ramas y referencia regenerada. La captura local usa varchar(500); alta y PATCH distribucion pasan sin truncar. Cierre local: 19/19 pruebas Backend y 17/17 E2E de reclamos. Sin modificar referencia ni ejecutar DDL por el agente; CI y aceptación QA pendientes.

## Qué se necesita
Revisar y ampliar `public.reclamos.tipo`, hoy `varchar(10)`, para permitir `distribucion` (12 caracteres), y entregar la referencia regenerada. Mantener los ocho valores del contrato y el CHECK vigente. Propuesta: capacidad mínima 12, o el tamaño que decida DBA. No se ha aplicado SQL ni alterado la referencia local.

## Para qué
Desbloquear el octavo tipo de problema documentado en I.reclamos y su integración con la conexión. Los otros siete tipos caben; el tipo distribución falla tanto en alta como en edición.

## Evidencia local
- `Backend/src/db/generated-development/schema.ts:192`: `tipo: varchar({ length: 10 }).notNull()`.
- Mismo archivo, CHECK `reclamos_tipo_check`: incluye `distribucion`.
- Snapshot `0000_tired_richard_fisk.sql`, tabla reclamos: mismo límite y CHECK.
- `cmd /c "npx vitest run test/contratos-reclamos-frontend.test.ts --maxWorkers=2"`, Backend: PATCH `{tipo:"distribucion"}` esperado 200, obtenido 500. Diagnóstico interno capturado únicamente en prueba local: `value too long for type character varying(10)`. La respuesta pública sigue siendo genérica.
- Regresión mantiene expectativa de éxito, sin skip/xfail ni ensanchar la fixture artificialmente.

## Impacto y riesgos
Permitir el valor ya aprobado en el catálogo; revisar vistas, funciones y consumidores al ampliar el tipo. El DBA decide y aplica DDL por entorno. Backend consumirá la nueva referencia y repetirá pruebas PGlite después de la entrega.

## Impacto si no se hace
Parte 3 permanece con gate de contrato fallido para distribución. La interfaz conserva el formulario ante este error; no puede persistir ese tipo.

## Criterios de aceptación
- Alta y PATCH abierto con `tipo: distribucion` persisten el valor completo y responden 201/200.
- Catálogo/check de ocho tipos conservado; entradas fuera de catálogo rechazadas.
- Referencia regenerada por DBA y regresión local verde; sin DDL cloud por agente.

## Referencias
SPEC I.reclamos, V62, B49; contrato `frontend/2026-11-15T14-34-05-contrato-reclamos.md`; plan parte 3; `Backend/test/contratos-reclamos-frontend.test.ts`.
