# M-03 y M-05 · Selector de fecha en Abonados y confirmación al descartar cambios en drawers

- Fecha y hora (ISO completo): 2026-11-18T12:04:49-06:00
- Área: Frontend (sin cambios en Backend ni en la base de datos)
- Origen: QA, hallazgos M-03 y M-05
- Estado: **planteado, pendiente de ejecución**; es el paso siguiente después de Conexiones (parte 2 de «Abonados y conexiones»). Registrado en SPEC §T como T38 y T39.

## 1. M-03 · Fecha de nacimiento en Abonados (Nuevo abonado / Editar)

### Hallazgo de QA
«Incorporar un selector visual de fecha y limitar la entrada entre 1900-01-01 y la fecha actual, con retroalimentación inmediata. Valor: prevención de errores en tiempo real: el usuario no pierde tiempo llenando el formulario para luego ser rebotado al final.»

### Qué hay hoy (verificado)
- `abonado-drawers.tsx` usa un `<Input type="date">` sin `min` ni `max` para «Fecha de nacimiento» (línea ~140).
- El servidor solo exige un formato de fecha ISO (`z.iso.date()` en `operacion.schema.ts`); **no valida el rango**, así que hoy se aceptan fechas futuras y de siglos pasados. La edad y la tarifa de tercera edad se calculan a partir de esa fecha.
- Ya existen `ui/calendar.tsx` (react-day-picker 10) y `ui/popover.tsx`, y `date-fns` está instalado: **no hace falta ninguna dependencia nueva**.
- Otros formularios con `type="date"`: fecha del pago, del gasto y del saldo (ya con `max` de hoy), ciclo y turnos del Calendario, y los filtros «Desde/Hasta» de Reclamos y Bitácora.

### Propuesta
1. **Componente compartido `CampoFecha`** (composición shadcn: `Popover` + `Calendar`) con límites `desde` y `hasta`, reutilizable en cualquier formulario.
2. **Abonados:** mínimo `1900-01-01`, máximo la fecha de hoy en Honduras (`hoyLocal()`), calendario con selector de mes y año (`captionLayout="dropdown"`) para no avanzar mes a mes por décadas, y campo escribible con teclado.
3. **Retroalimentación inmediata:** al escribir o elegir una fecha fuera de rango el campo se marca (`aria-invalid`) con el mensaje exacto («La fecha no puede ser futura», «La fecha no puede ser anterior al 1 de enero de 1900»); «Guardar» queda deshabilitado mientras haya un error; una fecha válida se muestra legible («12 de mayo de 1985») y se puede borrar (el campo es opcional).
4. **Después:** aplicar el mismo componente al resto de campos de fecha con límites propios (fecha de pago ≤ hoy, filtros, turnos).

### Criterios de aceptación propuestos
- No se puede seleccionar un día fuera de 1900-01-01 y hoy; escribir uno muestra el error al instante, sin esperar a «Guardar».
- Editar un abonado existente conserva su fecha y la muestra bien (también en 1900 y en el día de hoy).
- Teclado: abrir con Enter, moverse con flechas, cerrar con Escape; con lector de pantalla se anuncia el límite y el error.
- Móvil y escritorio, claro y oscuro; sin desbordes.
- Backend sin cambios: **mejora opcional para otro carril**, validar el mismo rango en servidor (hoy solo se valida el formato); se pediría por solicitud al carril Backend si el responsable lo decide.

### Riesgos
Los E2E que escriben la fecha en el campo nativo (`fechaNacimiento: "1950-01-01"` por API en las visuales, y formularios de alta) deberán adaptarse al nuevo control; el formato de lo que se envía al servidor no cambia (`AAAA-MM-DD`).

## 2. M-05 · Confirmar antes de descartar cambios sin guardar en drawers

### Hallazgo de QA
«Detectar cambios sin guardar en los drawers y solicitar confirmación antes de descartarlos al pulsar fuera, cerrar o presionar Esc. Valor: evita pérdida de datos y frustración por clics accidentales, sobre todo en formularios largos.»

### Qué hay hoy (verificado)
- **13 archivos** usan el contenedor común `FormDrawer` (`catalogo-drawers.tsx`: abonados, conexiones, catálogos, junta, reclamos, finanzas, tarifa, suspensión, emisión, pago, calendario) y **otros** tienen drawers propios con formulario: cobro (`cobro-drawer.tsx`), usuario, rol, recibo (anulación), cargo (anulación) e invitaciones.
- Hoy un clic fuera, la tecla Escape o el botón «Cancelar» cierran el panel y **descartan lo escrito sin avisar** (solo se bloquea mientras se guarda). Existe ya una excepción buena: el drawer de cobro no se cierra con un resultado incierto.
- Ya existe `ui/alert-dialog.tsx` (agregado con M-02/recibos): se puede usar para la confirmación sin dependencias nuevas.

### Propuesta
1. **Detección de cambios en `FormDrawer`**, una sola vez para sus 13 usuarios: se marca «modificado» cuando la persona edita cualquier campo (delegación de eventos `input`/`change` del formulario) y se limpia al guardar con éxito. Sin tocar cada formulario.
2. **Interceptar todas las vías de cierre** (clic fuera, Escape, botón de cerrar y «Cancelar»): si hay cambios, abrir un `AlertDialog` «¿Descartar los cambios?» con «Seguir editando» (acción por defecto, con el foco) y «Descartar» (destructivo); sin cambios, cierra como hoy.
3. **Drawers con formulario propio** (cobro, usuario, rol, anulaciones, invitaciones): un hook compartido `useConfirmarDescarte(modificado)` que usan con su propia noción de «modificado».
4. **Excepciones explícitas:** los drawers de solo lectura (recibo en vista, detalle) no preguntan; un envío en curso o un resultado incierto siguen bloqueando el cierre como hoy; tras guardar con éxito no se pregunta.
5. **Opcional:** aviso del navegador (`beforeunload`) al recargar o cerrar la pestaña con cambios.

### Criterios de aceptación propuestos
- Con cambios sin guardar, clic fuera, Escape, la X y «Cancelar» muestran la confirmación; «Seguir editando» conserva todo lo escrito; «Descartar» cierra y limpia.
- Sin cambios, cierra de inmediato; tras guardar, no pregunta; el formulario recién abierto no cuenta como modificado.
- Foco atrapado en el diálogo, Escape dentro del diálogo lo cierra (vuelve al formulario) y teclado completo; sin desbordes en móvil.
- Se verifica en al menos un formulario largo (abonado), uno corto (catálogo), el de cobro y uno de los propios (usuario).

### Riesgos
- **E2E:** hay unas 16 referencias a «Cancelar» o a Escape en las pruebas; las que cierran un drawer **después de escribir** (por ejemplo, el borrador de reclamo en la prueba de cambio de junta) tendrán que confirmar el descarte. Se mantiene un nombre estable para el botón («Descartar cambios») para que QA lo use.
- Un cambio y su reversión (escribir y borrar) cuenta como modificado: es el comportamiento seguro y simple; comparar con el valor original queda como mejora.
- Cambiar de junta mientras hay un drawer abierto debe seguir descartando sin preguntar (V14): el contexto cambió y los datos no se pueden conservar.

## 3. Orden propuesto
1. M-05 primero en `FormDrawer` (alcance amplio, protege todo el sistema) y luego en los drawers propios.
2. M-03 después, con `CampoFecha` aplicado a Abonados y luego a los demás campos de fecha.
(Ambos se pueden invertir; no dependen entre sí, pero M-05 afecta a los formularios donde luego se montará M-03.)

## 4. Alcance y límites
Solo Frontend; sin dependencias nuevas; sin tocar Backend ni la base de datos. La validación del rango de fechas en servidor queda como mejora opcional para el carril Backend.
