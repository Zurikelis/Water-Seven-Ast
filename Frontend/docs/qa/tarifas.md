<!-- Actualización 2026-11-16: integración API. Códigos/importes de ejemplos requieren preparación local; no existe demostración en memoria ni reinicio por F5. -->
# Módulo Tarifas · Tarifa aplicada por conexión

Muestra **qué tarifa paga cada conexión y por qué**, y permite fijar una **excepción** autorizada para una conexión concreta. Las tarifas en sí (tipos y montos) **no** se editan aquí: se administran en **Administración → Catálogos** (pestañas «Tipos de tarifa» y «Tarifas»), que ya existía.

> Los datos describen escenarios locales de prueba del **12-nov-2026** (ver [Cómo probar §3](00-como-probar.md#3-los-datos-dependen-de-la-fecha)).

## Mapa de pantallas

| Pantalla | Ruta | Permisos | Para qué sirve | Diccionario de datos |
|---|---|---|---|---|
| **Tarifa por conexión** | `/tarifas/conexiones` | `catalogos.ver` · excepción: `catalogos.editar` | Ver la tarifa y el monto de cada conexión, y su proyección mensual | `vw_conexiones_tarifa`, `fn_tarifa_conexion`, `conexiones.tipo_tarifa_id` |

**Quién lo usa:** el administrador y el tesorero.

## Cómo se decide la tarifa de una conexión

1. Si la conexión tiene una **excepción**, se usa esa tarifa.
2. Si no, depende de dos cosas: si la persona abonada es de **tercera edad** (la edad la fija cada junta; 60 por defecto, calculada con la fecha de nacimiento) y si la propiedad tiene **cisterna**. Cada combinación tiene su tipo de tarifa (General, Tercera edad, Cisterna, Cisterna tercera edad).
3. El monto es el de la **tarifa vigente hoy** de ese tipo.

## Flujo

1. Entrás por **Tarifas → Tarifa por conexión**. Cuatro indicadores: conexiones facturables, **proyección mensual**, conexiones con excepción y cuántas son de tercera edad / con cisterna.
2. Filtrás por texto (código o abonado), **tarifa**, **excepción**, **perfil** (tercera edad o cisterna) y **sector**.
3. La tabla muestra código, abonado, nacimiento, edad, perfil, tarifa (con la etiqueta «Excepción» cuando corresponde) y monto.
4. El panel **Resumen tarifario** reparte la proyección mensual por tarifa, con su barra de proporción.
5. El ojo abre el **detalle**: tarifa que aplica, monto, origen (excepción o tarifa del abonado), vigencia, edad y cisterna.
6. Con permiso, el selector **Excepción de tarifa** permite elegir un tipo de tarifa o «Sin excepción». **Guardar tarifa** se habilita solo si cambia algo.

## Reglas

- La **proyección** y el resumen cuentan solo conexiones **activas** (las que se facturan) y **no cambian** al filtrar.
- Una excepción afecta **solo a esa conexión** y a las **mensualidades que se emitan después**; no reescribe cargos ya emitidos.
- La excepción debe ser un tipo de tarifa **activo** de la junta. Si la combinación no tiene tarifa vigente, el sistema la rechaza.
- Una conexión sin tarifa vigente se marca **«Sin tarifa»** y no se puede emitir (aparece en Emisión masiva).

## Escenario local a preparar

8 conexiones, **5 facturables**, proyección **L 540.00**:

| Tarifa | Conexiones activas | Monto c/u | Total |
|---|---|---|---|
| Tercera edad | 2 (A0001, A0052) | L 85.00 | L 170.00 |
| General | 2 (A0009 y **A0063 por excepción**) | L 110.00 | L 220.00 |
| Cisterna | 1 (A0071) | L 150.00 | L 150.00 |

Con excepción: **1** (A0063, con cisterna pero tarifa General). Tercera edad · Cisterna: **2 · 2**.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| TAR-CON-01 | Los indicadores y el panel coinciden con la tabla de arriba; la suma de «por tarifa» = L 540.00 |
| TAR-CON-02 | Filtrar «Excepción: con excepción» deja solo a A0063; «sin excepción» deja las otras 7 |
| TAR-CON-03 | El filtro «Perfil: tercera edad» deja a A0001, A0021 y A0052 (los indicadores cuentan solo las activas: 2) |
| TAR-CON-04 | «Sector» filtra por el sector de la conexión; «Limpiar» restablece todo |
| TAR-CON-05 | El detalle de A0063 dice «Excepción de la conexión» y el de A0001 «Tarifa del abonado» |
| TAR-CON-06 | Aplicar a **A0009** la excepción «Cisterna»: pasa a L 150.00, aparece la etiqueta «Excepción» y la proyección sube a **L 580.00** |
| TAR-CON-07 | Después de TAR-CON-06, en Cobros → Emisión masiva el estimado de diciembre es **L 580.00** |
| TAR-CON-08 | «Sin excepción» devuelve A0009 a L 110.00 y la proyección a L 540.00 |
| TAR-CON-09 | «Guardar tarifa» está deshabilitado mientras no se cambia la selección |
| TAR-CON-10 | Sin `catalogos.editar` el selector está deshabilitado y el texto explica que solo se consulta |

## Casos negativos

- Una conexión de otra junta no aparece ni se puede editar.
- Cancelar el drawer no cambia nada.
- (Con backend real) una combinación sin tarifa activa devuelve un error legible y el drawer **conserva** la selección.
