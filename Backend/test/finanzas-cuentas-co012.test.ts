import { describe, expect, it } from 'vitest';
import { AppError } from '../src/errors/app-error.js';
import { FinanzasService, type FinanzasRepository } from '../src/modules/finanzas/finanzas.service.js';

/**
 * CO012 (028): fn_cuentas_bancarias_control rechaza cambiar el banco de una cuenta con conciliaciones.
 * Finanzas lo traduce a 409 seguro; cualquier otro error sigue como antes.
 */
const cuenta = { cuentaId: 15, juntaId: 1, tipo: 'corriente', banco: 'Banco A', numeroCuenta: '123', alias: null, activa: true };

function servicioQueFalla(error: unknown) {
  const repo = {
    findCuentaById: async () => cuenta,
    aliasDeCuentas: async () => [],
    actualizarCuenta: async () => { throw error; },
  } as unknown as FinanzasRepository;
  return new FinanzasService(repo);
}

describe('finanzas · editar cuenta con conciliaciones (CO012)', () => {
  it('CO012 del trigger → 409 CUENTA_BANCO_CON_CONCILIACIONES con mensaje propio', async () => {
    const sql = Object.assign(new Error('No se puede cambiar el banco de la cuenta 15: tiene 3 conciliaciones'), { code: 'CO012' });
    const error = await servicioQueFalla(sql).actualizarCuenta(1, 15, { banco: 'Banco B' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ code: 'CUENTA_BANCO_CON_CONCILIACIONES', statusCode: 409 });
    expect((error as AppError).message).not.toContain('cuenta 15');
  });

  it('otro error se relanza sin cambios', async () => {
    const otro = Object.assign(new Error('duplicate'), { code: '23505' });
    await expect(servicioQueFalla(otro).actualizarCuenta(1, 15, { alias: 'Nuevo' })).rejects.toBe(otro);
  });

  // PATCH con el trigger 028 real: conciliaciones-sql-integration.test.ts.
});
