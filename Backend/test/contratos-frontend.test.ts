import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { abonadoBody, conexionBody, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

// Carga el archivo original en ejecución sin ampliar rootDir ni el alcance del build Backend.
const contractUrl = new URL('../../Frontend/src/lib/modulos/contratos.ts', import.meta.url).href;
const schemas: Record<string, { parse: (value: unknown) => unknown }> = await import(contractUrl);
let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f?.close(); });

async function read(path: string, schema: string, access: string) {
  const response = (await f.req('GET', `/juntas/1${path}`, access)).json();
  expect(() => schemas[schema]!.parse(response), path).not.toThrow();
  return response;
}

it('las seis listas vacías cumplen los contratos originales de Frontend', async () => {
  const access = await f.token();
  for (const [path, schema] of [
    ['/cargos', 'cargosRespuestaSchema'], ['/pagos', 'pagosRespuestaSchema'],
    ['/pagos/por-verificar', 'pagosPorVerificarRespuestaSchema'],
    ['/mensualidades/previa?periodo=2026-01-01', 'previaRespuestaSchema'],
    ['/cobros/conexiones', 'conexionesCobroSchema'], ['/conexiones-tarifa', 'conexionesTarifaRespuestaSchema'],
  ]) {
    const result = await read(path!, schema!, access);
    expect(Array.isArray(result) ? result : result.items).toEqual([]);
  }
});

it('las nueve lecturas con cargos, aplicaciones y transferencia cumplen el contrato real', async () => {
  const access = await f.token();
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Tegucigalpa' }).format(new Date());
  const period = `${today.slice(0, 7)}-01`;
  const abonado = (await f.req('POST', '/juntas/1/abonados', access, abonadoBody(ids), 201)).json();
  const conexion = (await f.req('POST', '/juntas/1/conexiones', access, conexionBody(abonado.abonadoId, ids), 201)).json();
  await f.req('POST', `/juntas/1/conexiones/${conexion.conexionId}/activar`, access, {});
  await f.req('POST', '/juntas/1/mensualidades/generar', access, { periodo: period });
  // Finanzas aún no publica creación de cuentas. El catálogo auxiliar pertenece al fixture.
  await f.db.query('INSERT INTO cuentas_bancarias(junta_id,tipo,banco,numero_cuenta) VALUES($1,$2,$3,$4)', [1, 'corriente', 'Prueba', 'SINTETICA']);
  await f.req('POST', '/juntas/1/pagos', access, { conexionId: conexion.conexionId, monto: '25.00', metodo: 'transferencia', referenciaComprobante: 'PRUEBA', fecha: today }, 201);
  const cargos = await read(`/cargos?conexionId=${conexion.conexionId}&limit=1&offset=0`, 'cargosRespuestaSchema', access);
  expect(cargos.total).toBeGreaterThan(0);
  await read(`/cargos/${cargos.items[0].cargoId}`, 'cargoDetalleSchema', access);
  const pagos = await read('/pagos?metodo=transferencia&limit=1&offset=0', 'pagosRespuestaSchema', access);
  expect(pagos.total).toBe(1);
  await read(`/pagos/${pagos.items[0].pagoId}`, 'pagoDetalleSchema', access);
  const pendientes = await read('/pagos/por-verificar?limit=1&offset=0', 'pagosPorVerificarRespuestaSchema', access);
  expect(pendientes.total).toBe(1);
  expect(pendientes.resumen).toMatchObject({cantidad:1,total:'25.00'});
  expect((await read(`/mensualidades/previa?periodo=${period}&limit=1`, 'previaRespuestaSchema', access)).total).toBe(1);
  expect(await read('/cobros/conexiones?q=C-001&limit=1', 'conexionesCobroSchema', access)).toHaveLength(1);
  expect((await read('/conexiones-tarifa?q=C-001&limit=1', 'conexionesTarifaRespuestaSchema', access)).total).toBe(1);
  await read(`/conexiones-tarifa/${conexion.conexionId}`, 'conexionTarifaDetalleSchema', access);
  for (const [path, schema] of [
    ['/cargos?q=ausente&offset=99', 'cargosRespuestaSchema'], ['/pagos?q=ausente&offset=99', 'pagosRespuestaSchema'],
    ['/pagos/por-verificar?offset=99', 'pagosPorVerificarRespuestaSchema'],
    [`/mensualidades/previa?periodo=${period}&q=ausente&offset=99`, 'previaRespuestaSchema'],
    ['/conexiones-tarifa?q=ausente&offset=99', 'conexionesTarifaRespuestaSchema'], ['/cobros/conexiones?q=ausente', 'conexionesCobroSchema'],
  ]) {
    const result = await read(path!, schema!, access);
    expect(Array.isArray(result) ? result : result.items).toEqual([]);
  }
});
