-- PROPUESTA para DBA. Aplicar primero en development; luego qa. No ejecutada en Neon por el agente.
-- Transacción única: un error revierte todo. Ejecutar una vez; registrar en el historial SQL de DBA.
BEGIN;

ALTER TABLE public.usuarios
  ADD COLUMN debe_cambiar_password boolean NOT NULL DEFAULT false,
  ADD COLUMN auth_version integer NOT NULL DEFAULT 0 CHECK (auth_version >= 0);

-- Unicidad coherente con el login (sin diferencias por espacios externos o mayúsculas).
-- Si hay duplicados existentes, CREATE INDEX falla: DBA debe resolverlos antes de reintentar.
CREATE UNIQUE INDEX uq_usuarios_login_normalizado ON public.usuarios (lower(btrim(nombre_usuario)));
CREATE UNIQUE INDEX uq_usuarios_correo_normalizado ON public.usuarios (lower(btrim(correo)));

CREATE TABLE public.junta_roles_asignables (
  junta_id integer NOT NULL REFERENCES public.juntas(junta_id),
  rol_id integer NOT NULL REFERENCES public.roles(rol_id),
  PRIMARY KEY (junta_id, rol_id)
);
-- Preserva asignaciones actuales sin conceder roles nuevos automáticamente.
INSERT INTO public.junta_roles_asignables (junta_id, rol_id)
SELECT DISTINCT junta_id, rol_id FROM public.usuario_junta_rol;
ALTER TABLE public.usuario_junta_rol ADD CONSTRAINT fk_membresia_rol_habilitado
  FOREIGN KEY (junta_id, rol_id) REFERENCES public.junta_roles_asignables(junta_id, rol_id);
CREATE INDEX ix_usuario_junta_rol_usuario_activo
  ON public.usuario_junta_rol(usuario_id, junta_id) WHERE activo;

CREATE TABLE public.auth_sesiones (
  sesion_id uuid PRIMARY KEY,
  usuario_id integer NOT NULL REFERENCES public.usuarios(usuario_id),
  version_credencial integer NOT NULL CHECK (version_credencial >= 0),
  creada_en timestamptz NOT NULL DEFAULT now(),
  ultimo_uso timestamptz NOT NULL DEFAULT now(),
  vence_en timestamptz NOT NULL,
  revocada_en timestamptz,
  CHECK (vence_en > creada_en)
);
CREATE INDEX ix_auth_sesiones_usuario ON public.auth_sesiones(usuario_id);
CREATE INDEX ix_auth_sesiones_expiracion ON public.auth_sesiones(vence_en);

CREATE TABLE public.auth_refresh_tokens (
  token_hash varchar(64) PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  sesion_id uuid NOT NULL REFERENCES public.auth_sesiones(sesion_id) ON DELETE CASCADE,
  creada_en timestamptz NOT NULL DEFAULT now(),
  vence_en timestamptz NOT NULL,
  usado_en timestamptz,
  CHECK (vence_en > creada_en)
);
CREATE INDEX ix_auth_refresh_sesion ON public.auth_refresh_tokens(sesion_id);
CREATE INDEX ix_auth_refresh_expiracion ON public.auth_refresh_tokens(vence_en);

CREATE TABLE public.auth_recuperaciones (
  token_hash varchar(64) PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  usuario_id integer NOT NULL REFERENCES public.usuarios(usuario_id),
  version_credencial integer NOT NULL CHECK (version_credencial >= 0),
  creada_en timestamptz NOT NULL DEFAULT now(),
  vence_en timestamptz NOT NULL,
  usado_en timestamptz,
  CHECK (vence_en > creada_en)
);
CREATE INDEX ix_auth_recuperacion_usuario ON public.auth_recuperaciones(usuario_id);
CREATE INDEX ix_auth_recuperacion_expiracion ON public.auth_recuperaciones(vence_en);

-- Invalida JWT/refresh antiguos incluso si otra aplicación o DBA cambia credenciales.
CREATE FUNCTION public.actualizar_auth_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.password_hash IS DISTINCT FROM OLD.password_hash
    OR NEW.activo IS DISTINCT FROM OLD.activo
    OR NEW.es_superadmin IS DISTINCT FROM OLD.es_superadmin
    OR NEW.debe_cambiar_password IS DISTINCT FROM OLD.debe_cambiar_password THEN
    NEW.auth_version := OLD.auth_version + 1;
  ELSE
    NEW.auth_version := OLD.auth_version;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER usuarios_auth_version BEFORE UPDATE ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION public.actualizar_auth_version();

-- Catálogo mínimo del contrato API. DBA decide qué roles reciben cada permiso.
INSERT INTO public.permisos(codigo, descripcion) VALUES
 ('usuarios.ver', 'Consultar miembros de la junta'),
 ('usuarios.crear', 'Crear cuentas nuevas dentro de la junta'),
 ('usuarios.editar', 'Activar o desactivar membresías de la junta'),
 ('usuarios.asignar_roles', 'Asignar roles habilitados dentro de la junta'),
 ('roles.ver', 'Consultar roles habilitados de la junta')
ON CONFLICT (codigo) DO NOTHING;

COMMIT;

-- DBA: cargar explícitamente junta_roles_asignables para cada junta nueva y las semillas rol_permiso.
-- Retención: conservar tokens consumidos hasta vencer la sesión (detección de reutilización).
-- Borrar sesiones vencidas solo después del período de auditoría acordado; CASCADE elimina sus refresh.
