# Pruebas de inputs por módulo

- Fecha y hora (ISO completo): 2026-11-25T23:09:42-06:00
- Área: QA (pruebas manuales en navegador)
- Entorno: Frontend local `http://localhost:5174`, Backend demo local (`Backend/scripts/security-demo.ts`, base embebida; sin Neon)
- Cuenta usada: `demo.admin_a` (Demo Junta A)
- Estado: recorrido completo de todos los módulos del menú (2026-11-25). Sin cambios de código todavía.

Gravedad: **media** (permite datos incorrectos o deja al usuario sin saber qué falla) · **baja** (UX menor) · **cosmético**.

## Resumen

| Módulo | Hallazgos | Media | Baja | Cosmético |
|---|---|---|---|---|
| Miembros de la junta | 7 | 2 | 4 | 1 |
| Invitaciones | 2 | 1 | 1 | 0 |
| General (rutas) | 1 | 0 | 1 | 0 |
| Roles y permisos | 4 | 2 | 2 | 0 |
| Configuración de la junta | 3 | 0 | 3 | 0 |
| Bitácora | 3 | 1 | 1 | 1 |
| Catálogos | 6 | 2 | 3 | 1 |
| Abonados y conexiones | 6 | 3 | 3 | 0 |
| Cobros › Caja | 3 | 0 | 2 | 1 |
| Finanzas › Cuentas | 4 | 0 | 3 | 1 |
| Reclamos | 3 | 0 | 2 | 1 |
| Suspensiones (desde la conexión) | 2 | 0 | 1 | 1 |
| Tarifa por conexión | 2 | 0 | 1 | 1 |
| Cobros › Mensualidades, Cargos y Verificación | 4 | 0 | 2 | 2 |
| Finanzas › Categorías, Cierre y Conciliación | 11 | 3 | 6 | 2 |
| Dashboard | 0 | 0 | 0 | 0 |
| **Total** | **61** | **14** | **35** | **12** |

---

## 1. Miembros de la junta (`/usuarios`)

Archivos: `Frontend/src/pages/usuarios.tsx`, `Frontend/src/components/usuario-drawer.tsx`, `Frontend/src/lib/validaciones.ts`, `Backend/src/security/routes.ts`.

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| MJ-01 | Editar datos › nombres y apellidos | Escribir `123 <b>@#$` como primer nombre y guardar | Rechazo con mensaje junto al campo | Se guarda («Cambios guardados»); avatar muestra iniciales «1<». React lo escapa (sin XSS) | Media | Frontend + Backend (`nameFields` solo valida longitud); requiere decidir caracteres permitidos |
| MJ-02 | Editar datos › primer nombre / primer apellido | Dejar el campo vacío o solo con espacios | Mensaje «obligatorio» junto al campo | «Guardar cambios» se deshabilita sin ningún mensaje; `aria-invalid` no se marca | Media | Frontend |
| MJ-03 | Editar roles | Desmarcar todos los roles | Mensaje «elige al menos un rol» | Botón deshabilitado sin explicación | Baja | Frontend |
| MJ-04 | Búsqueda de la tabla | Escribir solo espacios | Se ignoran (lista completa) | «No se encontraron usuarios»; el filtro no recorta (`search.toLowerCase()` sin `trim`) | Baja | Frontend |
| MJ-05 | Columna Roles | Ver la fila de `demo.root` como admin de junta | «Superadministrador» | «Rol #1» (el rol superadmin no está en el catálogo visible del admin) | Baja | Frontend |
| MJ-06 | Catálogo de roles (panel Editar roles) | Abrir Editar roles | Nombres de rol únicos sin importar mayúsculas | Aparecen «Tesorero demo» y «tesorero demo» | Baja | DBA/Backend (posible dato de prueba previo; confirmar unicidad sin distinguir mayúsculas) |
| MJ-07 | Pie de la tabla | Filtrar hasta 1 resultado | «1 usuario en esta página» | «1 usuarios en esta página» | Cosmético | Frontend |

### Comprobado sin fallos

- DNI: descarta letras, guiones y espacios (`08a01-19 90x` → `08011990`), máximo 13, mensaje de error y `aria-invalid`.
- Correo: `a@b` rechazado con mensaje; con espacios y mayúsculas se guarda normalizado en minúsculas.
- Nombre de usuario: `José` rechazado con mensaje; espacios alrededor aceptados y recortados.
- Confirmación «¿Descartar los cambios?» al cerrar con cambios sin guardar (Escape).
- Datos de prueba restaurados (primer nombre del tesorero = `demo.tesorero`; roles sin cambios).

---

## 2. Invitaciones (`/usuarios/invitaciones`)

Archivos: `Frontend/src/components/invitaciones-panel.tsx`.

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| INV-01 | Invitar usuario › error del servidor | Invitar a `demo.tesorero@example.test` (cuenta existente) o a un correo con invitación pendiente | Mensaje visible junto al campo Correo | El mensaje («El correo ya pertenece a una cuenta» / «Ya hay una invitación pendiente para ese correo») se pinta al final del formulario, debajo de Mensaje y fuera del área visible (top 647 px, el área con scroll termina en 609 px con ventana de 674 px); parece que el botón no hace nada | Media | Frontend |
| INV-02 | Invitar usuario › roles | Correo válido sin marcar ningún rol | Mensaje «elige al menos un rol» | «Enviar invitación» deshabilitado sin explicación (mismo patrón que MJ-03) | Baja | Frontend |

Nota: el catálogo de roles repetido por mayúsculas (MJ-06) también aparece aquí.

### Comprobado sin fallos

- Correo `persona@correo` (sin punto en el dominio) rechazado con mensaje y `aria-invalid`.
- Correo con espacios y mayúsculas se normaliza (`QA.Prueba@Example.test` → `qa.prueba@example.test`) y el servidor detecta la cuenta existente aunque cambien mayúsculas.
- Envío válido: crea la invitación, la selecciona y muestra la vista previa; en la demo avisa «correo pendiente» (no hay servicio de correo), comportamiento esperado.
- Búsqueda por correo recorta espacios y no distingue mayúsculas (`  QA.PRUEBA `).
- Confirmación de descarte al cancelar con datos escritos.

Datos de prueba que quedan: invitación pendiente a `qa.prueba@example.test` (Tesorero demo) en la base embebida de la demo; desaparece al reiniciar la demo.

---

## 3. General (rutas)

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| GEN-01 | Cualquier URL inexistente | Abrir `/usuarios/roles` o `/ruta-que-no-existe` | Pantalla «Página no encontrada» con enlace al inicio | Página completamente en blanco (body vacío, sin errores en consola); `App.tsx` no tiene ruta `*` | Baja | Frontend |

---

## 4. Roles y permisos (`/roles-y-permisos`)

Archivos: `Frontend/src/pages/roles-permisos.tsx`, `Frontend/src/components/rol-drawer.tsx`, `Backend/src/security/routes.ts` (`roleInput`), esquema `roles` (solo `uq_roles_junta_codigo`).

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| RP-01 | Nuevo rol › nombre | Crear «Tesorero demo» (ya existe) y «TESORERO DEMO» | 409 «Ya existe un rol con ese nombre» | Ambos se guardan («Rol guardado»); la junta queda con 4 roles «tesorero demo». Solo el código es único (se genera distinto); el nombre no | Media | DBA (unicidad por junta sin distinguir mayúsculas) + Backend (409 con campo) |
| RP-02 | Nuevo rol › nombre | Guardar `@@## 123 <i>x</i>` | Rechazo o regla de caracteres | Se guarda (React lo escapa, sin XSS) | Media | Frontend + Backend (decidir caracteres permitidos, igual que MJ-01) |
| RP-03 | Nuevo rol › nombre vacío o solo espacios | Escribir `   ` | Mensaje «obligatorio» junto al campo | «Guardar rol» deshabilitado sin mensaje ni `aria-invalid` (mismo patrón que MJ-02) | Baja | Frontend |
| RP-04 | Tabla y panel de permisos | Ver columna Capacidades y casillas del panel | Nombres legibles («Ver abonados») | Se muestran los códigos técnicos (`abonados.crear`, `bitacora.ver`); la leyenda de cada grupo es el módulo en minúsculas | Baja | Frontend |

### Comprobado sin fallos

- Búsqueda de roles recorta espacios y no distingue mayúsculas (`  TESORERO  `).
- Máximo de 60 caracteres en nombre y 200 en descripción (atributo `maxLength`, igual que el Backend).
- Permisos que el administrador no posee aparecen deshabilitados con «(no posees este permiso)».

Datos de prueba que quedan en la demo: roles «TESORERO DEMO», «Tesorero demo» (segundo) y «@@## 123 <i>x</i>»; desaparecen al reiniciar la demo.

---

## 5. Configuración de la junta (`/configuracion`)

Archivos: `Frontend/src/pages/configuracion.tsx`, `Frontend/src/lib/modulos/dinero.ts`, `Backend/src/modules/juntas/configuracion.schema.ts`, `Backend/src/modules/juntas/juntas.schema.ts`.

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| CFG-01 | Datos de la junta › Nombre | Dejar el nombre solo con espacios | Mensaje «Este dato es obligatorio» (como en Reglas de cobro) | «Guardar datos» deshabilitado sin mensaje ni `aria-invalid`; inconsistente con la sección Cobros y mora, que sí lo muestra | Baja | Frontend |
| CFG-02 | Cobros y mora › Costo de pegue | Escribir `0` y guardar | Confirmar regla: ¿se permite pegue gratuito? | Se guarda `0.00` sin aviso | Baja (confirmar regla con el responsable) | Frontend + Backend |
| CFG-03 | Cobros y mora › Costo de reconexión | Escribir `9,999,999,999.99` y guardar | Tope razonable o confirmación | Se guarda `9999999999.99`; no hay límite de negocio (solo el de dígitos). Tras guardar se muestra sin separador de miles | Baja | Frontend + Backend (definir tope) |

### Comprobado sin fallos

- Teléfono: filtra letras (`tel: 9abc876-5432x1` → solo dígitos/guion/espacio), valida 8 dígitos de Honduras con mensaje y normaliza `+504 9876 5432` → `9876-5432` al guardar.
- Correo `junta@demo` rechazado con mensaje.
- Meses de mora: `-0` → `0` rechazado (1–32767) con mensaje.
- Día de vencimiento: `29` rechazado (1–28) con mensaje.
- Costo con formato inválido (`-1,50.555`) rechazado con mensaje; el signo menos se filtra.
- Dirección solo con espacios se guarda vacía.
- Valores restaurados: teléfono vacío, reconexión `100.00`, pegue `500.00`.

---

## 6. Bitácora (`/bitacora`)

Archivos: `Frontend/src/pages/bitacora.tsx`, `Frontend/src/pages/configuracion.tsx` (envío del PATCH), `Backend/src/modules/juntas/integrated.routes.ts` (ruta `PATCH /juntas/:juntaId`).

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| BIT-01 | Evento «Junta editada» | En Configuración cambiar solo el teléfono y guardar; abrir el evento en Bitácora | «Se modificó teléfono: antes … ahora …» | «Campos modificados: nombre, dirección, personería jurídica, teléfono y correo» y «Este registro no guardó el valor anterior». Dos causas: el Frontend envía los 5 campos aunque no cambien, y el Backend solo registra antes/después de `nombre` y `activa` (`cambios.campos`), aunque SPEC I.bitacora dice que juntas/configuración escriben el antes y después | Media | Frontend (enviar solo campos cambiados) + Backend (ampliar `cambios.campos`) |
| BIT-02 | Filtro Fechas | Abrir Fechas y elegir un día futuro (28/11/2026, hoy es 25) | Días futuros deshabilitados | Se puede elegir; muestra «No hay registros» | Baja | Frontend |
| BIT-03 | Descripción del evento | Ver «Junta editada» | «personería jurídica» | «personeria juridica» (sin tildes) en la descripción y el detalle | Cosmético | Frontend (presentación) o Backend (texto del evento) |

### Comprobado sin fallos

- Búsqueda de persona: solo espacios se ignora; `%_' OR 1=1 --` se trata como texto literal (0 resultados, sin error); máximo 80 caracteres.
- Atajo «Hoy» incluye los eventos de las 11:16 p. m. hora de Honduras (sin desfase UTC).
- Configuración de cobros sí registra antes y después (costo de reconexión y pegue).
- «Limpiar» aparece solo con filtros activos.

---

## 7. Catálogos (`/catalogos`, `/catalogos/calles`, `/catalogos/tipos`, `/catalogos/tarifas`)

Archivos: `Frontend/src/components/catalogo-drawers.tsx`, `Frontend/src/components/campo-fecha.tsx`, `Frontend/src/pages/catalogos.tsx`.

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| CAT-01 | Tipos de tarifa › error del servidor | Nuevo tipo «Tipo QA», L 150, hoy, sin tercera edad ni cisterna (ya existe «Residencial» activo con esa combinación); bajar hasta la fecha y pulsar «Crear tipo» | Mensaje visible | El mensaje «Ya existe un tipo activo para esta combinación…» se pinta arriba del formulario (top −3 px), fuera de la vista porque el panel está desplazado hacia abajo; parece que el botón no hace nada. Mismo problema que INV-01 en sentido inverso; afecta a todo `FormDrawer` | Media | Frontend |
| CAT-02 | Tarifas › cabecera de la tarifa vigente | Ver «Cisterna y Tercera Edad» | Cabecera y historial coinciden | Cabecera: «Desde 25/11/2026 · sin fecha final»; historial: la misma tarifa vigente «hasta 26/11/2026» y otra programada desde 27/11/2026 | Media | Frontend |
| CAT-03 | Tarifas › Nueva tarifa | Nueva tarifa L 120 con la fecha propuesta (hoy) para un tipo que ya tiene tarifa programada | La fecha por defecto debería ser válida o el texto explicar la regla | Error «La nueva vigencia debe comenzar despues de la tarifa abierta» (sin tilde en «después»); la ayuda dice «La tarifa vigente actual se cerrará el día anterior», que no aplica cuando hay una programada | Baja | Frontend (texto de ayuda y fecha por defecto) + Backend (tilde) |
| CAT-04 | Sectores / Calles / Tipos › nombre | Crear sector `QA @@## 123` | Regla de caracteres | Se guarda (igual que MJ-01 y RP-02) | Baja | Frontend + Backend (decisión común) |
| CAT-05 | Calles › Nueva calle | Escribir nombre sin elegir sector | Mensaje «elige un sector» | «Crear calle» deshabilitado sin explicación | Baja | Frontend |
| CAT-06 | Campo de fecha | Escribir `31/02/2026` | «Esa fecha no existe» | «Escribe la fecha como día/mes/año, por ejemplo 25/12/1980» (el formato sí era correcto); el campo también admite letras | Cosmético | Frontend |

### Comprobado sin fallos

- Nombre de sector/calle/tipo solo con espacios: mensaje «no puede quedar solo con espacios».
- Duplicados detectados en el cliente sin importar mayúsculas, tildes ni espacios (`  barrio el centro `, `Barrio  El Céntro`); calle repetida solo dentro del mismo sector.
- Monto: rechaza `1.2.3`, `150.555` y `99999999999999999999` con mensaje; acepta `1,500.00`.
- Fecha anterior a 1900 rechazada con mensaje claro.
- Regla V31 (un tipo activo por combinación) aplicada por el servidor.
- Confirmación de descarte al salir con cambios.

Datos de prueba que quedan en la demo: sector «QA @@## 123».

---

## 8. Abonados y conexiones (`/abonados`, `/conexiones`)

Archivos: `Frontend/src/components/abonado-drawers.tsx`, `Frontend/src/lib/modulos/contratos-operacion.ts`, `Backend/database/reference/development-behavior.sql` (mensaje de tercera edad).

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| AB-01 | Conexiones › código | Nueva conexión con código `c-011` (ya existe `C-011`) | 409 «Ya existe una conexión con ese código» | Se crea; la junta ya tenía además `c-012` y `C-012`. El código solo es único distinguiendo mayúsculas | Media | DBA (unicidad sin distinguir mayúsculas o normalizar a mayúsculas) + Backend/Frontend (normalizar al guardar) |
| AB-02 | Nuevo abonado › tipo «Tercera edad» sin fecha de nacimiento | Llenar datos válidos, elegir «Tercera edad», dejar la fecha vacía y guardar | Mensaje visible junto a la fecha | El error se pinta arriba del panel (top −192 px), fuera de la vista (mismo problema que CAT-01) | Media | Frontend |
| AB-03 | Mismo caso | Leer el mensaje | «60 años o más» | «debe tener 60 **anos** o mas»: sin ñ ni tilde; texto de una rutina SQL del DBA | Media (texto visible al usuario con sentido ofensivo) | DBA (mensaje de la rutina) o Backend (traducir el código de error) |
| AB-04 | Nombres del abonado | Primer nombre `123 @@ <b>` | Regla de caracteres | Sin mensaje; el botón se habilita en cuanto el resto es válido (igual que MJ-01) | Baja | Frontend + Backend (decisión común) |
| AB-05 | Nuevo abonado › tipo de tarifa | Llenar todo sin elegir tipo | Mensaje «elige un tipo de tarifa» | «Guardar abonado» deshabilitado sin explicación | Baja | Frontend |
| AB-06 | Búsqueda de abonados por DNI | Buscar `0801-1999-00001` (con guiones, como se muestra enmascarado en la tabla) | Encuentra al abonado | «Ningún abonado coincide»; solo funciona sin guiones (`0801199900001`) | Baja | Frontend (quitar guiones antes de buscar) |

Observación para decidir: dos abonados distintos pueden tener el mismo correo (`qa.abonado@example.test` con distinto DNI se guardó). Puede ser intencional (familias que comparten correo); confirmar con el responsable.

### Comprobado sin fallos

- Apellido solo con espacios: mensaje «no puede quedar solo con espacios».
- DNI con guiones filtrado a dígitos y mensaje de 13 dígitos; DNI repetido en la junta → «Ya existe un abonado con ese DNI en la junta», junto al campo.
- Teléfono `1234-5678` rechazado (debe empezar con 2, 3, 7, 8 o 9); correo `abonado@x` rechazado.
- Fecha de nacimiento futura rechazada («La fecha no puede ser futura»).
- Búsqueda de abonados recorta espacios (`  qa  `) y encuentra por DNI exacto.
- Código de conexión solo con espacios: mensaje propio.

Datos de prueba que quedan en la demo: abonados «Qa Prueba» (DNI 0801199900001) y «Qa Duplicado» (0801199900002), conexión `c-011` (Qa Prueba, en trámite).

---

## 9. Cobros › Caja (`/cobros/caja`)

Prueba sobre la conexión C-005 (saldo L 800.00, 3 cargos). No se registró ningún pago.

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| CJ-01 | Efectivo recibido | Monto L 800, efectivo recibido L 500 | Bloquear o pedir confirmación | Muestra «El efectivo recibido es menor que el monto a cobrar» (sin `role="alert"` ni `aria-invalid`) pero «Registrar pago y emitir recibo» sigue habilitado: se puede emitir recibo por L 800 habiendo recibido L 500 | Baja (confirmar regla) | Frontend |
| CJ-02 | Monto | Escribir `-50abc` | Aviso de que no se admiten negativos | Se convierte en silencio a `50` y el botón se habilita con L 50.00; el cajero puede no notar el cambio | Baja | Frontend |
| CJ-03 | Monto `0` | Escribir `0` | `aria-invalid="true"` junto al mensaje | Muestra «El monto debe ser mayor que cero» pero `aria-invalid` queda en `false` (lectores de pantalla no lo anuncian como inválido) | Cosmético | Frontend |

### Comprobado sin fallos

- Monto con tres decimales (`100.555`) rechazado con mensaje.
- Monto mayor que la deuda (L 5,000): explica «Sobran L 4,200.00… marca Pagar mensualidades anticipadas o reduce el monto» y bloquea el registro.
- Fecha de pago futura rechazada («La fecha no puede ser futura»).
- Vista previa de aplicación del más antiguo al más nuevo con «Quedarían pendientes».

---

## 10. Finanzas › Cuentas (`/finanzas/cuentas`)

Archivos: `Frontend/src/components/finanzas/cuenta-drawer.tsx`.

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| FIN-01 | Nueva cuenta › Banco | Banco `123 @@` y crear | Lista de bancos o regla de caracteres | Se crea la cuenta «123 @@» (texto libre, sin validación) | Baja | Frontend + Backend (¿catálogo de bancos?) |
| FIN-02 | Nueva cuenta › Número de cuenta | Escribir `ABC-12 34xyz` | Mensaje de formato y longitud mínima | Se filtra en silencio a `1234` y se acepta una cuenta bancaria de 4 dígitos | Baja | Frontend + Backend (longitud mínima) |
| FIN-03 | Nueva cuenta › Saldo inicial | Escribir `-100.5` | Aviso si no se admiten negativos | El signo se descarta en silencio y se guarda L 100.50 (mismo patrón que CJ-02) | Baja | Frontend |
| FIN-04 | Resumen de cuentas | Ver tarjetas del encabezado | «1 cuenta», «1 caja» | «1 cuentas», «1 cajas» (mismo patrón que MJ-07) | Cosmético | Frontend |

### Comprobado sin fallos

- Nombre corto (alias) es opcional; solo espacios se guarda como vacío.
- Límites `maxLength`: alias 60, banco 80, número 30, saldo 16.

Datos de prueba que quedan en la demo: cuenta corriente «123 @@» (•••• 1234, saldo inicial L 100.50).

---

## 11. Reclamos (`/reclamos`)

Archivos: `Frontend/src/components/reclamo-drawers.tsx`, `Frontend/src/components/reclamos/lista-reclamos.tsx`.

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| REC-01 | Detalle del reclamo | Abrir reclamo #6 | «Registrado por <nombre>» | «Registrado por usuario #2» (muestra el ID interno) | Baja | Frontend (o Backend si el contrato no trae el nombre) |
| REC-02 | Foto del reclamo | Adjuntar un archivo de texto con nombre `falsa.png` y tipo `image/png` | Rechazo inmediato en el formulario | El formulario lo acepta (solo mira el tipo MIME); el servidor lo rechaza al guardar con «El archivo no es una imagen válida». Funciona, pero el aviso llega tarde | Baja | Frontend (leer la firma del archivo antes de enviar, opcional) |
| REC-03 | Responder reclamo | Abrir un reclamo en proceso | Mensaje de obligatorio solo después de intentar o al tocar el campo | «La respuesta es obligatoria para resolver o rechazar» aparece en rojo y con `aria-invalid` nada más abrir, antes de escribir | Cosmético | Frontend |

### Comprobado sin fallos

- Descripción solo con espacios: mensaje propio y botón deshabilitado.
- Foto mayor de 2 MiB rechazada en el formulario («Elige una imagen JPEG, PNG o WebP de hasta 2 MiB»).
- Respuesta solo con espacios al resolver: mensaje propio.
- Mensaje del servidor visible (arriba del panel, sin desplazamiento).
- Enlace de la conexión respeta mayúsculas (`c-012` abre la cancelada, no `C-012`).
- Confirmación de descarte al cerrar con cambios.

---

## 12. Suspensiones (`/suspensiones` y acción «Suspender» en la ficha de la conexión)

La pantalla de Suspensiones solo lista; la suspensión se prueba en la ficha de C-008 (activa, L 150.00 pendiente no vencido). No se suspendió ninguna conexión.

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| SUS-01 | Suspensión forzada › Motivo | Activar «Confirmo suspender sin alcanzar el umbral» y escribir solo espacios en Motivo | Mensaje «escribe el motivo» | «Confirmar suspensión forzada» deshabilitado sin mensaje (patrón de botón sin explicación) | Baja | Frontend |
| SUS-02 | Mensaje del umbral | Confirmar suspensión sin forzar | «Debe 0 meses; la junta suspende desde 2 meses» | «Debe 0 mes(es); la junta suspende desde 2»: plural con paréntesis y falta la unidad al final; además la ficha muestra L 150.00 pendientes, lo que puede confundir (es un cargo aún no vencido) | Cosmético | Backend (texto de I.operacion.suspension) |

### Comprobado sin fallos

- Sin forzar y bajo el umbral → 409 con mensaje visible y aparece la opción de forzar con motivo (I.operacion.suspension).
- Confirmación de descarte al cancelar con datos escritos.

---

## 13. Tarifa por conexión (`/tarifas/conexiones`)

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| TC-01 | Excepción de tarifa | C-002 (abonado de 47 años) → excepción «Tercera edad» → Guardar | Advertencia o confirmación: el panel mismo dice «La junta aplica la tarifa de tercera edad desde los 60 años» | Se aplica sin aviso («Excepción aplicada»). Puede ser intencional (excepción autorizada), pero conviene confirmar o al menos advertir | Baja (confirmar regla) | Frontend |
| TC-02 | Filtros | Abrir la pantalla sin filtros | «Limpiar» solo con filtros activos (como en Bitácora) | El botón «Limpiar» aparece siempre | Cosmético | Frontend |

### Comprobado sin fallos

- Revertir la excepción («Sin excepción») vuelve a la tarifa del abonado. Valor restaurado en C-002 (Residencial, L 150.00).

---

## 14. Cobros › Generar mensualidades, Cargos y Pagos por verificar

No se generó, anuló, aprobó ni rechazó nada.

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| COB-01 | Generar mensualidades › selector de período | Abrir la pantalla (nov 2026) | Mismo número en selector y resumen | Selector: «nov 2026 · 11 emitidas»; resumen: «10 conexiones activas · 10 ya emitidas» (la diferencia parece ser una conexión no activa con cargo emitido; conviene aclararlo en el texto) | Baja | Frontend |
| COB-02 | Pagos por verificar › Rechazar | Revisar pago SIS-000003 → Rechazar | Pedir motivo, como Anular pago (que sí lo exige) | «Confirmar rechazo» habilitado sin campo de motivo; el abonado y la bitácora no sabrán por qué se rechazó | Baja (confirmar regla) | Frontend + Backend |
| COB-03 | Cargos anticipados › Meses | Escribir `0`, `25` o dejar vacío | `aria-invalid="true"` | Mensajes correctos («Escribe una cantidad de 1 a 24», «Este dato es obligatorio») pero `aria-invalid` queda vacío | Cosmético | Frontend |
| COB-04 | Textos de cargos y recibos | Ver cargo #34 y recibo SIS-000003 | «Reconexión del servicio», «Mensualidad nov 2026» | «Reconexion del servicio» (sin tilde, texto generado por la base) y concepto «Mensualidad 2026-11» en el recibo | Cosmético | DBA/Backend (texto) + Frontend (formato del período en el recibo) |

### Comprobado sin fallos

- Cargos anticipados: rechaza 0, 25 y letras; botón deshabilitado con mensaje.
- Anular cargo: motivo solo con espacios → «no puede quedar solo con espacios»; máximo 200.
- Anular pago: exige motivo (botón deshabilitado sin él).
- Pagos por verificar: «Hasta» anterior a «Desde» → «La fecha no puede ser anterior al 24 de noviembre de 2026».

---

## 15. Finanzas › Categorías, Cierre de cuentas y Conciliación

Categorías es de solo lectura para el administrador de junta (lo dice la pantalla). Segunda pasada (a fondo): se registró un cierre de saldo en la cuenta de prueba «123 @@» y se generaron dos conciliaciones de la Caja (la n.º 1 con arqueo negativo y la n.º 2 que la reemplaza).

### Hallazgos

| ID | Dónde | Pasos | Esperado | Obtenido | Gravedad | Carril |
|---|---|---|---|---|---|---|
| FIN-09 | Conciliación › paso 5 «Efectivo contado (arqueo)» de la Caja | Escribir `-10` y completar el asistente | Rechazo: el efectivo contado no puede ser negativo | El campo lo acepta, el servidor lo guarda y queda una conciliación **permanente** con saldo real −L 10.00 y diferencia −L 2,469.50 (n.º 1, luego reemplazada). Para cuentas bancarias un saldo negativo (sobregiro) sí tiene sentido; para la caja no | Media | Frontend + Backend/DBA (validar arqueo ≥ 0 cuando el origen es caja) |
| FIN-10 | Cierre de cuentas › Registrar saldo | Cuenta «123 @@» (creada el 25/11/2026), fecha de corte 31/10/2026, L 500 → CERRAR | Rechazo: la cuenta no existía en esa fecha | Se registra de forma permanente; la pantalla muestra «Saldo en libros al 31/10/2026: L 100.50» (el saldo inicial de una cuenta que aún no existía) y una diferencia de +L 399.50 | Media | Backend (V59: validar fecha ≥ creación de la cuenta) + Frontend |
| FIN-11 | Conciliación › Reportes 2026 | Abrir Reportes | Meses sin cuentas: «Sin cuentas» o cobertura desconocida (V73) | «Meses con cobertura completa: 10 de 10» y enero–octubre marcados «Completa» con todos los datos en «—», mientras los indicadores dicen «Ningún mes tiene todas sus cuentas conciliadas». Se cuenta como completo un mes en el que no existía ninguna cuenta | Media | Backend/DBA (cálculo de cobertura del SQL 028) |
| FIN-12 | Conciliación › «Cerrar y conciliar» | Doble clic rápido en el botón | Un solo envío (RULES §8.4) | Se envían dos POST (201 y luego 200 con reintento idempotente) y aparecen dos avisos «Conciliación generada». El servidor evita el duplicado (V71 funciona), pero el Frontend no bloquea el segundo envío | Baja | Frontend |
| FIN-13 | Cierre de cuentas › saldo repetido | Registrar otra vez «123 @@» al 31/10/2026 | Avisar en el formulario antes de pedir la confirmación permanente | Se pide escribir CERRAR y solo entonces responde «Ya existe un saldo registrado para esta cuenta en la fecha de corte indicada»; el mensaje se pinta bajo el campo de confirmación y lo marca en rojo, como si la palabra estuviera mal | Baja | Frontend |
| FIN-14 | Conciliación › reemplazo («Volver a generar») | Paso 2 al reemplazar la n.º 1 | «Primera conciliación» (la que se reemplaza no es la anterior) | Muestra «Conciliación anterior: Hasta el 25/11/2026», es decir, la misma que se está reemplazando; el saldo inicial sí es correcto (L 2,500.00) | Baja | Frontend |
| FIN-05 | Categorías › búsqueda | Buscar `  QUIMICOS ` | Encontrar «Materiales y químicos» (otras búsquedas ignoran tildes, p. ej. Catálogos) | «Ninguna categoría coincide» (la búsqueda distingue tildes) | Baja | Frontend |
| FIN-06 | Cierre de cuentas › fecha de corte | Abrir la pantalla | Poder ver las cuentas creadas este mes, o un texto que explique por qué no aparecen | El selector solo ofrece fines de mes hasta el 31/10/2026; las 3 cuentas activas (creadas en noviembre) no aparecen y el texto dice «No hay cuentas activas para conciliar». El formulario, en cambio, deja registrar con cualquier fecha no futura | Baja | Frontend |
| FIN-07 | Conciliación › historial con rango invertido | Desde 20/11/2026, Hasta 01/11/2026 | Mostrar el aviso y no consultar | Muestra «La fecha "desde" no puede ser posterior a "hasta"» **y además** envía la consulta: aparece «Datos de entrada inválidos» con «Reintentar» | Baja | Frontend |
| FIN-08 | Registrar saldo › mensajes | Fecha 30/12/2026; saldo de 14 dígitos | Un mensaje claro por caso | Fecha futura: dos mensajes a la vez («La fecha no puede ser futura» y «Elige la fecha de corte»). Saldo `99999999999999.99`: «máximo 2 decimales», cuando el problema es la cantidad de dígitos. `1--5` se convierte en silencio en `15` | Cosmético | Frontend |
| FIN-15 | Textos de Conciliación | Paso 3 (pagos pendientes) y gráfica de Reportes | «Depósito», «Transferencia»; ejes sin repetir | Método en crudo: «deposito», «transferencia»; el eje izquierdo de la gráfica repite etiquetas redondeadas («0 mil, 0 mil, 1 mil, 1 mil, 1 mil») | Cosmético | Frontend |

Observación: Conciliación usa el selector de fecha nativo del navegador y el resto del sistema usa `CampoFecha` (dd/mm/aaaa con calendario propio); se ven distintos.

### Comprobado sin fallos

- Registrar saldo: botón deshabilitado sin cuenta; fecha futura rechazada; `abc` y `1,000.555` rechazados; admite saldo negativo para bancos (sobregiro); confirmación escribiendo CERRAR (acepta minúsculas).
- Saldo repetido por cuenta y fecha rechazado por el servidor (V59).
- Nueva conciliación paso 1: «Hasta» posterior a hoy, «Desde» posterior a «Hasta» y sin cuenta → mensajes claros; informa la continuidad («continúa la última conciliación sin huecos») y avisa si ya hay una vigente.
- Paso 3: la cuenta del Banco Atlántida queda bloqueada por 6 pagos pendientes de verificar (CO006), con lista de recibos y enlace a verificarlos.
- Paso 4: muestra el movimiento anulado que queda fuera.
- Paso 5: `2,459.505` rechazado; una diferencia muestra aviso sugiriendo nota sin bloquear; con `2,459.50` indica «Cuadra».
- Paso 6: resumen correcto (2,500.00 + 1,225.00 − 1,265.50 = 2,459.50) y confirmación escribiendo CONCILIAR.
- Reemplazo (V72): la n.º 1 queda «Reemplazada» en el historial y la n.º 2 «Vigente».
- Reportes: selector de año sin años futuros; «Cuentas al cierre» muestra «Cuadra» para la Caja y «No disponible» para las cuentas sin conciliar.

Datos de prueba que quedan en la demo: cierre de «123 @@» al 31/10/2026 (L 500.00) y conciliaciones n.º 1 (reemplazada) y n.º 2 (vigente) de la Caja del 01/11 al 25/11/2026.

---

## 16. Dashboard (`/dashboard`)

Sin hallazgos. Único control: selector «Mes de los pagos» (de dic 2025 a nov 2026, sin meses futuros, V61). Las cifras coinciden con las otras pantallas: 6 pagos por verificar, 4 conexiones morosas, 3 reclamos abiertos, 0 por suspender. «Deuda en mensualidades» (L 500.00) es menor que la deuda de Conexiones (L 1,000.00) porque solo cuenta mensualidades, como dice su rótulo.

---

## Patrones que se repiten (para corregir de una vez)

1. **Error del servidor fuera de la vista o en el lugar equivocado** (INV-01, CAT-01, AB-02, FIN-13): el mensaje se pinta arriba o abajo del área con scroll. Conviene que `FormDrawer` y los paneles propios desplacen hasta el error o lo muestren fijo junto al pie.
2. **Botón deshabilitado sin explicación** (MJ-02, MJ-03, INV-02, RP-03, CFG-01, CAT-05, AB-05, SUS-01): falta el mensaje junto al campo obligatorio vacío o al selector sin elegir. Catálogos ya tiene el patrón correcto («no puede quedar solo con espacios»).
3. **Nombres sin regla de caracteres** (MJ-01, RP-02, CAT-04, AB-04, FIN-01): decisión de producto común para Frontend y Backend.
4. **Unicidad que distingue mayúsculas** (MJ-06/RP-01 roles, AB-01 códigos de conexión): requiere índices únicos normalizados del DBA.
5. **Filtrado silencioso** (CJ-02, FIN-03, FIN-02, FIN-08): el signo menos o las letras desaparecen sin aviso.
6. **Plurales y tildes en textos** (MJ-07, FIN-04, SUS-02, BIT-03, CAT-03, AB-03, COB-04).
7. **`aria-invalid` ausente aunque hay mensaje** (CJ-03, COB-03, REC-03 al revés): revisar que cada mensaje de error marque su campo.
8. **Búsquedas que distinguen tildes o guiones** (FIN-05, AB-06, MJ-04): normalizar igual que Catálogos.
9. **Validaciones de negocio que faltan en Finanzas** (FIN-09, FIN-10, FIN-11): datos permanentes que no se pueden corregir desde la aplicación; conviene priorizarlos.
