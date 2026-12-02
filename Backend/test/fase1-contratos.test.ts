import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { knownPermissions } from '../src/security/policy.js';
import { z } from 'zod';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60_000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f?.close(); });

it('T1: catálogo y sesión publican los 35 permisos; rol desconocido conserva cero', async () => {
  const root = await f.token('demo.root');
  expect((await f.req('GET', '/permisos', root)).json().map((p: { code: string }) => p.code).sort()).toEqual([...knownPermissions].sort());
  const me = (await f.req('GET', '/auth/me', await f.token())).json();
  expect(me.juntas[0].permissions.sort()).toEqual([...knownPermissions].sort());
  expect((await f.req('GET', '/auth/me', await f.token('demo.tesorero'))).json().juntas[0].permissions).toEqual([]);
});

it('T2: pago y detalle coinciden con el contrato, fechas ISO y nulos explícitos', async () => {
  const access = await f.token();
  const { conexionId } = await conexionActiva(f, access, ids);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', access, { periodo: '2026-01-01' });
  const pago = (await f.req('POST', '/juntas/1/pagos', access, { conexionId, monto: '100.00', metodo: 'efectivo', fecha: '2026-01-15' }, 201)).json();
  expect(pago).toMatchObject({ conexionId, conexionCodigo: 'C-001', abonadoNombre: 'Ana Lopez', fechaPago: '2026-01-15', total: '100.00', verificadoPor: null, verificadoEn: null, anulado: null });
  expect(Object.keys(pago).sort()).toEqual(['pagoId','conexionId','conexionCodigo','abonadoNombre','numeroRecibo','serie','fechaPago','total','metodo','referenciaComprobante','estado','estadoVerificacion','cuentaId','descripcion','usuarioId','fechaRegistro','verificadoPor','verificadoEn','anulado','registradoPor','cuenta','detalle'].sort());
  expect(z.iso.datetime({ offset: true }).safeParse(pago.fechaRegistro).success).toBe(true);
  expect(pago.detalle[0]).toMatchObject({ descripcion: expect.any(String), montoAplicado: '100.00' });
  const list = (await f.req('GET', '/juntas/1/pagos?q=ana&limit=1&offset=10', access)).json();
  expect(list).toEqual({ items: [], total: 1 });
  expect((await f.req('GET', '/juntas/1/pagos?q=inexistente', access)).json()).toEqual({ items: [], total: 0 });
  const anulada = (await f.req('POST', `/juntas/1/pagos/${pago.pagoId}/anulacion`, access, { motivo: 'Corrección' })).json();
  expect(anulada.anulado).toMatchObject({ por: 2, motivo: 'Corrección' });
  expect(z.iso.datetime({ offset: true }).safeParse(anulada.anulado.en).success).toBe(true);
  await f.req('POST', '/juntas/1/pagos', access, { monto: '1.00', metodo: 'efectivo' }, 400);
  await f.req('POST', '/juntas/1/pagos', access, { conexionId, monto: '1.00', metodo: 'efectivo', referencia: 'viejo' }, 400);
});

it('T3: suspensión entrega solo su ID y reconexión pendiente conserva el contrato monetario', async () => {
  const access = await f.token();
  const { conexionId } = await conexionActiva(f, access, ids);
  const suspension = (await f.req('POST', `/juntas/1/conexiones/${conexionId}/suspension`, access, { forzar: true, motivo: 'Prueba' })).json();
  expect(suspension).toEqual({ suspensionId: expect.any(Number) });
  const result = (await f.req('POST', `/juntas/1/conexiones/${conexionId}/reconexion`, access)).json();
  expect(result).toEqual({ reconectada: false, mensualidadesAdeudadas: 0, deudaMensualidades: '0.00', cargoReconexionId: expect.any(Number), saldoReconexion: '200.00' });
});

it('T4: anulación de cargo por POST conserva actor, motivo y auditoría', async () => {
  const access = await f.token();
  const { conexionId } = await conexionActiva(f, access, ids);
  const cargo = (await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargo-pegue`, access, {}, 201)).json();
  const result = (await f.req('POST', `/juntas/1/cargos/${cargo.cargoId}/anulacion`, access, { motivo: 'Corrección de pegue' })).json();
  expect(result.estado).toBe('anulado');
  expect((await f.db.query<{ n: number }>("SELECT count(*)::int AS n FROM bitacora WHERE accion='ANULAR_CARGO' AND registro_id=$1", [cargo.cargoId])).rows).toEqual([{ n: 1 }]);
});

it('T5: listas con total filtrado, página vacía y orden estable por fecha e ID descendente', async () => {
  const access = await f.token();
  const records = [];
  for (let index = 0; index < 3; index++) records.push(await conexionActiva(f, access, ids, { abonado: {}, conexion: { codigo: `ORD-${index}` } }));
  await f.db.query('UPDATE abonados SET fecha_registro=$1', ['2026-01-01']);
  await f.db.query('UPDATE conexiones SET fecha_solicitud=$1,fecha_alta=$1', ['2026-01-01']);
  const abonados = (await f.req('GET', '/juntas/1/abonados?search=ana&limit=1&offset=1', access)).json();
  expect(abonados).toMatchObject({ total: 3, items: [{ abonadoId: records[1]!.abonadoId }] });
  expect((await f.req('GET', '/juntas/1/abonados?limit=1&offset=99', access)).json()).toEqual({ items: [], total: 3 });
  expect((await f.req('GET', '/juntas/1/abonados?estado=inactivo', access)).json()).toEqual({ items: [], total: 0 });
  const conexiones = (await f.req('GET', '/juntas/1/conexiones?estado=activa&limit=2', access)).json();
  expect(conexiones.total).toBe(3);
  expect(conexiones.items.map((item: { conexionId: number }) => item.conexionId)).toEqual([records[2]!.conexionId, records[1]!.conexionId]);
  expect((await f.req('GET', '/juntas/1/conexiones?search=ORD-0&offset=99', access)).json()).toEqual({ items: [], total: 1 });
  await f.req('POST', '/juntas/1/mensualidades/generar', access, { periodo: '2026-01-01' });
  const first = (await f.req('POST', '/juntas/1/pagos', access, { conexionId: records[0]!.conexionId, monto: '10.00', metodo: 'efectivo', fecha: '2026-03-01' }, 201)).json();
  await f.req('POST', '/juntas/1/pagos', access, { conexionId: records[0]!.conexionId, monto: '10.00', metodo: 'efectivo', fecha: '2026-02-01' }, 201);
  const pagos = (await f.req('GET', '/juntas/1/pagos?limit=1', access)).json();
  expect(pagos.total).toBe(2);
  expect(pagos.items[0].pagoId).toBe(first.pagoId);
});
