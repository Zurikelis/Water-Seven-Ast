# Solicitud consolidada de Backend al DBA (registro de juntas y RBAC)
- Fecha y hora (ISO completo): 2026-11-13T08:45:00-06:00
- De (área / persona): Backend / Edward
- Para (área): DBA
- Urgencia: alta (1) · media (2)
- Estado: atendida
- Resolución: 2026-11-13 — aplicada por el DBA en development, qa y production (tabla solicitudes_registro_junta, unicidad del nombre de junta, permisos, roles_permisos, triggers y sp_crear_roles_junta); confirmado en dba/2026-11-15T13-06-45-solicitud-unica-dba.md, sección C.

> Reemplaza y consolida dos solicitudes anteriores de Backend que no se habían aplicado: `2026-11-12T06-19-42-rbac-permisos-dinamicos` y `2026-11-12T22-57-00-tabla-solicitudes-registro-junta`. Nada de lo siguiente se aplicó a Neon ni forma parte del snapshot. Las preguntas que hizo Frontend sobre Cobros, Finanzas y Servicio siguen en su propio archivo (`2026-11-12T05-53-35-preguntas-modelo-cobros-finanzas-servicio.md`) y no se mezclan aquí.

## Qué se necesita

### 1. Tabla `solicitudes_registro_junta` (registro de juntas con aprobación del superadmin)
Revisar y preparar esta tabla. El SQL es una propuesta; solo se carga hoy en bases desechables de pruebas (`Backend/test/fixtures/solicitudes-registro-pendiente-dba.sql`).

```sql
-- pendiente de aplicación por el DBA; no es parte del snapshot
CREATE TABLE public.solicitudes_registro_junta (
  solicitud_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  junta_nombre varchar(150) NOT NULL CHECK (length(btrim(junta_nombre)) > 0),
  junta_direccion varchar(250), junta_telefono varchar(20), junta_correo varchar(120),
  primer_nombre varchar(150) NOT NULL CHECK (length(btrim(primer_nombre)) > 0), segundo_nombre varchar(150),
  primer_apellido varchar(150) NOT NULL CHECK (length(btrim(primer_apellido)) > 0), segundo_apellido varchar(150),
  correo varchar(120) NOT NULL CHECK (length(btrim(correo)) > 0),
  estado varchar(10) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','aprobada','rechazada')),
  fecha_solicitud timestamptz NOT NULL DEFAULT now(), ip_solicitud inet,
  resuelto_por integer REFERENCES public.usuarios(usuario_id), resuelto_en timestamptz,
  motivo_rechazo varchar(200), junta_id integer REFERENCES public.juntas(junta_id),
  CHECK (estado <> 'aprobada' OR (junta_id IS NOT NULL AND resuelto_por IS NOT NULL AND resuelto_en IS NOT NULL)),
  CHECK (estado <> 'rechazada' OR (motivo_rechazo IS NOT NULL AND length(btrim(motivo_rechazo)) > 0))
);
CREATE UNIQUE INDEX ux_solicitud_registro_correo_pendiente ON public.solicitudes_registro_junta (lower(correo)) WHERE estado='pendiente';
```

Decisiones que se piden junto con la tabla:
- Permisos del rol de aplicación sobre la tabla (sin DDL).
- Política de retención de `ip_solicitud`.
- Restricción global de unicidad de nombre de junta (insensible a mayúsculas y espacios exteriores) que cubra también el alta administrativa existente. El módulo de registro serializa sus aprobaciones con un bloqueo, pero el alta administrativa no lo adquiere.

### 2. RBAC con permisos asignables por rol (`permisos` y `roles_permisos`)
1. `permisos(permiso_id identity PK, codigo varchar(60) UNIQUE NOT NULL, descripcion varchar(200))`, con `codigo` en formato `modulo.accion` (CHECK `^[a-z]+\.[a-z_]+$`).
2. `roles_permisos(rol_id int NOT NULL, permiso_id int NOT NULL, PRIMARY KEY (rol_id, permiso_id))`, FK a `roles(rol_id)` y `permisos(permiso_id)`, `ON DELETE CASCADE` solo hacia `roles_permisos`.
3. Carga inicial con los permisos vigentes de `Backend/src/security/policy.ts` (hoy 26: 10 de administración y 16 operativos).
4. Carga inicial de `roles_permisos` que **reproduzca el comportamiento actual**: `superadmin` y `admin_jN` con todos; los demás roles sin filas.
5. Trigger análogo a `fn_usuarios_roles_auth_version`: un cambio en `roles_permisos` incrementa `auth_version` de los usuarios con ese rol.

## Para qué (qué desbloquea)
1. Permite encender `REGISTRO_JUNTAS_HABILITADO` en entornos compartidos: alta de juntas desde la landing con aprobación del superadmin. Sin la tabla el módulo queda apagado.
2. Permite crear roles y asignarles permisos por módulo desde pantalla. Hoy cualquier rol distinto de `superadmin`/`admin_jN` tiene cero permisos.

## Impacto si se hace / riesgos
- (1) Abuso de solicitudes públicas (mitigado en Backend con 3/hora/IP y respuesta genérica); confirmar unicidad de correo pendiente, FK y coherencia de resolución. Cambios de esquema tocan fixtures y pruebas del snapshot (SPEC V10, V11, V25).
- (2) Backend reescribe `memberships()` y `authorize()` para leer las tablas; `permissionsForRole` queda como semilla de pruebas. **Requiere antes decisión del equipo** sobre reglas vigentes que hoy lo prohíben (SPEC §C, V5, V23 y RULES §6.3); no se editan sin confirmación. Riesgo de escalada: un admin de junta no debe otorgar permisos que no tiene ni tocar el rol `superadmin`; se validará en Backend con pruebas negativas.

## Impacto si no se hace
- (1) El registro de juntas se queda apagado; las juntas siguen dándose de alta solo por el superadmin.
- (2) No se cumple el requisito de RBAC por módulo; solo operan las cuentas `superadmin` y `admin_jN`.

## Criterios de aceptación
- Tabla e índice del punto 1 revisados y entregados como SQL del DBA; restricciones probadas en base desechable; respuesta escrita sobre retención de IP, permisos del rol de aplicación y unicidad global de nombre de junta.
- Tablas del punto 2 en development y en `Backend/database/reference/`; `admin_j1` devuelve todos los códigos y `tesorero_j1` ninguno; cambiar `roles_permisos` incrementa `auth_version`; el snapshot reconstruye PostgreSQL local (V10/V11).
- Backend ejecuta de nuevo la introspección y actualiza `generated-development` (solo lectura contra Neon).

## Referencias (archivos, V#, T#)
`docs/analisis/backend/2026-11-12T23-20-00-plan-registro-de-juntas.md` (D1–D10); `docs/analisis/backend/2026-11-12T23-17-36-propuesta-spec-registro-juntas.md`; `docs/analisis/backend/2026-11-12T07-03-20-propuesta-spec-s2.md` (T33); `Backend/src/security/policy.ts`, `Backend/src/security/repository.ts`; SPEC §C, V4, V5, V7, V10, V23, V25; RULES §6.3, §7.5.
