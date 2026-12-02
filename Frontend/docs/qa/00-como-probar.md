# Cómo probar

## 1. Entorno local (sin tocar Neon)

Necesitás dos terminales, desde la raíz del proyecto (PowerShell):

```powershell
# Terminal 1: API de demostración local (base embebida, no usa Neon ni tu .env)
npm --prefix Backend run dev:security-demo

# Terminal 2: frontend, siempre en el puerto 5174
npm --prefix Frontend run dev -- --port 5174 --strictPort
```

- Creá `Frontend/.env.local` con una sola línea: `VITE_API_URL=http://localhost:3001` (el archivo está ignorado por git).
- Abrí **http://localhost:5174**. Usá siempre ese puerto: la API de demostración solo acepta ese origen y bloquea los demás (se vería «No se pudo conectar con el servidor»).
- Iniciá sesión con `demo.root`. La contraseña está en `Backend/.local/security-demo-development/credentials.json`, campo `password`. **No la pegues** en chats, capturas ni reportes.
- `demo.root` es superadmin; las demás cuentas acceden únicamente por permisos asignados en la base local. El catálogo vigente incluye cobros, finanzas, servicio, reclamos e invitaciones.

> Si algo no arranca, consultá el README del repositorio. Si el puerto 5174 está ocupado, cerrá el proceso anterior en lugar de cambiar de puerto.

## 2. Datos de la API y estados

Todas las pantallas operativas consultan y guardan en la API. No hay respaldo de datos ficticios en el navegador. El servidor local utiliza PGlite y conserva los cambios; F5 vuelve a consultar lo persistido.

- Ruta realmente ausente (404 NOT_FOUND «Ruta no encontrada») → «no disponible» y reintento.
- 401/403/404 de recurso/5xx/red → error seguro, sin datos inventados. Formularios conservan edición.
- Cambio de junta → descarta datos y formularios del contexto anterior.
- Caja conserva UUID y cuerpo después de incertidumbre de red; repetir recupera el recibo, sin cobrar dos veces.
- Reclamos: tipo distribucion pendiente de ampliar varchar(10) en referencia DBA (B49); contrato y prueba fallida visibles, continuación autorizada por el responsable.
- Invitaciones: correo local en Backend/.local/mail durante E2E; no copiar enlaces personales a reportes.
- Foto: E2E usa almacenamiento en memoria; URL temporal renueva y ausencia de almacenamiento muestra iniciales sin afectar otros módulos.

## 3. Preparación de escenarios

Los importes, fechas y códigos de los documentos de módulos son escenarios de prueba que QA debe preparar en la API/base local. No son filas que aparezcan automáticamente. Usar una instancia PGlite aislada por ejecución y verificar las relaciones contra las respuestas API; una recarga no restablece datos.

Las pruebas Playwright generan una carpeta UUID por corrida y siembran sus propios escenarios. No compartir credenciales ni usar Neon. Para repetir un flujo manual, preparar otro conjunto de datos local y dejar constancia de la fecha civil de Honduras; no asumir los números de un ejemplo histórico.

## 4. Cómo reportar un defecto (RULES §9)

Un defecto se reporta al **carril dueño** (Frontend o Backend); QA no lo corrige en código de producto. Incluí:

1. **Pantalla y ruta** (por ejemplo, «Cobros · Caja», `/cobros/caja`).
2. **Pasos** para reproducirlo, con los datos usados (códigos de conexión, importes, filtros).
3. **Esperado** (citá el criterio de aceptación, por ejemplo `COB-CAJ-04`) y **obtenido**.
4. **Evidencia**: captura o texto del mensaje.
5. **Entorno**: navegador, ancho de pantalla, tema claro u oscuro, fecha en que probaste.
6. Indicá si el problema cambia al recargar y adjuntá la respuesta API segura.

## 5. Pruebas transversales (aplican a **toda** pantalla nueva)

| ID | Qué verificar | Esperado |
|---|---|---|
| TRV-01 | Estados de carga | Aparece un indicador «Cargando…»; no hay pantalla en blanco |
| TRV-02 | Estado vacío | Mensaje claro («Ningún … coincide con los filtros» o «Todavía no hay …»), no una tabla vacía sin texto |
| TRV-03 | Error y reintento | Con la API apagada o devolviendo error: mensaje + botón **Reintentar**; los datos falsos **no** aparecen |
| TRV-04 | Sin permiso | Con una cuenta sin el permiso: «No tenés permisos para ver … en la junta seleccionada» |
| TRV-05 | Doble envío | Pulsar dos veces «Guardar»/«Registrar» crea **un solo** registro; el botón queda bloqueado mientras guarda |
| TRV-06 | Error de formulario | Ante un error de validación el drawer **conserva** lo escrito y muestra la causa |
| TRV-07 | Teclado | Se llega a filtros, tabla, botones y drawers con Tab; **Esc** cierra el drawer; el foco no se pierde |
| TRV-08 | Lector de pantalla | Botones de solo icono tienen nombre accesible (texto oculto); los campos tienen etiqueta; los estados se anuncian |
| TRV-09 | Móvil | A ancho de teléfono no hay desbordes de la página; las tablas se desplazan dentro de su tarjeta |
| TRV-10 | Tema oscuro | Todos los textos (rojo de alerta, ámbar, verde) se leen con contraste suficiente |
| TRV-11 | Cambio de junta | Al cambiar de junta **no** quedan datos ni drawers de la anterior |
| TRV-12 | Recarga | F5 conserva lo persistido y vuelve a consultar la API |
| TRV-13 | Importes | Siempre con símbolo `L`, separador de miles y **dos decimales** (`L 1,520.00`); nunca `NaN` ni decimales de más |
| TRV-14 | Fechas | Formato `dd/mm/aaaa`; las horas, en la hora de Honduras (UTC−6) |
| TRV-15 | Menú lateral | Cada módulo se despliega en línea como lista; el módulo y la pantalla actuales se ven marcados |

## 6. Evidencia

Para cada criterio probado registrá: pasos, datos usados, resultado esperado y obtenido, y captura cuando aplique (RULES §9.2). Probá siempre el camino feliz **y** los negativos: sin permiso, datos inválidos, doble envío (RULES §9.3).
