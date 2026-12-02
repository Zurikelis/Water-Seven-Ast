import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import {
  bigIntTextoSchema, generarConciliacionSchema, queryDetalleConciliacionSchema,
  queryHistorialConciliacionesSchema, queryPreviaConciliacionSchema,
} from '../src/modules/conciliaciones/conciliaciones.schema.js';

// Una entrada inválida debe terminar en issues de Zod (400), nunca en una excepción (500).
function validar(schema: z.ZodType, valor: unknown) {
  let resultado: ReturnType<z.ZodType['safeParse']> | undefined;
  expect(() => { resultado = schema.safeParse(valor); }).not.toThrow();
  return resultado!;
}

function mensajes(schema: z.ZodType, valor: unknown) {
  const r = validar(schema, valor);
  expect(r.success).toBe(false);
  return r.error!.issues.map(i => i.message);
}

const cuerpo = {
  desde: '2026-10-01',
  hasta: '2026-10-31',
  origen: { tipo: 'cuenta', cuentaId: 15 },
  saldosReales: [{ cuentaId: 15, saldoReal: '1234.50', nota: null }],
};

describe('bigIntTextoSchema', () => {
  it.each(['1', '15', '9007199254740993', '9223372036854775807'])('acepta %s sin pasar por Number', v => {
    expect(validar(bigIntTextoSchema, v)).toMatchObject({ success: true, data: v });
  });

  it.each(['abc', '1.5', '12abc', '1e3'])('rechaza %j con el mensaje de formato, sin lanzar', v => {
    expect(mensajes(bigIntTextoSchema, v)).toContain('Identificador bigint en texto');
  });

  it.each(['', '0', '-1', '015', ' 12'])('rechaza %j', v => {
    expect(mensajes(bigIntTextoSchema, v).length).toBeGreaterThan(0);
  });

  it('rechaza el máximo + 1 con el mensaje de rango', () => {
    expect(mensajes(bigIntTextoSchema, '9223372036854775808')).toEqual(['Identificador fuera del rango bigint']);
  });

  it.each([15, 15n, null, true])('rechaza %s cuando no es una cadena', v => {
    expect(validar(bigIntTextoSchema, v).success).toBe(false);
  });

  it('reemplazaId inválido en el cuerpo del POST se rechaza sin lanzar', () => {
    expect(mensajes(generarConciliacionSchema, { ...cuerpo, reemplazaId: 'abc' })).toContain('Identificador bigint en texto');
    expect(validar(generarConciliacionSchema, { ...cuerpo, reemplazaId: '42' }).success).toBe(true);
    expect(validar(generarConciliacionSchema, { ...cuerpo, reemplazaId: null }).success).toBe(true);
  });
});

describe('B29: cuentaId estricto en cuerpos y con coerción en querystring', () => {
  it.each(['15', true])('el cuerpo rechaza origen.cuentaId %j', v => {
    expect(validar(generarConciliacionSchema, { ...cuerpo, origen: { tipo: 'cuenta', cuentaId: v } }).success).toBe(false);
  });

  it.each(['15', true])('el cuerpo rechaza saldosReales[].cuentaId %j', v => {
    expect(validar(generarConciliacionSchema, { ...cuerpo, saldosReales: [{ cuentaId: v, saldoReal: '1.00' }] }).success).toBe(false);
  });

  it('el cuerpo acepta cuentaId numérico', () => {
    expect(validar(generarConciliacionSchema, cuerpo).success).toBe(true);
  });

  it('las querystrings aceptan cuentaId "15" y lo convierten a número', () => {
    expect(validar(queryHistorialConciliacionesSchema, { cuentaId: '15' })).toMatchObject({ success: true, data: { cuentaId: 15 } });
    expect(validar(queryDetalleConciliacionSchema, { cuentaId: '15' })).toMatchObject({ success: true, data: { cuentaId: 15 } });
    expect(validar(queryPreviaConciliacionSchema, { desde: '2026-10-01', hasta: '2026-10-31', tipoOrigen: 'cuenta', cuentaId: '15' }))
      .toMatchObject({ success: true, data: { cuentaId: 15 } });
  });

  it('las querystrings rechazan cuentaId no numérico', () => {
    expect(validar(queryHistorialConciliacionesSchema, { cuentaId: 'abc' }).success).toBe(false);
  });
});

describe('paginación', () => {
  it('historial: limit 1–100 con 20 por defecto, offset ≥ 0 con 0 por defecto', () => {
    expect(validar(queryHistorialConciliacionesSchema, {})).toMatchObject({ success: true, data: { limit: 20, offset: 0 } });
    expect(validar(queryHistorialConciliacionesSchema, { limit: '1' }).success).toBe(true);
    expect(validar(queryHistorialConciliacionesSchema, { limit: '100' }).success).toBe(true);
    for (const limit of ['0', '101', 'abc']) expect(validar(queryHistorialConciliacionesSchema, { limit }).success).toBe(false);
    expect(validar(queryHistorialConciliacionesSchema, { offset: '-1' }).success).toBe(false);
  });

  it('detalle: limit 1–500 con 100 por defecto, offset ≥ 0 con 0 por defecto', () => {
    expect(validar(queryDetalleConciliacionSchema, {})).toMatchObject({ success: true, data: { limit: 100, offset: 0 } });
    expect(validar(queryDetalleConciliacionSchema, { limit: '500' }).success).toBe(true);
    for (const limit of ['0', '501']) expect(validar(queryDetalleConciliacionSchema, { limit }).success).toBe(false);
    expect(validar(queryDetalleConciliacionSchema, { offset: '-1' }).success).toBe(false);
  });
});
