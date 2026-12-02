# Documentación del Frontend para QA

> Escrita para el **equipo de QA**: qué hace cada pantalla nueva, cómo es su flujo, qué reglas aplica y cómo comprobarla.
> Las reglas de proceso están en [`RULES.md`](../../RULES.md) (§9 define los lineamientos de QA) y el historial en [`docs/BITACORA.md`](../../docs/BITACORA.md).

## Cómo leer esta documentación

1. Empezá por **[Cómo probar](qa/00-como-probar.md)**: levantar el entorno, qué es la «demostración» y cómo reportar un defecto.
2. Leé el documento del módulo que vas a probar. Cada uno trae el mapa de pantallas, el flujo paso a paso, las reglas de negocio, los criterios de aceptación y los casos negativos.
3. Probá los **[flujos entre módulos](qa/flujos-entre-modulos.md)**: son los recorridos reales de una persona usuaria, de punta a punta.
4. Consultá el **[glosario](qa/glosario.md)** si un término no te queda claro.

## Índice

| Documento | Qué contiene |
|---|---|
| [qa/00-como-probar.md](qa/00-como-probar.md) | Entorno local, cuentas, datos de demostración, fechas, plantilla de defecto y pruebas transversales |
| [qa/cobros.md](qa/cobros.md) | Cargos · Emisión masiva · Caja · Pagos por verificar · Morosos y suspensiones |
| [qa/finanzas.md](qa/finanzas.md) | Cuentas · Libro de movimientos · Saldos de corte · Categorías y mapeo · Informes |
| [qa/tarifas.md](qa/tarifas.md) | Tarifa aplicada por conexión |
| [qa/servicio.md](qa/servicio.md) | Interrupciones · Mantenimientos (y qué queda fuera: el Calendario ya existía) |
| [qa/flujos-entre-modulos.md](qa/flujos-entre-modulos.md) | Siete recorridos de punta a punta con los resultados esperados |
| [qa/glosario.md](qa/glosario.md) | Términos del dominio y de la interfaz |
| [qa/cobertura-diccionario.md](qa/cobertura-diccionario.md) | Qué parte del diccionario de datos cubre cada pantalla y qué falta |
| [qa/mejoras-de-flujo.md](qa/mejoras-de-flujo.md) | Propuestas para simplificar la experiencia y cómo sugerir otras |

## Estado de lo que vas a probar

- Las pantallas de **Cobros, Finanzas, Tarifa por conexión, Interrupciones y Mantenimientos** están construidas contra un **contrato acordado** con Backend (`docs/solicitudes/backend/`), pero **Backend todavía no publica esos endpoints**.
- Mientras tanto, y **solo en desarrollo**, las pantallas muestran **datos de demostración** (con una insignia visible). Son datos de ejemplo, coherentes entre módulos, que viven en la memoria del navegador.
- Por eso, lo que apruebes aquí es el **comportamiento de la interfaz y sus reglas**, no la persistencia en el servidor. «CI verde» no es «QA aprobado» ni «listo para desplegar» (RULES §9.6).
- Cuando Backend publique cada endpoint, la insignia desaparece de ese módulo sin cambiar la pantalla; entonces se repiten estas mismas pruebas contra datos reales (tarea **T32** de `SPEC.md`).

## Mantenimiento de estos documentos

Cada funcionalidad nueva o cambio de flujo actualiza el documento de su módulo, el de flujos si corresponde y la bitácora (RULES §10). Si encontrás una diferencia entre lo que dice un documento y lo que hace la pantalla, es un defecto de **documentación o de producto**: reportalo igual.
