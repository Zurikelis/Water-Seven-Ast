# Carga inicial de permisos y asignación de roles administradores (script 018)
- Fecha y hora (ISO completo): 2026-11-13T20:00:00-06:00
- De (área / persona): Backend / Edward
- Para (área): DBA
- Urgencia: alta
- Estado: atendida
- Resolución: 2026-11-13 — el DBA aplicó el script 018 sin cambios en development, qa y production (29 permisos; admin_jN con todos; otros roles sin permisos; superadmin sin filas) e igualó las tres ramas (informe «Carga de permisos (018) e igualación de ramas»).

## Qué se necesita
Revisar, ajustar si hace falta y **aplicar el script 018** que carga todos los permisos del sistema en la tabla `permisos` y asigna a cada rol administrador de junta (`admin_j<N>`) todos los permisos en `roles_permisos`. Es la «carga inicial» que pidió el DBA en su informe del 13 de noviembre (pendiente 1 y 8).

El script completo está en la sección «Script propuesto» al final de este documento. En resumen:
1. **Catálogo de 29 permisos** con descripción, formato `modulo.accion` (`^[a-z]+\.[a-z_]+$`, verificado):
   - Administración (13): `usuarios.ver`, `usuarios.crear`, `usuarios.editar`, `usuarios.asignar_roles`, `roles.ver`, `roles.crear`, `roles.editar`, `roles.permisos`, `juntas.ver`, `juntas.editar`, `catalogos.ver`, `catalogos.editar`, `bitacora.ver`.
   - Abonados y conexiones (7): `abonados.ver`, `abonados.crear`, `abonados.editar`, `conexiones.ver`, `conexiones.crear`, `conexiones.editar`, `conexiones.estado`.
   - Cobros (5): `cobros.ver`, `cobros.editar`, `cobros.verificar`, `cobros.anular`, `cobros.suspender`.
   - Finanzas y servicio (4): `finanzas.ver`, `finanzas.editar`, `servicio.ver`, `servicio.editar`.
   - Son los 26 códigos vigentes del Backend más **tres nuevos**: `roles.crear`, `roles.editar` y `roles.permisos`, necesarios para que un administrador pueda crear roles y asignarles permisos desde el panel.
2. **Asignación inicial** en `roles_permisos`: cada rol `admin_j<N>` recibe los 29 permisos; **los demás roles (tesorero, secretario, fontanero, cobrador, etc.) quedan sin permisos**, como hoy. Después los asigna el administrador desde el panel.
3. **El rol `superadmin` no lleva filas.** El trigger `trg_roles_permisos_proteger_superadmin` las prohíbe y el Backend le concede todo el catálogo por código.
4. **Idempotente** (`ON CONFLICT DO NOTHING`) y dentro de una transacción. Incluye consultas de verificación en comentarios.

Aplicar en las tres ramas, en este orden: `development`, `pruebas(qa)` y `production`, **siempre después de 016 y 017** (en `qa` y `production` esos dos todavía no están aplicados).

## Para qué (qué desbloquea)
El Backend deja de tener los permisos escritos en código y los lee de estas tablas en cada petición (decisión del responsable del proyecto, SPEC §C, V5, V23, V39 y V54–V57). Con las tablas cargadas, el superadmin y los administradores de cada junta pueden crear roles y asignarles permisos desde el panel de administración, sin escalar privilegios.

## Impacto si se hace / riesgos
- Al insertar en `roles_permisos`, los triggers suben `auth_version` de los usuarios con los roles afectados: **se cierran sus sesiones una vez**. Es esperado.
- **Orden de despliegue:** este script debe aplicarse en una rama **antes** de desplegar el Backend nuevo en el entorno que use esa rama. Si no, los administradores de junta se quedarían sin permisos (el superadmin no, porque se resuelve por código) y la API se negaría a arrancar con un mensaje claro cuando `permisos` esté vacía.
- Los permisos nuevos que se agreguen en el futuro (por ejemplo, de módulos nuevos) entrarán por migración del DBA, que **también debe asignarlos a los roles `admin_j<N>`**, porque `sp_crear_roles_junta` solo da a un administrador nuevo los permisos que existan al crearlo.
- No toca `solicitudes_registro_junta`, `sp_crear_roles_junta` ni los triggers existentes.

## Impacto si no se hace
El RBAC dinámico no puede activarse en ningún entorno: los roles administradores quedarían sin permisos y el Backend no arrancaría con las tablas vacías.

## Criterios de aceptación
- `SELECT count(*) FROM permisos` devuelve 29 en cada rama donde se aplique.
- Cada rol `admin_j<N>` tiene 29 filas en `roles_permisos`; los demás roles, 0; el rol `superadmin`, 0 filas.
- Todos los códigos cumplen `^[a-z]+\.[a-z_]+$`.
- Una segunda ejecución del script no produce errores ni cambios.
- El DBA confirma por escrito en cuál rama se aplicó y cuándo, para coordinar el despliegue de cada entorno.

## Consulta adicional: `usuarios.dni`
Al introspeccionar `development` apareció un cambio que **no estaba en la solicitud ni en el informe**: `usuarios.dni` ahora es `varchar(13) NOT NULL`, con índice único `ux_usuarios_dni` y restricción `ck_usuarios_dni_formato` (`^[0-9]{13}$`). Backend lo adopta (el alta de usuarios y la aprobación del registro de juntas pedirán el DNI, y el superadmin lo escribe al aprobar). Se pide confirmar por escrito:
1. Que la regla es intencional (NOT NULL, único y de 13 dígitos).
2. En qué ramas está aplicada hoy (`development`, `pruebas(qa)`, `production`) y cuándo se aplicará en las demás.
3. Que todos los usuarios existentes ya tienen DNI válido (incluidas las cuentas de prueba y el superadmin).

## Script propuesto (018_carga_permisos_postgres.sql)
Propuesta de Backend para que el DBA la revise, la ajuste si hace falta y la aplique. Backend no ejecuta SQL contra Neon.

```sql
-- 018_carga_permisos_postgres.sql
-- PROPUESTA DE BACKEND: el DBA la revisa, la ajusta si hace falta y la aplica. Backend no ejecuta SQL contra Neon.
-- Carga inicial del catalogo de permisos (tabla permisos) y de las asignaciones iniciales (roles_permisos),
-- que reproducen el comportamiento vigente: cada rol admin_jN con todos los permisos y los demas roles sin permisos.
-- El rol superadmin NO lleva filas: el trigger trg_roles_permisos_proteger_superadmin las prohibe y el Backend le
-- concede todo el catalogo por codigo.
--
-- Requisitos: scripts 016 y 017 ya aplicados en la rama de destino.
-- Idempotente: se puede ejecutar mas de una vez sin duplicar (ON CONFLICT DO NOTHING).
-- Orden de despliegue: aplicar este script en la rama ANTES de desplegar el Backend con RBAC dinamico en ese entorno.
-- Efecto: al insertar filas en roles_permisos, los triggers suben auth_version de los usuarios con esos roles
-- (invalida sus sesiones una vez; es esperado).

BEGIN;

-- 1. Catalogo (29 codigos: 26 vigentes + 3 nuevos de gestion de roles)
INSERT INTO public.permisos (codigo, descripcion) VALUES
  -- Administracion
  ('usuarios.ver',          'Consultar las cuentas de usuario de la junta'),
  ('usuarios.crear',        'Crear cuentas de usuario en la junta'),
  ('usuarios.editar',       'Editar datos y estado de las cuentas de la junta'),
  ('usuarios.asignar_roles','Asignar y quitar roles a las cuentas de la junta'),
  ('roles.ver',             'Consultar los roles de la junta y sus permisos'),
  ('roles.crear',           'Crear roles nuevos en la junta'),
  ('roles.editar',          'Editar nombre, descripcion y estado de los roles de la junta'),
  ('roles.permisos',        'Asignar y quitar permisos a los roles de la junta'),
  ('juntas.ver',            'Consultar los datos y la configuracion de la junta'),
  ('juntas.editar',         'Editar los datos y la configuracion de la junta'),
  ('catalogos.ver',         'Consultar sectores, calles, tipos de tarifa, tarifas y tarifa por conexion'),
  ('catalogos.editar',      'Crear y editar sectores, calles, tipos de tarifa, tarifas y excepciones de tarifa'),
  ('bitacora.ver',          'Consultar la bitacora de actividad de la junta'),
  -- Abonados y conexiones
  ('abonados.ver',          'Consultar el padron de abonados'),
  ('abonados.crear',        'Registrar abonados nuevos'),
  ('abonados.editar',       'Editar datos y estado de los abonados'),
  ('conexiones.ver',        'Consultar las conexiones de agua'),
  ('conexiones.crear',      'Registrar conexiones nuevas'),
  ('conexiones.editar',     'Editar los datos de las conexiones'),
  ('conexiones.estado',     'Activar y cancelar conexiones'),
  -- Cobros
  ('cobros.ver',            'Consultar cargos, pagos, recibos y reportes de cobro'),
  ('cobros.editar',         'Emitir mensualidades, registrar pagos y generar cargos'),
  ('cobros.verificar',      'Verificar o rechazar pagos por transferencia, deposito o cheque'),
  ('cobros.anular',         'Anular cargos y pagos'),
  ('cobros.suspender',      'Suspender y reconectar el servicio de una conexion'),
  -- Finanzas y servicio
  ('finanzas.ver',          'Consultar cuentas, movimientos, saldos e informes financieros'),
  ('finanzas.editar',       'Registrar movimientos, gastos y conciliaciones'),
  ('servicio.ver',          'Consultar interrupciones y mantenimientos del servicio'),
  ('servicio.editar',       'Registrar y editar interrupciones y mantenimientos del servicio')
ON CONFLICT (codigo) DO NOTHING;

-- 2. Asignacion inicial: cada rol administrador de junta (admin_j<N>) recibe todos los permisos.
--    Los demas roles (tesorero, secretario, fontanero, cobrador, etc.) quedan sin permisos hasta que se los asigne
--    el administrador desde el panel. Equivale al comportamiento anterior del Backend.
INSERT INTO public.roles_permisos (rol_id, permiso_id)
SELECT r.rol_id, p.permiso_id
FROM public.roles r
CROSS JOIN public.permisos p
WHERE r.codigo = 'admin_j' || r.junta_id
ON CONFLICT DO NOTHING;

COMMIT;

-- 3. Verificacion (solo lectura; ejecutar despues del COMMIT)
--    a) Debe devolver 29.
-- SELECT count(*) AS permisos FROM public.permisos;
--    b) Cada rol admin_jN debe tener 29 filas y los demas roles 0.
-- SELECT r.codigo, r.junta_id, count(rp.permiso_id) AS permisos_asignados
-- FROM public.roles r LEFT JOIN public.roles_permisos rp ON rp.rol_id = r.rol_id
-- GROUP BY r.codigo, r.junta_id ORDER BY r.junta_id, r.codigo;
--    c) No debe haber filas del rol superadmin (debe devolver 0).
-- SELECT count(*) FROM public.roles_permisos rp JOIN public.roles r ON r.rol_id = rp.rol_id WHERE r.codigo = 'superadmin';
--    d) Todos los codigos cumplen el formato del catalogo (debe devolver 0).
-- SELECT codigo FROM public.permisos WHERE codigo !~ '^[a-z]+\.[a-z_]+$';
```

## Referencias (archivos, V#, T#)
informe del DBA del 13-nov-2026 (pendientes 1, 3, 8); `docs/solicitudes/dba/2026-11-13T08-45-00-solicitud-consolidada-backend.md`; `Backend/src/security/policy.ts`; SPEC §C, V5, V23, V39, V54–V57, T33; RULES §6.3, §7.5.
