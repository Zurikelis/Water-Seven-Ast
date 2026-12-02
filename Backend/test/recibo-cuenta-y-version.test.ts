import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

// Datos del recibo: cuenta donde entró el cobro (sin número completo) y versión del sistema en /health.
let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f.close(); });

async function conDeuda(admin: string) {
  const { conexionId } = await conexionActiva(f, admin, ids);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2026-01-01' });
  return conexionId;
}

it('el pago trae la cuenta (tipo, alias, banco y últimos 4 dígitos) y nunca el número completo', async () => {
  const admin = await f.token();
  const conexionId = await conDeuda(admin);
  await f.db.exec("INSERT INTO public.cuentas_bancarias(junta_id,tipo,banco,numero_cuenta,alias) VALUES(1,'corriente','Banco Atlántida','1234567890123','Operativa')");
  const cuentaId = (await f.db.query<{ id: number }>("SELECT cuenta_id AS id FROM public.cuentas_bancarias WHERE alias='Operativa'")).rows[0]!.id;
  const pago = (await f.req('POST', '/juntas/1/pagos', admin, { conexionId, monto: '40.00', metodo: 'transferencia', referenciaComprobante: 'REF-1', cuentaId }, 201)).json();
  const esperado = { tipo: 'corriente', alias: 'Operativa', banco: 'Banco Atlántida', numeroEnmascarado: '•••• 0123' };
  expect(pago.cuenta).toEqual(esperado);
  expect((await f.req('GET', `/juntas/1/pagos/${pago.pagoId}`, admin)).json().cuenta).toEqual(esperado);
  const lista = (await f.req('GET', '/juntas/1/pagos', admin)).json().items as { pagoId: number; cuenta: unknown }[];
  expect(lista.find((p) => p.pagoId === pago.pagoId)?.cuenta).toEqual(esperado);
  expect(JSON.stringify(pago)).not.toContain('1234567890123');
});

it('una cuenta de caja no tiene banco ni número, y un pago sin cuenta devuelve cuenta null', async () => {
  const admin = await f.token();
  const conexionId = await conDeuda(admin);
  const caja = (await f.db.query<{ id: number }>("SELECT cuenta_id AS id FROM public.cuentas_bancarias WHERE tipo='caja' AND junta_id=1")).rows[0]!.id;
  const enCaja = (await f.req('POST', '/juntas/1/pagos', admin, { conexionId, monto: '10.00', metodo: 'efectivo', cuentaId: caja }, 201)).json();
  expect(enCaja.cuenta).toEqual({ tipo: 'caja', alias: 'Caja', banco: null, numeroEnmascarado: null });
  await f.db.exec('UPDATE public.pagos SET cuenta_id=NULL');
  expect((await f.req('GET', `/juntas/1/pagos/${enCaja.pagoId}`, admin)).json().cuenta).toBeNull();
});

it('/health informa la versión de package.json y el commit sin tocar la base de datos', async () => {
  const esperada = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;
  const r = await f.app.inject('/health');
  expect(r.statusCode).toBe(200);
  expect(r.json()).toEqual({ status: 'ok', version: esperada, commit: expect.toSatisfy((c: unknown) => c === null || (typeof c === 'string' && c.length <= 7)) });
  expect(esperada).toMatch(/^\d+\.\d+\.\d+$/);
});
