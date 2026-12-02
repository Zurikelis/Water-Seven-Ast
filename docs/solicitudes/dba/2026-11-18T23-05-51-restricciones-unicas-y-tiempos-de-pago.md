# Nombres de restricciones únicas y tiempos de fn_registrar_pago (solo lectura; QA M-09 y COB-CAJ-03)
- Fecha y hora (ISO completo): 2026-11-18T23:05:51-06:00
- De (área / persona): Backend (rama `fix/qa-backend-correcciones`)
- Para (área): DBA
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-18 — revisión de solo lectura del DBA, sin cambios.
  - **Punto 1:** QA y production son idénticas (49 y 48 objetos únicos; la única diferencia es `ux_juntas_sellos_objeto`, porque `juntas_sellos` aún no está en production). Los nombres coinciden con `Backend/src/errors/duplicados.ts`, incluidas las reglas exacta y normalizada de usuario y correo. Falta confirmar `categorias_financieras_nombre_tipo_key`, que no aparece en la tabla del DBA.
  - **Punto 2:** `pg_stat_statements` no está instalada en QA ni en production. En production, la consulta que recorre los cargos tardó 2,4 ms de ejecución y 15,6 ms de planificación (caché fría), con índices. El cómputo usa `suspend_timeout_seconds=0` (el valor por defecto de Neon) y autoescalado de 0,25 a 2 CU.
  - **Conclusión provisional del DBA:** la función no parece lenta por sí misma; la sospecha principal es el arranque en frío del cómputo.
  - **Pendiente por decisión del responsable:**
    - Corregir el mapeo IV004 de `sp_invitacion_aceptar` para `ux_usuarios_usuario_norm` (caso concurrente de B43).
    - Instalar `pg_stat_statements` en QA, condicionado a la medición de QA.
    - Ajustar la suspensión del cómputo.

## Qué se necesita
Todo es **solo lectura**, sin DDL ni DML.
1. **B2:** en `development`, `qa` y `production`, el resultado de:
   ```sql
   SELECT conrelid::regclass AS tabla, conname AS nombre FROM pg_constraint WHERE contype='u' AND connamespace='public'::regnamespace
   UNION ALL
   SELECT (tablename)::text, indexname FROM pg_indexes WHERE schemaname='public' AND indexdef LIKE 'CREATE UNIQUE INDEX%'
   ORDER BY 1,2;
   ```
   Backend traduce estos nombres al campo duplicado (`Backend/src/errors/duplicados.ts`). Hoy los toma de la referencia de development. Una diferencia de nombre hace que la respuesta vuelva al mensaje genérico, sin error.
2. **B7:** en la rama usada por QA, si `pg_stat_statements` está disponible, `calls`, `mean_exec_time` y `max_exec_time` de las consultas que contengan `fn_registrar_pago`. Indicar también el tiempo de suspensión del cómputo de Neon y su región. **No ejecutar `EXPLAIN ANALYZE` sobre `fn_registrar_pago`**, porque registra un pago real.

## Para qué (qué desbloquea)
1. Confirmar que el 409 con campo funciona igual en qa y production.
2. Separar el tiempo propio de la función del tiempo de Render y de la red en la demora reportada (COB-CAJ-03).

## Impacto si se hace / riesgos
Ninguno: solo consultas de catálogo y estadísticas.

## Impacto si no se hace
1. El 409 con campo queda verificado solo contra la referencia de development.
2. La causa de la demora sigue sin determinar.

## Criterios de aceptación
1. Lista de nombres por rama, o confirmación de que coinciden con development.
2. Cifras de `pg_stat_statements` (o aviso de que no está disponible), tiempo de suspensión y región de Neon.

## Referencias (archivos, V#, T#)
`Backend/src/errors/duplicados.ts`, `docs/analisis/backend/2026-11-18T22-25-44-incidencias-qa-b2-b5-b6-b7.md` (B7); V7, V34; SPEC T40.
