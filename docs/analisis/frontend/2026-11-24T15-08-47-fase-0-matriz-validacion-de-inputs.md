# Fase 0 — Matriz de validación de inputs (Frontend ↔ Backend ↔ DBA)

- Fecha y hora (ISO completo): 2026-11-24T15:08:47-06:00
- Área: Frontend (lectura solamente; sin cambios de código en esta fase)
- Pidió: responsable del proyecto («valida todos los inputs contra las reglas del DBA, plan por fases»)
- Estado: **preliminar**. Marca «verificado» lo comprobado leyendo el código; «por confirmar» lo que falta comprobar campo por campo.

## 1. Alcance medido

| Dato | Cifra |
|---|---|
| Archivos del Frontend con campos de entrada (sin `components/ui`) | 66 |
| Campos de texto/número escaneados (sin reportes ni landing) | 94 |
| CHECK en el esquema del DBA | 102 (22 tablas) |
| Pantallas de Servicio (interrupciones, mantenimientos) en el Frontend | **0** — la Fase 7 queda solo en Reclamos |

## 2. Reglas del DBA que gobiernan los formularios (verificado contra `schema.ts`)

| Tabla / formulario | Longitudes (`varchar`) | Restricciones |
|---|---|---|
| usuarios (cuentas) | usuario 50, correo 120, nombres/apellidos 150, dni 13 | DNI `^[0-9]{13}$` |
| abonados | dni 15, teléfono 20, correo 120 (NOT NULL), nombres/apellidos 150 | DNI `^[0-9]{13}$` |
| conexiones | código 10, dirección 200, bloque 30, número de casa 20, observaciones 300 | `fecha_alta ≥ fecha_solicitud`; activa/suspendida exigen `fecha_alta` |
| sectores / calles | nombre 80 | única por junta / por sector (exacta; la normalizada está solicitada al DBA) |
| tipos_tarifa | código 30, nombre 60, descripción 200 | una combinación activa por junta |
| tarifas | motivo de cancelación 200; `monto_mensual numeric(12,2)` | `monto > 0`; `vigente_hasta ≥ vigente_desde` |
| juntas (configuración) | nombre 150, dirección 250, personería 100, teléfono 20, correo 120; costos `numeric(12,2)` | `costo_* ≥ 0`; día de vencimiento 1–28; meses de suspensión > 0; edad tercera edad 50–90; ciclo 1–30 días; etiqueta `calle`/`bloque` |
| cargos | descripción 200, motivo de anulación 200; `monto numeric(12,2)` | `monto > 0`; vencimiento ≥ emisión; periodo día 1 y solo mensualidad |
| pagos | recibo 30, referencia 60, descripción 200, serie 10, motivo 200; `total numeric(12,2)` | `total > 0`; método ≠ efectivo exige referencia; anulado exige motivo |
| movimientos | descripción 250 (NOT NULL), comprobante 60, motivo 200; `monto numeric(12,2)` | `monto > 0` |
| cuentas_bancarias | banco 80, número 30, alias 60; `saldo_inicial numeric(14,2)` | tipo `caja` sin banco/número; resto exige ambos; cierre ≥ apertura |
| saldos_bancarios | `saldo numeric(14,2)` | puede ser negativo |
| categorias_financieras | nombre 80 | tipo ingreso/egreso |
| reclamos | descripción 500, respuesta 500, tipo 500 | categoría reclamo/solicitud/consulta; resuelto exige respuesta |
| suspensiones | motivo 200 | reconexión ≥ suspensión |
| invitaciones | correo 120, mensaje 300 | correo en minúsculas y con formato; envíos 1–6 |
| solicitudes_registro_junta | junta 150, dirección 250, teléfono 20, correo 120, nombres 150, motivo de rechazo 200 | campos obligatorios no vacíos tras recortar |
| roles | código 30, nombre 60, descripción 200 | — |

## 3. Estado actual del Frontend (verificado en lectura)

**Bien alineado:** los `maxLength` de abonados, conexiones, sectores, calles, tipos de tarifa, cuentas, gasto, categoría, rol, invitaciones, cobro (referencia 60, descripción 200), motivos de 200, reclamo (500) y login coinciden con el DBA. Abonados valida con un contrato Zod propio. Configuración valida meses (1–32767) y día (1–28). El cobro exige referencia si el método no es efectivo y monto > 0.

**Hallazgo estructural (justifica la Fase 1):** la validación de dinero está **duplicada y es distinta** en al menos seis sitios:

| Archivo | Regla de dinero |
|---|---|
| `catalogo-drawers.tsx` (`aNumero`) | hasta 10 enteros, acepta coma |
| `pages/configuracion.tsx` (`DINERO`) | hasta 10 enteros, solo punto |
| `finanzas/saldo-categoria-drawers.tsx` | hasta 11 enteros, admite negativo |
| `pago-drawer.tsx` (Zod) | `^\d{1,10}\.\d{2}$` (exige dos decimales) |
| cobro, gasto, cuenta (`saldo-inicial`) | cada uno con su propio chequeo |
| `lib/modulos/*` y reportes | otras variantes |

No hay un único validador de DNI, correo ni teléfono compartido.

**18 campos de texto sin `maxLength`** (la mayoría son montos y búsquedas; ver §5).

## 4. Brechas detectadas (preliminar)

### 4.1 Del carril Frontend (las corrijo yo)
1. Dinero con reglas distintas en cada pantalla (ver §3) → un solo validador con el tope de cada columna (`numeric(12,2)` = 10 enteros; `numeric(14,2)` = 12).
2. Campos de monto sin `maxLength` ni límite de enteros uniforme (cobro, efectivo recibido, gasto, saldo, saldo inicial, costos de configuración).
3. Configuración de la junta: **por confirmar** si las pantallas validan edad de tercera edad 50–90, ciclo 1–30 y costos ≥ 0 con mensaje propio.
4. Teléfono: ninguna regla de formato compartida (solo `maxLength` 20). **Por decidir** qué formato aceptar (sin el «+», decisión D5 ya tomada para mostrarlo).
5. Correo: el DBA de abonados exige NOT NULL y minúsculas en invitaciones; **por confirmar** que todos los formularios recortan y pasan a minúsculas antes de enviar.
6. Mensajes: **por confirmar** que cada error aparece junto al campo con foco (patrón ya usado en cuentas y catálogos).

### 4.2 Brechas del Backend: probadas el 2026-11-24, ninguna es un defecto
Sonda temporal en PGlite (ya borrada) contra la API:
1. **Desborde de dinero** (movimiento `99999999999999.99` y de 11 enteros, saldo inicial y saldo de corte de 17 enteros): responde **400**, no 500, con el mensaje genérico «Los valores no cumplen las restricciones del registro». Mejora menor posible (carril Backend): indicar el campo en `details.campo`. El Frontend ya impide escribirlos (tope de enteros por columna).
2. **Correo vacío de la junta:** `PATCH /juntas/1 {correo:""}` responde 200 y guarda `null`. Correcto.

### 4.3 Posibles brechas del DBA (a confirmar)
1. Teléfono sin formato (solo longitud 20) en abonados, juntas y solicitudes.
2. `movimientos`/`pagos` sin tope por encima de la precisión: lo cubre `numeric`, no hay CHECK de negocio (p. ej. monto máximo razonable). **Decisión del responsable**, no defecto.

## 5. Campos sin `maxLength` (los 18 del escaneo)
`abonado-drawers` (buscadores `cx-buscar`, `cx-abonado`), `catalogo-drawers` (`confirmar-palabra`), `cobro-drawer` (`monto-pago`, `efectivo-recibido`), `cuenta-drawer` (`saldo-inicial`), `gasto-drawer` (`monto-gasto`), `saldo-categoria-drawers` (`monto-saldo`), `junta-drawer` (`config-moneda` y los campos de configuración generados), `reclamo-drawers` (`rec-conexion`, `rec-respuesta-conservada`), `conciliacion-nueva` (`conc-confirmar`), `configuracion` (`config-moneda`, `config-costoReconexion`, `config-costoPegue`), `mi-perfil` (`usuario`, **debería ser 50**).

## 6. Lo que falta de la Fase 0 (no se hizo todavía)
- Leer los ~40 formularios restantes campo por campo (identidad, registro, junta, cobros, conciliación, reclamos, filtros) y completar la columna «Frontend hoy».
- Probar contra el Backend en PGlite los casos del §4.2 (desborde de dinero, correo vacío) para convertir «por probar» en hecho.
- Redactar las solicitudes a Backend/DBA que resulten confirmadas (en `docs/solicitudes/<area>/`), con el índice actualizado.

## 7. Decisiones que necesita del responsable
1. Formato aceptado de teléfono (¿solo dígitos de 8 en Honduras, con o sin guion?).
2. Tope de monto razonable por operación (más allá del límite técnico de la columna).
3. Categorías financieras y destino contable: hoy los edita **solo el superadmin**, que ya no entra a Finanzas. Sin cambio, nadie puede crearlas desde la interfaz. Las dos pruebas E2E quedaron en `fixme` por esto.
