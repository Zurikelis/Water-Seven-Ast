import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';
import { seedConexion } from './cobros-fixture.js';

// Valida HTTP con los esquemas originales que ejecutan las pantallas, sin duplicarlos.
const schemas: Record<string, { parse: (value: unknown) => unknown }> = await import(new URL('../../Frontend/src/lib/modulos/contratos.ts', import.meta.url).href);
let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f?.close(); });

async function read(path: string, schema: string, access: string) {
  const result = (await f.req('GET', `/juntas/1${path}`, access)).json();
  expect(() => schemas[schema]!.parse(result), path).not.toThrow();
  return result;
}

it('Finanzas: altas, edición, filtros, detalle y cuatro informes cumplen el contrato Frontend', async () => {
  const a = await f.token('demo.root');
  const cuenta = (await f.req('POST', '/juntas/1/cuentas-bancarias', a, { tipo: 'caja', alias: 'Caja contrato', saldoInicial: '100.00' }, 201)).json();
  expect(() => schemas.cuentaSchema!.parse(cuenta)).not.toThrow();
  const categoria = (await f.req('POST', '/juntas/1/categorias-financieras', a, { nombre: 'Reparaciones contrato', tipo: 'egreso' }, 201)).json();
  expect(() => schemas.categoriaSchema!.parse(categoria)).not.toThrow();
  const gasto = (await f.req('POST', '/juntas/1/movimientos', a, { cuentaId: cuenta.cuentaId, categoriaId: categoria.categoriaId, fecha: '2026-01-10', monto: '12.50', descripcion: 'Reparación contrato' }, 201)).json();
  expect(() => schemas.movimientoSchema!.parse(gasto)).not.toThrow();
  const saldo = (await f.req('POST', '/juntas/1/saldos-bancarios', a, { cuentaId: cuenta.cuentaId, fechaCorte: '2026-01-31', saldo: '87.50' }, 201)).json();
  expect(() => schemas.saldoBancarioSchema!.parse(saldo)).not.toThrow();
  for (const [path, schema] of [
    ['/cuentas-bancarias?estado=activo', 'cuentasRespuestaSchema'], ['/categorias-financieras?tipo=egreso&estado=activo', 'categoriasRespuestaSchema'],
    ['/mapeo-cargo-categoria', 'mapeoRespuestaSchema'], ['/movimientos?tipo=egreso&q=contrato&limit=1', 'movimientosRespuestaSchema'],
    [`/movimientos/${gasto.movimientoId}`, 'movimientoSchema'], ['/saldos-bancarios/conciliacion?fechaCorte=2026-01-31', 'conciliacionRespuestaSchema'],
    ['/informes/resumen-mensual?desde=2026-01-01&hasta=2026-12-31', 'resumenesMensualesSchema'],
    ['/informes/resumen-trimestral?anio=2026', 'resumenesTrimestralesSchema'],
    ['/informes/gastos-por-categoria?desde=2026-01-01&hasta=2026-12-31', 'gastosCategoriaRespuestaSchema'],
    ['/informes/recaudacion-por-concepto?desde=2026-01-01&hasta=2026-12-31', 'recaudacionRespuestaSchema'],
  ]) await read(path!, schema!, a);
  const filtrado = await read('/movimientos?q=contrato', 'movimientosRespuestaSchema', a);
  expect(filtrado).toMatchObject({ total: 1, resumen: { egresos: '12.50', neto: '-12.50' } });
  const saldos = (await f.req('GET', '/juntas/1/saldos-bancarios', a)).json();
  expect(saldos).toHaveLength(1);
  expect(() => schemas.saldoBancarioSchema!.parse(saldos[0])).not.toThrow();
  await f.req('POST', `/juntas/1/movimientos/${gasto.movimientoId}/anulacion`, a, { motivo: 'Corrección contrato' });
  expect(await read(`/movimientos/${gasto.movimientoId}`, 'movimientoSchema', a)).toMatchObject({ estado: 'anulado', anulado: { motivo: 'Corrección contrato' } });
});

it('Servicio: listas, altas, edición y detalle cumplen esquemas con nulos e instantes zonificados', async () => {
  const a = await f.token();
  const calle = (await f.req('POST', '/juntas/1/calles', a, { sectorId: ids.sectorId, nombre: 'Calle contrato' }, 201)).json();
  const interrupcion = (await f.req('POST', '/juntas/1/interrupciones', a, { calleId: calle.calleId, motivo: 'Interrupción contrato', fechaInicio: '2026-01-10T08:00:00-06:00' }, 201)).json();
  expect(() => schemas.interrupcionSchema!.parse(interrupcion)).not.toThrow();
  const mantenimiento = (await f.req('POST', '/juntas/1/mantenimientos', a, { titulo: 'Mantenimiento contrato', tipo: 'preventivo', sectorId: ids.sectorId, costo: '25.50' }, 201)).json();
  expect(() => schemas.mantenimientoSchema!.parse(mantenimiento)).not.toThrow();
  expect(await read('/interrupciones?q=contrato&estado=abierta&limit=1', 'interrupcionesRespuestaSchema', a)).toMatchObject({ total: 1 });
  expect(await read('/mantenimientos?q=contrato&tipo=preventivo&limit=1', 'mantenimientosRespuestaSchema', a)).toMatchObject({ total: 1 });
  await read(`/mantenimientos/${mantenimiento.mantenimientoId}`, 'mantenimientoSchema', a);
  const actualizado = (await f.req('PATCH', `/juntas/1/mantenimientos/${mantenimiento.mantenimientoId}`, a, { estado: 'en_proceso' })).json();
  expect(() => schemas.mantenimientoSchema!.parse(actualizado)).not.toThrow();
  const cerrada = (await f.req('PATCH', `/juntas/1/interrupciones/${interrupcion.interrupcionId}`, a, { fechaFin: '2026-01-10T10:00:00-06:00' })).json();
  expect(() => schemas.interrupcionSchema!.parse(cerrada)).not.toThrow();
});

it('Morosos y suspensiones: lista filtrada, historial y reconexión se leen con contratos Frontend', async () => {
  const a = await f.token();
  const { conexionId } = await seedConexion(f.db as Parameters<typeof seedConexion>[0], { juntaId: 1, codigo: 'MORA-1', mesesVencidos: 3 });
  const lista = await read('/morosos?q=MORA-1&limit=100', 'morososRespuestaSchema', a);
  expect(lista).toMatchObject({ total: 1, items: [{ codigo: 'MORA-1', candidataSuspension: true }] });
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/suspension`, a, {});
  expect(await read(`/suspensiones?conexionId=${conexionId}&abiertas=true&limit=100`, 'suspensionesRespuestaSchema', a)).toMatchObject({ total: 1 });
  const reconexion = (await f.req('POST', `/juntas/1/conexiones/${conexionId}/reconexion`, a, {})).json();
  expect(() => schemas.reconexionSchema!.parse(reconexion)).not.toThrow();
  expect(reconexion.reconectada).toBe(false);
});
