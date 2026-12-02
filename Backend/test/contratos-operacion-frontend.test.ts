import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { abonadoBody, conexionBody, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

const contractUrl = new URL('../../Frontend/src/lib/modulos/contratos-operacion.ts', import.meta.url).href;
const schemas: Record<string, { parse: (value: unknown) => unknown }> = await import(contractUrl);
let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f?.close(); });

it('contratos de abonado, conexión, listas y acciones con datos creados por API', async () => {
  const access = await f.token();
  const check = (name: string, value: unknown) => { expect(() => schemas[name]!.parse(value), name).not.toThrow(); };
  check('abonadosListaSchema', (await f.req('GET', '/juntas/1/abonados', access)).json());
  check('conexionesListaSchema', (await f.req('GET', '/juntas/1/conexiones', access)).json());
  const abonado = (await f.req('POST', '/juntas/1/abonados', access, abonadoBody(ids, { segundoNombre: 'Maria', segundoApellido: 'Perez', fechaNacimiento: '1950-01-01' }), 201)).json();
  check('abonadoSchema', abonado);
  check('abonadoSchema', (await f.req('PATCH', `/juntas/1/abonados/${abonado.abonadoId}`, access, { telefono: '99991111' })).json());
  const conexion = (await f.req('POST', '/juntas/1/conexiones', access, conexionBody(abonado.abonadoId, ids), 201)).json();
  check('conexionSchema', conexion);
  check('abonadoDetalleSchema', (await f.req('GET', `/juntas/1/abonados/${abonado.abonadoId}`, access)).json());
  const listaAbonados = (await f.req('GET', '/juntas/1/abonados', access)).json();
  check('abonadosListaSchema', listaAbonados);
  expect(listaAbonados.items[0].conexiones).toBe(1);
  const { conexiones: _conexiones, ...sinConteo } = listaAbonados.items[0];
  expect(() => schemas.abonadosListaSchema!.parse({ ...listaAbonados, items: [sinConteo] })).toThrow();
  check('conexionesListaSchema', (await f.req('GET', '/juntas/1/conexiones?search=C-001&estado=solicitada&limit=1', access)).json());
  check('abonadosListaSchema', (await f.req('GET', '/juntas/1/abonados?search=Ana&estado=activo&limit=1&offset=99', access)).json());
  check('conexionSchema', (await f.req('POST', `/juntas/1/conexiones/${conexion.conexionId}/activar`, access, {})).json());
  check('suspensionSchema', (await f.req('POST', `/juntas/1/conexiones/${conexion.conexionId}/suspension`, access, { motivo: 'Prueba', forzar: true })).json());
  const detail = (await f.req('GET', `/juntas/1/conexiones/${conexion.conexionId}`, access)).json();
  check('conexionDetalleSchema', detail);
  expect(detail).toMatchObject({ totalCargado: '0.00', totalPagado: '0.00' });
  const { totalCargado: _totalCargado, ...sinTotal } = detail;
  expect(() => schemas.conexionDetalleSchema!.parse(sinTotal)).toThrow();
  expect(detail.suspensionAbierta).not.toBeNull();
  const pendiente = (await f.req('POST', `/juntas/1/conexiones/${conexion.conexionId}/reconexion`, access, {})).json();
  check('reconexionSchema', pendiente);
  expect(pendiente.reconectada).toBe(false);
  expect(pendiente.saldoReconexion).toBe('200.00');
  await f.req('POST', '/juntas/1/pagos', access, { conexionId: conexion.conexionId, monto: '200.00', metodo: 'efectivo' }, 201);
  const reconectada = (await f.req('POST', `/juntas/1/conexiones/${conexion.conexionId}/reconexion`, access, {})).json();
  check('reconexionSchema', reconectada);
  expect(reconectada.reconectada).toBe(true);
  check('conexionSchema', (await f.req('POST', `/juntas/1/conexiones/${conexion.conexionId}/cancelar`, access, { motivo: 'Cierre' })).json());
  await f.req('PATCH', `/juntas/1/abonados/${abonado.abonadoId}/estado`, access, { activo: false }, 204);
});

it('los contratos rechazan estructuras locales y cubren permisos y aislamiento del servidor', async () => {
  expect(() => schemas.abonadoSchema!.parse({ id: 'a1', nombre: 'Local' })).toThrow();
  expect(() => schemas.conexionSchema!.parse({ conexionId: '1', estado: 'Activa' })).toThrow();
  const access = await f.token();
  const abonado = (await f.req('POST', '/juntas/1/abonados', access, abonadoBody(ids), 201)).json();
  await f.req('GET', '/juntas/1/abonados', await f.token('demo.tesorero'), undefined, 403);
  await f.req('GET', `/juntas/2/abonados/${abonado.abonadoId}`, await f.token('demo.root'), undefined, 404);
  await f.req('POST', '/juntas/1/abonados', access, abonadoBody(ids, { dni: 'invalido' }), 400);
});
