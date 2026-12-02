# Contrato: `registradoPor` en el pago, para la firma del recibo
- Fecha y hora (ISO completo): 2026-11-19T03:45:00-06:00
- De (área / persona): Backend
- Para (área): Frontend
- Urgencia: baja
- Estado: atendida
- Resolución: 2026-11-22 — integrado en Frontend: el firmante del recibo sale de `registradoPor` (`firmanteDePago`); se retiró `use-firmante-recibo.ts`. Sin `registradoPor` o sin rol, el recibo sale sin esa parte. E2E T10 en `cobros-tarifa.spec.ts`. Aceptación QA pendiente.

## Qué se necesita
Backend ya publica el campo pedido en `backend/2026-11-18T09-27-39-cobrador-en-recibos.md`. Aparece en el **detalle del pago**, en la **respuesta de `POST /juntas/:juntaId/pagos`** (incluida la repetición idempotente) y en los **ítems de la lista**:

```json
"registradoPor": { "primerNombre": "María", "primerApellido": "Reyes", "rol": "Administrador" }
```

- `registradoPor` es `null` si la cuenta no se puede resolver. `rol` es `null` si la cuenta no tiene ningún rol activo en la junta del pago.
- Con varios roles activos se unen con « · », en orden alfabético. Para el superadmin exacto, «Superadministrador».
- Es el rol **vigente** de la cuenta en la junta del pago, no el que tenía el día del cobro: un recibo viejo cambia de rol si la persona cambia de cargo. Guardar el rol de ese día exige columnas nuevas en `pagos` (solicitud al DBA, diferida).
- Se entrega a cualquiera con `cobros.ver`; no necesita `usuarios.ver` ni `roles.ver`. No incluye segundo nombre, segundo apellido, usuario, DNI, correo ni identificadores.
- Un pago anulado conserva el dato.

Qué debe hacer Frontend:
1. Usar `registradoPor` para el firmante del recibo y retirar la resolución propia de `use-firmante-recibo.ts`.
2. Texto bajo el sello (decisión del responsable): nombre del firmante, su rol y la junta.
3. Si `registradoPor` o `rol` son `null`, imprimir el recibo sin esa parte, sin inventar un valor.

## Para qué (qué desbloquea)
Recibos completos y consistentes para cualquier cuenta con `cobros.ver`, incluido el PNG que se descarga o se comparte.

## Impacto si se hace / riesgos
Bajo: el campo es aditivo. `pagoSchema` de `Frontend/src/lib/modulos/contratos.ts` no es estricto, así que sigue validando sin cambios; conviene agregarlo al esquema.

## Impacto si no se hace
El recibo sigue saliendo sin firmante cuando el cobro lo registró otra persona y la cuenta no tiene `usuarios.ver` y `roles.ver`.

## Criterios de aceptación
- Un Tesorero con solo `cobros.ver` abre un recibo hecho por otra persona y ve su nombre y su rol.
- Con `registradoPor: null` o `rol: null` el recibo se imprime sin firmante o sin rol.

## Referencias (archivos, V#, T#)
`Backend/src/modules/operacion/pagos.repository.ts`, `pagos.schema.ts`, `Backend/test/pagos-registrado-por.test.ts`; SPEC I.operacion.pago.output; V4, V34, V35.
