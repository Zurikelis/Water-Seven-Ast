import { expect, it } from 'vitest';
import { z } from 'zod';
import { positiveMoney, isoDate, idSchema, nullableText, optionalText, pageFields } from '../src/modules/operacion/operacion.schema.js';

it('dinero positivo conserva texto decimal exacto y rechaza números, cero y formatos inválidos', () => {
  for (const [input, output] of [['1', '1.00'], ['0001.2', '1.20'], ['0.01', '0.01'], ['9999999999.99', '9999999999.99']]) {
    expect(positiveMoney.parse(input)).toBe(output);
  }
  for (const input of [1, 0.01, '0', '0.00', '000.0', '-1.00', '1.001', '1e2', '10000000000.00', '', null]) {
    expect(positiveMoney.safeParse(input).success, String(input)).toBe(false);
  }
});
it('fechas civiles siguen como texto y rechazan días inexistentes', () => {
  expect(isoDate.parse('2028-02-29')).toBe('2028-02-29');
  for (const input of ['2026-02-29', '2026-02-30', '2026-01-01T00:00:00Z']) expect(isoDate.safeParse(input).success).toBe(false);
});
it('paginación e identificadores conservan límites y texto opcional se valida', () => {
  const page = z.strictObject(pageFields);
  expect(page.parse({})).toEqual({ limit: 25, offset: 0 });
  expect(page.parse({ limit: '100', offset: '1000000' })).toEqual({ limit: 100, offset: 1000000 });
  for (const input of [{ limit: 0 }, { limit: 101 }, { offset: -1 }, { offset: 1000001 }, { offset: 'x' }, { extra: 1 }]) expect(page.safeParse(input).success).toBe(false);
  expect(idSchema.parse(2147483647)).toBe(2147483647);
  for (const input of [0, -1, 1.1, 2147483648, '1']) expect(idSchema.safeParse(input).success).toBe(false);
  expect(nullableText.parse(null)).toBeNull();
  expect(optionalText(4).parse(' Ana ')).toBe('Ana');
  expect(optionalText(4).parse(undefined)).toBeUndefined();
  expect(optionalText(4).parse(null)).toBeNull();
  for (const input of ['', '  ', '12345']) expect(optionalText(4).safeParse(input).success).toBe(false);
});