# Permiso `ia.consultar` para el Asistente IA (Mizu)
- Fecha y hora (ISO completo): 2026-12-02T02:23:31-06:00
- De (área / persona): Backend (preparado por la IA a pedido del responsable)
- Para (área): DBA (el responsable actúa como DBA en este proyecto aislado)
- Urgencia: alta
- Estado: atendida
- Resolución: 2026-12-02 — aplicado por el responsable (DBA) en `Branch-Equipo-Miguel`; verificado en solo lectura: 36 permisos e `ia.consultar` en los 7 roles admin_jN, ningún otro rol.

## Qué se necesita
Agregar el código `ia.consultar` al catálogo `permisos` y asignarlo al rol administrador (`admin_j<N>`) de cada junta existente. Solo en la rama de Neon `Branch-Equipo-Miguel`.

```sql
-- Permiso ia.consultar (Asistente IA, Mizu). El catálogo pasa de 35 a 36 códigos.
-- Idempotente: se puede ejecutar más de una vez sin duplicar (ON CONFLICT DO NOTHING).
-- Orden de despliegue: aplicar ANTES de arrancar el Backend que incluye ia.consultar en knownPermissions;
-- sin este código el Backend se niega a arrancar (V56).
-- Efecto: al insertar filas en roles_permisos, los triggers suben auth_version de los administradores
-- (sus sesiones abiertas se cierran una vez; es lo esperado).

BEGIN;

-- 1. Catálogo
INSERT INTO public.permisos (codigo, descripcion) VALUES
  ('ia.consultar', 'Consultar el Asistente IA (solo lectura; cada consulta exige además el permiso de su módulo)')
ON CONFLICT (codigo) DO NOTHING;

-- 2. Asignación: cada rol administrador de junta (admin_j<N>) recibe el código nuevo.
INSERT INTO public.roles_permisos (rol_id, permiso_id)
SELECT r.rol_id, p.permiso_id
FROM public.roles r
JOIN public.permisos p ON p.codigo = 'ia.consultar'
WHERE r.codigo = 'admin_j' || r.junta_id
ON CONFLICT DO NOTHING;

COMMIT;

-- 3. Verificación (solo lectura; ejecutar después del COMMIT)
--    a) Debe devolver 36.
-- SELECT count(*) AS permisos FROM public.permisos;
--    b) Debe devolver 0 (ningún admin_jN sin el permiso).
-- SELECT count(*) FROM public.roles r
--   WHERE r.codigo = 'admin_j' || r.junta_id
--     AND NOT EXISTS (SELECT 1 FROM public.roles_permisos rp JOIN public.permisos p USING (permiso_id)
--                     WHERE rp.rol_id = r.rol_id AND p.codigo = 'ia.consultar');
--    c) Las juntas nuevas no requieren cambio: sp_crear_roles_junta ya asigna al admin_jN todo el catálogo.
```

Sin cambios de esquema (DDL): solo datos de catálogo. Los demás roles (tesorero, secretario, etc.) no reciben el permiso; el administrador de cada junta puede asignarlo desde Roles y permisos.

## Para qué (qué desbloquea)
Que el Backend exija `ia.consultar` en `POST /juntas/:juntaId/asistente-ia/consultas` y que el Frontend muestre Mizu solo a quien lo tenga (decisión del responsable, 2026-12-02: `ia.consultar` más el permiso del módulo de cada consulta).

## Impacto si se hace / riesgos
- Los administradores de junta deberán iniciar sesión de nuevo una vez (trigger de `auth_version`).
- Ninguna otra rama ni la base original se ven afectadas.

## Impacto si no se hace
El Backend con el módulo del asistente no arranca contra la rama (V56: falta un código de `knownPermissions`).

## Criterios de aceptación
1. `permisos` tiene 36 filas, incluida `ia.consultar`.
2. Todo `admin_j<N>` tiene `ia.consultar`; ningún otro rol cambia.
3. Ejecutar el script dos veces no duplica filas.

## Referencias
- `Backend/src/security/policy.ts` (`knownPermissions`), `docs/solicitudes/backend/2026-12-01T10-00-00-api-asistente-ia.md`.
- Mismo patrón que el 019 (`2026-11-15T13-06-45-solicitud-unica-dba.md`).
- V23, V39, V54, V56, V57; RULES §2.3 (la IA no aplica SQL en Neon).
