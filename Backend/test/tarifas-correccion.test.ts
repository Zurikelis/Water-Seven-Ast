import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

let f: Fixture, ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => {
  await f.reset(); ids = await seedOperacion(f.db);
  await f.db.exec("CREATE OR REPLACE FUNCTION public.fn_hoy() RETURNS date LANGUAGE sql STABLE AS $$ SELECT date '2026-03-15' $$");
});
afterAll(async () => { await f.close(); });

const tarifaDe = async (tipo: number) => (await f.db.query<{ id: number }>('SELECT tarifa_id AS id FROM tarifas WHERE tipo_tarifa_id=$1', [tipo])).rows[0]!.id;
const fila = async (id: number) => (await f.db.query('SELECT monto_mensual::text AS monto,vigente_desde::text AS desde,vigente_hasta::text AS hasta,tipo_tarifa_id AS tipo FROM tarifas WHERE tarifa_id=$1', [id])).rows[0];
const auditorias = async (id: number) => (await f.db.query("SELECT 1 FROM bitacora WHERE accion='EDITAR_TARIFA' AND registro_id=$1", [String(id)])).rows.length;

/** Conexión General con la mensualidad de febrero 2026 emitida por la función DBA (guarda cargos.tarifa_id). */
async function conCargoEmitido(access: string) {
  const { conexionId } = await conexionActiva(f, access, ids);
  await adelantarAlta(f.db, conexionId);
  const cargo = (await f.db.query<{ id: number }>("SELECT public.fn_crear_mensualidad($1, DATE '2026-02-01', 2)::int AS id", [conexionId])).rows[0]!.id;
  expect(cargo).toBeGreaterThan(0);
  return { conexionId, cargo, tarifa: await tarifaDe(ids.generalId) };
}

it('sin cargos emitidos se pueden corregir monto, vigencia y tipo', async () => {
  const a = await f.token(), tarifa = await tarifaDe(ids.terceraEdadId);
  const body = (await f.req('PATCH', `/juntas/1/tarifas/${tarifa}`, a, { montoMensual: '80.00', vigenteDesde: '2026-01-02' })).json();
  expect(body).toMatchObject({ tarifaId: tarifa, montoMensual: 80, vigenteDesde: '2026-01-02' });
  expect(await auditorias(tarifa)).toBe(1);
});

it('con cargos emitidos rechaza monto, inicio de vigencia y tipo sin escribir ni auditar', async () => {
  const a = await f.token(), { tarifa } = await conCargoEmitido(a);
  const antes = await fila(tarifa);
  for (const body of [{ montoMensual: '175.00' }, { vigenteDesde: '2026-01-15' }, { tipoTarifaId: ids.terceraEdadId }]) {
    const reply = await f.req('PATCH', `/juntas/1/tarifas/${tarifa}`, a, body, 409);
    expect(reply.json().error.message).toMatch(/cargos emitidos/);
  }
  expect(await fila(tarifa)).toEqual(antes);
  expect(await auditorias(tarifa)).toBe(0);
});

it('con cargos emitidos solo permite cerrar la vigencia sin dejar cargos fuera', async () => {
  const a = await f.token(), { tarifa } = await conCargoEmitido(a);
  await f.req('PATCH', `/juntas/1/tarifas/${tarifa}`, a, { vigenteHasta: '2026-01-31' }, 409);
  expect((await f.req('PATCH', `/juntas/1/tarifas/${tarifa}`, a, { vigenteHasta: '2026-02-28' })).json().vigenteHasta).toBe('2026-02-28');
  expect((await f.req('PATCH', `/juntas/1/tarifas/${tarifa}`, a, { vigenteHasta: null })).json().vigenteHasta).toBeNull();
  // El formulario completo reenvía los valores sin cambios: no cuentan como corrección.
  const igual = { tipoTarifaId: ids.generalId, montoMensual: '150.00', vigenteDesde: '2026-01-01', vigenteHasta: '2026-12-31' };
  expect((await f.req('PATCH', `/juntas/1/tarifas/${tarifa}`, a, igual)).json().vigenteHasta).toBe('2026-12-31');
});

it('los cargos anulados no bloquean la corrección', async () => {
  const a = await f.token(), { cargo, tarifa } = await conCargoEmitido(a);
  await f.db.query("UPDATE cargos SET estado='anulado' WHERE cargo_id=$1", [cargo]);
  expect((await f.req('PATCH', `/juntas/1/tarifas/${tarifa}`, a, { montoMensual: '160.00' })).json().montoMensual).toBe(160);
});

it('la tarifa de otra junta sigue siendo 404 y sin permiso 403', async () => {
  const tarifa = await tarifaDe(ids.terceraEdadId);
  await f.req('PATCH', `/juntas/2/tarifas/${tarifa}`, await f.token('demo.root'), { montoMensual: '90.00' }, 404);
  await f.req('PATCH', `/juntas/1/tarifas/${tarifa}`, await f.token('demo.tesorero'), { montoMensual: '90.00' }, 403);
  expect((await fila(tarifa))!.monto).toBe('75.00');
});
