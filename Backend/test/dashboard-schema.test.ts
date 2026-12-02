import { expect, it } from 'vitest';
import { dashboardQuery, dashboardResponse } from '../src/modules/dashboard/dashboard.schema.js';

it('dashboardQuery: mes opcional AAAA-MM estricto', () => {
  expect(dashboardQuery.parse({})).toEqual({});
  expect(dashboardQuery.parse({ mes: '2026-11' })).toEqual({ mes: '2026-11' });
  for (const mes of ['2026-13', '2026-00', '2026-1', '26-11', '2026-11-01', '']) expect(dashboardQuery.safeParse({ mes }).success, mes).toBe(false);
  expect(dashboardQuery.safeParse({ otro: 1 }).success).toBe(false);
});

it('dashboardResponse: dinero con dos decimales y marca en código', () => {
  const ok = {
    mes: '2026-11', indicadores: { abonados: 3, conexionesMorosas: 1, debenSuspenderse: 0, deudaMensualidades: '100.00' },
    pagosPorDia: [{ fecha: '2026-11-02', total: '110.00' }],
    morosos: [{ conexionId: 1, conexion: 'A-1', abonado: 'Ana', calle: null, estado: 'activa', meses: 1, deuda: '100.00', marca: null }],
  };
  expect(dashboardResponse.safeParse(ok).success).toBe(true);
  expect(dashboardResponse.safeParse({ ...ok, indicadores: { ...ok.indicadores, deudaMensualidades: 100 } }).success).toBe(false);
  expect(dashboardResponse.safeParse({ ...ok, morosos: [{ ...ok.morosos[0], marca: 'Debe suspenderse' }] }).success).toBe(false);
});
