import { expect, it } from 'vitest';
import { finDeMesAnterior } from '../src/modules/finanzas/finanzas.service.js';

it('finDeMesAnterior devuelve el último día del mes anterior a la fecha civil indicada', () => {
  expect(finDeMesAnterior('2026-11-15')).toBe('2026-10-31');
  expect(finDeMesAnterior('2026-11-30')).toBe('2026-10-31');
  expect(finDeMesAnterior('2026-12-01')).toBe('2026-11-30');
  expect(finDeMesAnterior('2026-01-10')).toBe('2025-12-31');
  expect(finDeMesAnterior('2024-03-05')).toBe('2024-02-29');
});
