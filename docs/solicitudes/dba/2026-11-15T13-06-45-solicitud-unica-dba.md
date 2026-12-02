# Solicitud única de Backend y Frontend al DBA (qué falta de verdad)
- Fecha y hora (ISO completo): 2026-11-15T13:06:45-06:00
- De (área / persona): Backend / Edward (coordinación), recogiendo lo pendiente de Frontend y del Sprint 3 de Backend
- Para (área): DBA
- Urgencia: alta (puntos 1, 2 y 8) · media (3 a 7)
- Estado: en curso
- Resolución: 2026-11-15 — respuesta del DBA: aplicados 1, 2, 6 (Neon Object Storage), 7 y 8 en development y qa, y el 8 también en production (scripts 019, 020 y 021); 3 parcial; 4 (talonarios) fuera de alcance; 5 espera respuestas de Backend. Falta aplicar 020 y 021 en production. Se cierra cuando Backend confirme las pruebas en development y qa.

> Reemplaza y consolida todas las solicitudes al DBA que seguían abiertas: `2026-11-12T05-53-35-preguntas-modelo-cobros-finanzas-servicio.md` (Frontend), `2026-11-13T12-48-41-almacenamiento-foto-de-perfil.md` (Frontend), `2026-11-13T12-55-34-tabla-invitaciones.md` (Frontend) y `2026-11-14T21-48-14-morosidad-vistas-financieras.md` (Backend, Sprint 3). Esos archivos se conservan con su nombre; el detalle técnico de cada punto sigue ahí y aquí se cita. Se revisó contra el esquema vigente de `development` (34 tablas, 43 funciones, 18 triggers) y contra el código integrado en `develop` (PR #28).

## Resumen

| Grupo | Puntos | Qué se pide al DBA |
|---|---|---|
| A. Lo que de verdad falta | 1 a 8 | SQL o decisión; prioridad alta: 1, 2 y 8 |
| B. Ya resuelto en Backend | 8 puntos de la solicitud de Frontend | Nada; solo leer y objetar si no está de acuerdo |
| C. Ya atendido por el DBA | registro de juntas, RBAC, carga 018 | Nada |
| D. Fuera de alcance | asistencias y multas por asamblea; infracciones | Nada |

## Qué se necesita

### A. Lo que de verdad falta (por prioridad)

**1. Un pago rechazado sigue descontando deuda. Urgencia alta, es un error de datos.**
- `fn_verificar_pago` solo cambia `estado_verificacion`; el pago queda `estado = 'registrado'` y `vw_reporte_morosos` (CTE `aplicado`) lo sigue sumando. Una conexión puede dejar de verse morosa o de ser candidata a suspensión con un pago que se rechazó. QA de Frontend llegó a lo mismo por otro camino (rechazar un pago no lo anula ni revierte lo aplicado).
- Se pide una de dos: (a) que toda vista y función de deuda excluya `estado_verificacion = 'rechazado'`, o (b) que rechazar un pago libere lo aplicado a los cargos (o lo anule) y `fn_cargo_recalcular_estado` deje los cargos como estaban.
- Confirmar también si `fn_cargo_recalcular_estado` ya cuenta esos pagos al marcar un cargo como `pagado`.
- Detalle: `2026-11-14T21-48-14-morosidad-vistas-financieras.md`, punto 3.

**2. Una sola regla de morosidad y `fn_hoy()` en todas partes. Urgencia alta.**
- Hoy conviven dos reglas de «candidata a suspensión» (total de meses frente a racha consecutiva) y dos fechas de referencia (`fn_hoy()` frente a `CURRENT_DATE`, que en Neon es UTC: entre las 18:00 y la medianoche de Honduras ya es el día siguiente).
- Se pide confirmar con la junta la regla oficial y que todas las vistas y funciones de morosidad la usen, con `fn_hoy()`. Backend ya usa `vw_reporte_morosos` y `fn_meses_adeudados`, que coinciden con el procedimiento de suspensión.
- Detalle: misma solicitud, punto 1.

**3. `vw_resumen_trimestral`: cinco comportamientos a confirmar o ajustar. Urgencia media.**
- Trimestres sin movimientos que no aparecen; diferencia engañosa si no todas las cuentas tienen saldo de corte; criterio de saldo distinto al de la conciliación; descuadre si falta el mapeo de mensualidades; saldos de corte muy viejos.
- Backend ya devuelve `saldoRegistrado` y `diferencia` en `null` para un trimestre abierto (contrato de Frontend; SPEC B36), así que eso no hace falta en la vista.
- Detalle: misma solicitud, punto 2.

**4. Talonarios y su reposición: tabla nueva. Urgencia media.**
- Para qué: el abonado no entra al sistema; el talonario (libreta de cupones de pago del año) es lo que tiene en la mano para conocer y presentar sus pagos. La junta registra cada año la **entrega** y, si se pierde, la **reposición**. Era tarea del Sprint 2 del plan.
- Frontend ya tiene el formulario (conexión, año, tipo Entrega o Reposición, fecha de entrega y observaciones) y la pestaña «Talonarios» de la conexión, hoy «no disponible» porque no hay tabla. «Pendiente» se deduce: la conexión no tiene entrega registrada para ese año.
- Propuesta (para que el DBA la ajuste):

```sql
-- propuesta; la revisa y la aplica el DBA
CREATE TABLE public.talonarios (
  talonario_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  junta_id integer NOT NULL REFERENCES public.juntas(junta_id),
  conexion_id integer NOT NULL,
  anio smallint NOT NULL CHECK (anio BETWEEN 2000 AND 2100),
  tipo varchar(12) NOT NULL CHECK (tipo IN ('entrega','reposicion')),
  fecha_entrega date NOT NULL,
  observaciones varchar(300),
  cargo_id integer,                       -- cargo de la reposición, si se cobra
  usuario_id integer NOT NULL REFERENCES public.usuarios(usuario_id),
  creado_en timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (conexion_id, junta_id) REFERENCES public.conexiones(conexion_id, junta_id)
);
-- una sola entrega por conexión y año; las reposiciones pueden repetirse
CREATE UNIQUE INDEX ux_talonarios_entrega_anual ON public.talonarios (conexion_id, anio) WHERE tipo = 'entrega';
CREATE INDEX ix_talonarios_junta_anio ON public.talonarios (junta_id, anio);
```

- Decisiones que se piden: (a) ¿la reposición se cobra? Si sí, hace falta `juntas.costo_reposicion_talonario numeric(12,2)` y un tipo de cargo nuevo (hoy `cargos.tipo` solo admite mensualidad, reconexion, pegue y multa), o una función que genere ese cargo; (b) que la fecha de entrega no pueda ser futura (`fn_hoy()`); (c) si una reposición exige que exista la entrega de ese año.
- Permisos: no se piden códigos nuevos; Backend propone leer con `conexiones.ver` y registrar con `cobros.editar` (la reposición puede generar un cargo).

**5. Invitaciones de usuarios: dos tablas. Urgencia media.**
- El flujo de invitaciones entra en el alcance: Frontend hace las pantallas y Backend la API; falta el esquema.
- Propuesta completa de `invitaciones` e `invitaciones_roles` (con FK compuesta a `roles(junta_id, rol_id)`) en `2026-11-13T12-55-34-tabla-invitaciones.md`.
- La pregunta 1 de esa solicitud ya está respondida por el esquema: `usuarios` tiene `ux_usuarios_correo_norm` (correo único sin distinguir mayúsculas ni espacios). Siguen abiertas la 2 (bloquear `superadmin` en la base), la 3 (aceptación por Backend en una transacción o `sp_invitacion_aceptar`), la 4 (retención) y la 5 (triggers de V12).

**6. Foto de perfil: definir dónde se guarda. Urgencia media.**
- Entra en el alcance inicial. Hoy `usuarios` no tiene ninguna columna ni tabla para una imagen, así que la base no tiene dónde guardarla: el DBA debe definir el espacio.
- Opciones: A, almacenamiento de objetos externo con la referencia en `usuarios` (clave, tipo y fecha); B, tabla `usuarios_fotos(usuario_id PK/FK, imagen bytea, tipo, actualizada_en)`, separada de `usuarios` para que los listados no arrastren los bytes. Detalle en `2026-11-13T12-48-41-almacenamiento-foto-de-perfil.md`.
- Backend recomienda la **B**: no agrega servicios externos ni credenciales, y repite el patrón que ya funciona para las fotos de mantenimientos (JPEG, PNG o WebP de hasta 2 MB, validados por firma). Se pide también la retención al desactivar una cuenta.

**7. Idempotencia de cobros: columna, restricción y parámetro en `fn_registrar_pago`. Urgencia media.**
- Problema: si la red falla después de que el servidor registró un cobro y el cajero vuelve a enviar, hoy se registra un segundo pago (SPEC I.operacion.reintentos). Solo se evita cuando el cajero escribe a mano el número de recibo.
- Como el pago lo inserta `fn_registrar_pago` (V34), no basta con la columna: la función debe recibir la clave y, ante una clave repetida, devolver el pago ya registrado en vez de crear otro, todo dentro de la misma transacción.
- Propuesta (para que el DBA la ajuste):

```sql
-- propuesta; la revisa y la aplica el DBA
ALTER TABLE public.pagos ADD COLUMN clave_idempotencia uuid;
CREATE UNIQUE INDEX ux_pagos_junta_clave_idempotencia
  ON public.pagos (junta_id, clave_idempotencia) WHERE clave_idempotencia IS NOT NULL;
-- fn_registrar_pago: nuevo parámetro p_clave_idempotencia uuid DEFAULT NULL.
-- Si ya existe un pago de la misma junta con esa clave, devuelve ese pago_id sin insertar
-- ni aplicar nada; si no existe, registra el pago guardando la clave.
```

- Decisiones que se piden: si una clave repetida con datos distintos (otro monto u otra conexión) debe fallar con un error propio; cuánto tiempo se respeta la clave (se propone para siempre, sin purga); que el parámetro sea opcional para no romper llamadas actuales.
- Backend, después: recibe la cabecera `Idempotency-Key` (UUID) en `POST /pagos`, la pasa a la función y responde el mismo pago ante un reintento; Frontend genera una clave por intento de cobro y la reutiliza al reintentar.

**8. Tres permisos nuevos para reclamos, solicitudes y consultas. Urgencia alta: bloquea el módulo de Backend.**
- Backend va a publicar el módulo de reclamos sobre la tabla `reclamos` existente. Se piden tres códigos nuevos en `permisos`, con el formato `modulo.accion`:
  - `reclamos.ver`: ver reclamos, solicitudes y consultas.
  - `reclamos.crear`: registrarlos.
  - `reclamos.responder`: responder y cambiar su estado.
- Así un rol como fontanero puede atender reclamos sin poder editar conexiones.
- Igual que el script 018: asignar los tres a cada rol `admin_jN` existente y a ningún otro rol. Para las juntas nuevas no hace falta cambio: `sp_crear_roles_junta` ya le asigna al administrador todo el catálogo (`CROSS JOIN permisos`). El catálogo pasa de 29 a 32 códigos.
- **Orden de despliegue (V56):** la API no arranca si el catálogo de la base no coincide con el de Backend. El DBA aplica primero en cada rama (`development`, después `qa` y `production`) y avisa; recién entonces se despliega la versión de Backend con reclamos en ese entorno.
- Script propuesto, con el mismo formato del 018:

```sql
-- 019_permisos_reclamos_postgres.sql
-- PROPUESTA DE BACKEND: el DBA la revisa, la ajusta si hace falta y la aplica. Backend no ejecuta SQL contra Neon.
-- Agrega tres codigos para el modulo de reclamos, solicitudes y consultas y se los asigna a cada rol admin_jN.
-- Requisitos: script 018 ya aplicado en la rama de destino.
-- Idempotente: se puede ejecutar mas de una vez sin duplicar (ON CONFLICT DO NOTHING).
-- Orden de despliegue: aplicar este script en la rama ANTES de desplegar el Backend con reclamos en ese entorno.
-- Efecto: al insertar filas en roles_permisos, los triggers suben auth_version de los administradores (una vez; es esperado).

BEGIN;

-- 1. Catalogo: 3 codigos nuevos (el catalogo pasa de 29 a 32)
INSERT INTO public.permisos (codigo, descripcion) VALUES
  ('reclamos.ver', 'Ver reclamos, solicitudes y consultas'),
  ('reclamos.crear', 'Registrar reclamos, solicitudes y consultas'),
  ('reclamos.responder', 'Responder reclamos y cambiar su estado')
ON CONFLICT (codigo) DO NOTHING;

-- 2. Asignacion: cada rol administrador de junta (admin_j<N>) recibe los tres codigos nuevos.
INSERT INTO public.roles_permisos (rol_id, permiso_id)
SELECT r.rol_id, p.permiso_id
FROM public.roles r
JOIN public.permisos p ON p.codigo IN ('reclamos.ver', 'reclamos.crear', 'reclamos.responder')
WHERE r.codigo = 'admin_j' || r.junta_id
ON CONFLICT DO NOTHING;

COMMIT;

-- 3. Verificacion (solo lectura; ejecutar despues del COMMIT)
--    a) Debe devolver 32.
-- SELECT count(*) AS permisos FROM public.permisos;
--    b) Cada rol admin_jN debe tener 32 filas y los demas roles las que ya tenian.
-- SELECT r.codigo, count(rp.permiso_id) FROM public.roles r LEFT JOIN public.roles_permisos rp USING (rol_id)
--   GROUP BY r.codigo ORDER BY r.codigo;
--    c) Las juntas nuevas no requieren cambio: sp_crear_roles_junta ya asigna al admin_jN todo el catalogo.
```

### B. Ya resuelto en Backend (no requiere SQL)

De `2026-11-12T05-53-35-preguntas-modelo-cobros-finanzas-servicio.md`:

| Pregunta | Cómo quedó |
|---|---|
| 2. Anulación de cargos | Backend hace `UPDATE` de `estado`, `anulado_por`, `anulado_en` y `motivo_anulacion` dentro de la transacción con auditoría; rechaza cargos con pagos aplicados (V41). Si el DBA prefiere un `sp_anular_cargo`, Backend se adapta. |
| 3. Categorías y mapeo globales | Se tratan como globales: solo el superadmin las crea, edita o desactiva (rutas `rootOnly`). Pedimos al DBA solo confirmarlo. |
| 4. Foto de mantenimientos | Backend valida JPEG, PNG o WebP de hasta 2 MB por firma del archivo (V60). Una restricción en la base es opcional. |
| 5. Vista previa de emisión | `GET /mensualidades/previa` la calcula con consultas de solo lectura. |
| 6. Saldo del cargo | Backend lo calcula en SQL con `numeric`. |
| 7. Conciliación a fecha de corte | Backend la calcula por cuenta activa (módulo de finanzas). |
| 8. Saldo de cuenta | `saldo_inicial` + movimientos `registrado`. Falta solo confirmar si `saldo_inicial` debe bloquearse cuando ya hay movimientos. |
| 9. Interrupciones | Backend valida la junta por `calles → sectores`; una interrupción cerrada no se reabre (V60). Anularla sin borrar no se pide por ahora. |

### C. Ya atendido por el DBA (nada que hacer)

- Tabla `solicitudes_registro_junta`, unicidad de nombre de junta y `sp_purgar_ip_solicitudes` (solicitud `2026-11-13T08-45-00-solicitud-consolidada-backend.md`, punto 1).
- Tablas `permisos` y `roles_permisos`, triggers de `auth_version` y `sp_crear_roles_junta` (misma solicitud, punto 2).
- Carga de los 29 permisos y ramas igualadas (`2026-11-13T20-00-00-carga-permisos-rbac.md`).

### D. Fuera de alcance (nada que hacer)

- Asistencias, justificaciones y multas por asamblea: el equipo decidió no realizarlas (punto 1 de la solicitud de Frontend del 12 de noviembre, en lo que toca a asistencias).
- `infracciones` y `tipos_infraccion`: existen en el esquema, pero V16 deja fuera las multas nuevas. No se pide nada hasta que el equipo decida lo contrario.

## Para qué (qué desbloquea)

- Puntos 1 y 2: que morosos, dashboard, suspensión e informe trimestral muestren cifras correctas y coincidan entre sí, sin depender de la hora del día. Sin esto, QA no debería aprobar esas pantallas contra Neon.
- Punto 3: un informe trimestral confiable.
- Puntos 4, 5 y 6: conectar talonarios, invitaciones y foto de perfil, que Frontend ya tiene diseñados.
- Punto 7: cobros seguros ante reintentos.
- Punto 8: publicar el módulo de reclamos, solicitudes y consultas (tarea del Sprint 2 del plan).

## Impacto si se hace / riesgos

- Cambiar vistas o funciones (1 a 3) cambia resultados ya publicados en `/morosos`, el dashboard y la regla de suspensión. Mientras se conserven los nombres y las columnas, Backend no necesita cambios de código.
- Si se renombra o elimina una vista, avisar antes: `Backend/src/db/generated-development/` y los fixtures de pruebas dependen de ella (SPEC V10, V11, V25).
- Tablas nuevas (4, 5, 6, 7) obligan a Backend a volver a introspeccionar y a actualizar fixtures.
- Nada de esto lo aplica Backend ni la IA en Neon (RULES §2.3).

## Impacto si no se hace

- Deuda reducida por pagos rechazados y conexiones que aparecen o no como candidatas según la vista o la hora.
- Talonarios, invitaciones, foto de perfil y reclamos no se pueden conectar: las pantallas siguen en «no disponible» o con datos de demostración.
- Cobros sin protección ante reintentos.

## Criterios de aceptación

- Respuesta escrita por punto de la sección A: SQL preparado, decisión o «se mantiene», con motivo.
- Un pago rechazado no reduce `deuda_*` ni `meses_adeudados` (prueba con un pago rechazado en una base desechable).
- Una sola regla de candidata a suspensión, con `fn_hoy()` en todas las vistas y funciones de morosidad.
- Si cambia alguna vista o tabla: aplicado primero en `development`, réplica en `qa` y `production` con el mismo identificador, referencia actualizada y aviso a Backend para introspeccionar y correr sus pruebas.
- Punto 8: script 019 aplicado en las tres ramas; el catálogo tiene 32 códigos, cada `admin_jN` los tiene todos y se avisa a Backend antes de desplegar en cada rama.
- Sección B: confirmación o «no de acuerdo» en sus puntos 3 y 8.

## Referencias (archivos, V#, T#)

- Solicitudes reemplazadas: `dba/2026-11-12T05-53-35-preguntas-modelo-cobros-finanzas-servicio.md`, `dba/2026-11-13T12-48-41-almacenamiento-foto-de-perfil.md`, `dba/2026-11-13T12-55-34-tabla-invitaciones.md`, `dba/2026-11-14T21-48-14-morosidad-vistas-financieras.md`.
- Solicitudes relacionadas a Backend: `backend/2026-11-13T12-55-33-invitaciones-de-usuarios.md`, `backend/2026-11-14T21-48-16-reglas-suspension-en-operacion.md`.
- Esquema: `Backend/src/db/generated-development/schema.ts` y `Backend/database/reference/development-behavior.sql`.
- Código: `Backend/src/modules/{cobros,dashboard,finanzas,servicio,operacion}`.
- SPEC: V16, V36, V41, V58, V59, V60, V61, I.operacion.reintentos, B36, B37.
