# Diccionario de datos

Documento del DBA que describe la base de datos del sistema: tablas, columnas, claves y reglas, vistas, funciones, procedimientos y triggers, agrupados por módulo.

| Campo | Valor |
|---|---|
| Archivo | [Diccionario-de-datos-v8.pdf](Diccionario-de-datos-v8.pdf) |
| Versión | v8 |
| Fecha | 23 de noviembre de 2026 |
| Rama descrita | development (Neon) |
| Alcance | 42 tablas y 397 columnas; vistas, funciones y triggers hasta el script 028 (conciliaciones) |
| Responsable | DBA. Backend y Frontend lo consultan, no lo editan |

## Cuándo usarlo y cuándo no

- **Sirve para:** entender qué guarda cada tabla, qué significa cada estado y qué regla de negocio aplica la base (por ejemplo, quién calcula el estado de un cargo o qué bloquea un trigger).
- **Referencia técnica:** si el diccionario y el código no coinciden, manda la referencia que se prueba: [`Backend/src/db/generated-development/`](../../Backend/src/db/generated-development/) y [`Backend/database/reference/development-behavior.sql`](../../Backend/database/reference/development-behavior.sql), regeneradas con `npm run db:pull`.
- **Entornos:** describe development. QA y producción pueden estar atrasados: al 23 de noviembre, 026–028 no estaban aplicados ahí.

## Diferencias conocidas en la v8 (para la v9)

1. **Introducción desactualizada:** la portada dice 23 de noviembre, 42 tablas y 397 columnas; la introducción todavía dice 19 de noviembre, 38 tablas y 353 columnas.
2. **Tipos faltantes (N/I) en el 028:** columnas devueltas de `fn_conciliacion_previa`, `fn_conciliacion_problemas` y `fn_cuentas_del_mes`; parámetros y retorno de `fn_conciliacion_cuentas_origen` y `fn_conciliacion_continuidad`; lenguaje de `fn_generar_conciliacion`; nombres de las restricciones de `conciliaciones_saldos_reales`.
3. **Caja sin banco:** `fn_conciliacion_previa` devuelve `banco = null` para una cuenta de tipo caja (las vistas de conciliación la rotulan «Caja»). No está documentado y provocó el bug B63.
4. **Numeración y ubicación:** 16.11 y 16.19 aparecen dos veces; `sp_pago_verificar` está en 15.13 y 15.20; `vw_invitaciones` está dentro de Funciones (14.13).
5. **Referencias a la v7:** algunas descripciones (por ejemplo `conciliaciones.cuenta_id` y 15.20) remiten a la versión anterior en lugar de describir el dato actual.

## Actualizar a una versión nueva

1. El DBA entrega el PDF nuevo.
2. Se agrega aquí como `Diccionario-de-datos-vN.pdf` y se retira el anterior (queda en el historial de git).
3. Se actualizan esta tabla, las diferencias conocidas y la entrada de la bitácora.
