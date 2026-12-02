# Historial de chats del Asistente IA (Mizu)
- Fecha y hora (ISO completo): 2026-12-02T03:24:37-06:00
- De (área / persona): Backend (preparado por la IA a pedido del responsable)
- Para (área): DBA (el responsable actúa como DBA en este proyecto aislado)
- Urgencia: alta
- Estado: atendida
- Resolución: 2026-12-02 — aplicado por el responsable (DBA) en `Branch-Equipo-Miguel` (verificación: 2 tablas, purga devuelve 0); referencia regenerada con db:pull: 44 tablas, 20 vistas, 63 rutinas, 35 triggers.

## Qué se necesita
Dos tablas y una función de purga para guardar las conversaciones de Mizu. Solo en la rama de Neon `Branch-Equipo-Miguel`. Diseño aprobado: `docs/analisis/frontend/2026-12-02T03-19-09-diseno-mizu-historial-temas-animacion.md`.

```sql
-- Historial de chats del Asistente IA (Mizu).
-- Idempotente: IF NOT EXISTS y CREATE OR REPLACE; se puede ejecutar más de una vez.
-- Orden de despliegue: aplicar ANTES de arrancar el Backend que guarda el historial.
-- Borrado físico con retención de 90 días desde la última actividad: excepción a RULES §7.4
-- decidida por el responsable (2026-12-02), por tratarse de datos personales sin valor de historial de negocio.

BEGIN;

-- 1. Conversaciones: una por chat; privadas de su usuario dentro de la junta.
CREATE TABLE IF NOT EXISTS public.ia_conversaciones (
  conversacion_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  junta_id integer NOT NULL REFERENCES public.juntas (junta_id),
  usuario_id integer NOT NULL REFERENCES public.usuarios (usuario_id),
  titulo varchar(80) NOT NULL,
  creada_en timestamptz NOT NULL DEFAULT now(),
  actualizada_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_ia_conversaciones_titulo CHECK (btrim(titulo) <> '')
);
CREATE INDEX IF NOT EXISTS ix_ia_conversaciones_usuario
  ON public.ia_conversaciones (usuario_id, junta_id, actualizada_en DESC);
CREATE INDEX IF NOT EXISTS ix_ia_conversaciones_actualizada
  ON public.ia_conversaciones (actualizada_en);

-- 2. Mensajes: la pregunta (usuario) y la respuesta (asistente, con su tarjeta en jsonb).
CREATE TABLE IF NOT EXISTS public.ia_mensajes (
  mensaje_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversacion_id bigint NOT NULL REFERENCES public.ia_conversaciones (conversacion_id) ON DELETE CASCADE,
  rol varchar(10) NOT NULL,
  texto varchar(2000) NOT NULL,
  respuesta jsonb,
  creado_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_ia_mensajes_rol CHECK (rol IN ('usuario', 'asistente')),
  CONSTRAINT ck_ia_mensajes_respuesta CHECK ((rol = 'usuario') = (respuesta IS NULL))
);
CREATE INDEX IF NOT EXISTS ix_ia_mensajes_conversacion
  ON public.ia_mensajes (conversacion_id, mensaje_id);

-- 3. Purga: borra los chats sin actividad en p_dias días (con sus mensajes, por la cascada).
CREATE OR REPLACE FUNCTION public.sp_purgar_conversaciones_ia(p_dias integer DEFAULT 90)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_borradas integer;
BEGIN
    IF p_dias IS NULL OR p_dias < 30 THEN
        RAISE EXCEPTION 'p_dias debe ser 30 o mayor';
    END IF;

    DELETE FROM public.ia_conversaciones
     WHERE actualizada_en < now() - make_interval(days => p_dias);
    GET DIAGNOSTICS v_borradas = ROW_COUNT;
    RETURN v_borradas;
END
$function$;

COMMIT;

-- 4. Verificación (solo lectura; ejecutar después del COMMIT)
--    a) Debe devolver 2 filas: ia_conversaciones e ia_mensajes.
-- SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name LIKE 'ia\_%' ORDER BY 1;
--    b) Debe devolver 0 (la función existe y no hay chats viejos).
-- SELECT public.sp_purgar_conversaciones_ia(90);
```

## Para qué (qué desbloquea)
Historial de chats tipo ChatGPT en Mizu, privado por persona y junta, con borrado automático a los 90 días desde la última actividad.

## Impacto si se hace / riesgos
- Las preguntas y respuestas quedan guardadas en la base del sistema (nunca se envían al proveedor de IA). Privacidad cubierta por la API: cada consulta filtra por `usuario_id` y `junta_id`.
- Borrado físico por diseño (retención de 90 días). Ninguna otra rama se ve afectada.

## Impacto si no se hace
El Backend con historial no puede guardar conversaciones (fallo en las rutas del historial).

## Criterios de aceptación
1. Existen `ia_conversaciones`, `ia_mensajes`, sus índices y `sp_purgar_conversaciones_ia`.
2. Un mensaje de asistente sin `respuesta` o de usuario con `respuesta` se rechaza.
3. Borrar una conversación borra sus mensajes.
4. `sp_purgar_conversaciones_ia(90)` borra solo los chats con más de 90 días sin actividad; con menos de 30 días lanza error.
5. Ejecutar el script dos veces no falla ni duplica.

## Referencias
- Diseño y plan en `docs/analisis/frontend/2026-12-02T03-19-09-…` y `2026-12-02T03-40-00-…`.
- Patrón de purga: `sp_purgar_invitaciones` y `Backend/src/modules/invitaciones/purge.ts`.
- RULES §2.3, §7.4 (excepción anotada), V7, V23, V67.
