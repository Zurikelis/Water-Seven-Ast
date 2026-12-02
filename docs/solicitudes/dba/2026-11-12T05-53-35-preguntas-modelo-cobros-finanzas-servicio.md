# Preguntas de modelo para Cobros, Finanzas y Servicio (diccionario del 6-nov-2026)
- Fecha y hora (ISO completo): 2026-11-12T05:53:35-06:00
- De (área / persona): Frontend
- Para (área): DBA
- Urgencia: media
- Estado: atendida
- Resolución: 2026-11-15 — reemplazada por dba/2026-11-15T13-06-45-solicitud-unica-dba.md (lo pendiente pasa a la sección A; las preguntas 2 a 9 quedaron resueltas en Backend, sección B).

> Frontend no pide DDL todavía: pide **decisiones**. Si alguna implica SQL, el DBA lo prepara y lo aplica (RULES §2.3, §7.5). Las solicitudes a Backend del mismo día dependen de estas respuestas.

## Qué se necesita (decisiones y, si aplica, SQL)

1. **Talonarios y Asistencias.** El frontend de Abonados/Conexiones tiene pestañas, datos y reglas de «Talonarios» y «Asistencias» (con multa por inasistencia), pero **ninguna de las 31 tablas** del diccionario las respalda. ¿Se agregan tablas, se modelan con las existentes (p. ej. multas vía `infracciones`) o se retiran del producto?
2. **Anulación de cargos.** `cargos` tiene `anulado_por`, `anulado_en`, `motivo_anulacion`, pero no existe `sp_anular_cargo`. ¿Se prepara un procedimiento (con regla para cargos que ya tienen pagos aplicados) o se permite `UPDATE` directo desde Backend con trigger de control?
3. **Tablas globales.** `categorias_financieras` y `mapeo_cargo_categoria` no tienen `junta_id`. Confirmar que son **globales** a propósito y que solo el superadmin las edita. Si cada junta necesita sus categorías, hace falta `junta_id` y FK compuestas.
4. **Foto de mantenimientos (`bytea`).** ¿Límite de tamaño recomendado y tipos permitidos? ¿Restricción o trigger de tamaño en BD?
5. **Vista previa de emisión masiva.** No hay función que cuente conexiones activas, ya emitidas y sin tarifa para un periodo. ¿Prefieres `fn_mensualidades_previa(p_junta, p_periodo)` o que Backend la calcule con consultas de solo lectura?
6. **Saldo del cargo.** El saldo no es columna. Para listar cargos con saldo sin consultas repetidas, ¿se crea `vw_cargos_saldo` (cargo + aplicado + saldo + estado) consistente con `fn_cargo_recalcular_estado`?
7. **Conciliación a fecha de corte.** `vw_resumen_trimestral` solo concilia por trimestre. Para «saldo calculado vs registrado» por cuenta en cualquier `fecha_corte`, ¿vista/función nueva o cálculo en Backend?
8. **Saldo de cuenta.** ¿Confirmas `saldo calculado = saldo_inicial + ingresos − egresos` con movimientos `registrado`? ¿Cambiar `saldo_inicial` con movimientos existentes debe bloquearse?
9. **Interrupciones.** La tabla no tiene `junta_id`, estado ni anulación. ¿Basta validar la junta por `calles → sectores`? ¿Se agrega una forma de anular sin borrar (historial, RULES §7.4)?

## Para qué (qué desbloquea)
Cierra el contrato de las solicitudes a Backend de Cobros, Finanzas y Servicio, y define si Abonados mantiene Talonarios/Asistencias.

## Impacto si se hace / riesgos
Cambios de esquema (puntos 1, 3, 6, 7, 9) tocan fixtures y pruebas del snapshot DBA (SPEC V10, V11, V25). Frontend y Backend no avanzan sobre supuestos.

## Impacto si no se hace
Backend implementaría con supuestos que luego el DBA podría invalidar; el frontend mantiene talonarios/asistencias sin respaldo en BD.

## Criterios de aceptación
Respuesta escrita por punto (decisión, SQL preparado o «sin cambios»). Cualquier SQL llega como archivo en esta carpeta para revisión.

## Referencias
Diccionario de datos 6-nov-2026 (tablas, `fn_*`, `sp_*`, `vw_*`); solicitudes a Backend 2026-11-12T05-53-30 a 05-53-34; SPEC V10, V11, V25; RULES §2.3, §7.
