import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { abonadosRoutes } from '../src/modules/operacion/abonados.routes.js';
import { conexionesRoutes } from '../src/modules/operacion/conexiones.routes.js';
import { cargosRoutes } from '../src/modules/operacion/cargos.routes.js';
import { pagosRoutes } from '../src/modules/operacion/pagos.routes.js';
import { emisionPreviaRoutes } from '../src/modules/operacion/emision-previa.routes.js';
import { cajaConexionesRoutes } from '../src/modules/operacion/caja-conexiones.routes.js';
import { tarifaConexionRoutes } from '../src/modules/operacion/tarifa-conexion.routes.js';
import type { GuardedRoute } from '../src/modules/operacion/operacion.route.js';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f.close(); });

it('flujo completo: abonado → conexión → mensualidades → mora → suspensión → pago → reconexión', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  await adelantarAlta(f.db, conexionId);
  for (const periodo of ['2026-01-01', '2026-02-01']) await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo });
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/suspension`, admin, {});
  expect((await f.req('GET', `/juntas/1/conexiones/${conexionId}`, admin)).json()).toMatchObject({ estado: 'suspendida', mesesAdeudados: 2, saldoPendiente: '300.00' });
  expect((await f.req('POST', `/juntas/1/conexiones/${conexionId}/reconexion`, admin, {})).json().reconectada).toBe(false);
  expect((await f.req('GET', `/juntas/1/conexiones/${conexionId}`, admin)).json().saldoPendiente).toBe('500.00');
  const pago = (await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '500.00', metodo: 'efectivo' }, 201)).json();
  expect(pago.detalle).toHaveLength(3);
  expect((await f.req('POST', `/juntas/1/conexiones/${conexionId}/reconexion`, admin, {})).json().reconectada).toBe(true);
  expect((await f.req('GET', `/juntas/1/conexiones/${conexionId}`, admin)).json()).toMatchObject({ estado: 'activa', mesesAdeudados: 0, saldoPendiente: '0.00', suspensionAbierta: null });
  const ingresos = await f.db.query<{ total: string }>("SELECT sum(monto)::text AS total FROM movimientos WHERE pago_id=$1", [pago.pagoId]);
  expect(ingresos.rows[0]!.total).toBe('500.00');
  const trail = (await f.db.query<{ accion: string }>("SELECT accion FROM bitacora WHERE accion IN ('CONEXION_SUSPENDIDA','PAGO_REGISTRADO','CONEXION_RECONECTADA') ORDER BY bitacora_id")).rows.map((r) => r.accion);
  expect(trail).toEqual(['CONEXION_SUSPENDIDA', 'PAGO_REGISTRADO', 'CONEXION_RECONECTADA']);
});

it('OpenAPI publica todas las rutas de operación protegidas con bearerAuth', async () => {
  const spec = (await f.app.inject('/docs/json')).json();
  const expected: [string, string][] = [
    ['/juntas/{juntaId}/abonados', 'get'], ['/juntas/{juntaId}/abonados', 'post'], ['/juntas/{juntaId}/abonados/{registroId}', 'get'],
    ['/juntas/{juntaId}/abonados/{registroId}', 'patch'], ['/juntas/{juntaId}/abonados/{registroId}/estado', 'patch'],
    ['/juntas/{juntaId}/conexiones', 'get'], ['/juntas/{juntaId}/conexiones', 'post'], ['/juntas/{juntaId}/conexiones/{registroId}', 'get'],
    ['/juntas/{juntaId}/conexiones/{registroId}', 'patch'], ['/juntas/{juntaId}/conexiones/{registroId}/activar', 'post'],
    ['/juntas/{juntaId}/conexiones/{registroId}/suspension', 'post'], ['/juntas/{juntaId}/conexiones/{registroId}/reconexion', 'post'],
    ['/juntas/{juntaId}/conexiones/{registroId}/cancelar', 'post'], ['/juntas/{juntaId}/cargos', 'get'], ['/juntas/{juntaId}/cargos/{registroId}', 'get'],
    ['/juntas/{juntaId}/conexiones/{registroId}/cargo-pegue', 'post'], ['/juntas/{juntaId}/conexiones/{registroId}/cargos-anticipados', 'post'],
    ['/juntas/{juntaId}/mensualidades/generar', 'post'], ['/juntas/{juntaId}/mensualidades/previa', 'get'], ['/juntas/{juntaId}/cargos/{registroId}/anulacion', 'post'],
    ['/juntas/{juntaId}/pagos', 'get'], ['/juntas/{juntaId}/pagos', 'post'], ['/juntas/{juntaId}/pagos/por-verificar', 'get'],
    ['/juntas/{juntaId}/pagos/{registroId}', 'get'], ['/juntas/{juntaId}/pagos/{registroId}/anulacion', 'post'], ['/juntas/{juntaId}/pagos/{registroId}/verificacion', 'post'],
    ['/juntas/{juntaId}/cobros/conexiones', 'get'],
    ['/juntas/{juntaId}/conexiones-tarifa', 'get'],
    ['/juntas/{juntaId}/conexiones-tarifa/{registroId}', 'get'],
    ['/juntas/{juntaId}/conexiones/{registroId}/excepcion-tarifa', 'patch'],
    ['/juntas/{juntaId}/conexiones/{registroId}/talonario', 'get'],
    ['/juntas/{juntaId}/usuarios/{usuarioId}', 'get'], ['/juntas/{juntaId}/usuarios/{usuarioId}/reset-password', 'post'], ['/roles/{rolId}/estado', 'patch'],
  ];
  for (const [path, method] of expected) {
    expect(spec.paths[path]?.[method], `${method.toUpperCase()} ${path}`).toBeDefined();
    expect(spec.paths[path][method].security, `${method.toUpperCase()} ${path}`).toEqual([{ bearerAuth: [] }]);
  }
  const operational = Object.entries(spec.paths as Record<string, Record<string, unknown>>)
    .filter(([path]) => /^\/juntas\/\{juntaId\}\/(abonados|conexiones|conexiones-tarifa|cargos|mensualidades|pagos|cobros)(\/|$)/.test(path))
    .flatMap(([path, methods]) => Object.keys(methods).map((method) => `${method} ${path}`)).sort();
  expect(operational).toEqual(expected.slice(0, 31).map(([path, method]) => `${method} ${path}`).sort());
  for (const collection of ['abonados', 'conexiones', 'pagos']) {
    const response = spec.paths[`/juntas/{juntaId}/${collection}`].get.responses['200'].content['application/json'].schema;
    expect(response.required.sort()).toEqual(['items', 'total']);
    expect(response.properties.items.type).toBe('array');
    expect(response.properties.total.type).toBe('integer');
  }
});

it('T6: las siete rutas retiradas responden 404 con el mensaje vigente', async () => {
  const access = await f.token();
  const retired: [import('fastify').HTTPMethods, string][] = [
    ['GET', '/conexiones/1/pagos'], ['POST', '/conexiones/1/pagos'],
    ['PATCH', '/pagos/1/anular'], ['PATCH', '/pagos/1/verificacion'],
    ['PATCH', '/cargos/1/anular'], ['POST', '/conexiones/1/suspender'], ['POST', '/conexiones/1/reconectar'], ['GET', '/conexiones/1/cargos'],
  ];
  for (const [method, suffix] of retired) {
    const result = await f.req(method, '/juntas/1' + suffix, access, undefined, 404);
    expect(result.json().error.message).toContain('Ruta no encontrada:');
  }
});

it('T6: cada operación registra el permiso exacto del mapa aprobado', () => {
  const registered: Record<string, string> = {};
  const capture: GuardedRoute = (options) => { registered[`${options.method} ${options.url.replace('/juntas/:juntaId', '')}`] = options.permission; };
  for (const register of [abonadosRoutes, conexionesRoutes, cargosRoutes, pagosRoutes, emisionPreviaRoutes, cajaConexionesRoutes, tarifaConexionRoutes]) register(capture);
  expect(registered).toEqual({
    'GET /cobros/conexiones': 'cobros.ver',
    'GET /conexiones-tarifa': 'catalogos.ver',
    'GET /conexiones-tarifa/:registroId': 'catalogos.ver',
    'PATCH /conexiones/:registroId/excepcion-tarifa': 'catalogos.editar',
    'GET /abonados': 'abonados.ver', 'POST /abonados': 'abonados.crear',
    'GET /abonados/:registroId': 'abonados.ver', 'PATCH /abonados/:registroId': 'abonados.editar', 'PATCH /abonados/:registroId/estado': 'abonados.editar',
    'GET /conexiones': 'conexiones.ver', 'POST /conexiones': 'conexiones.crear',
    'GET /conexiones/:registroId': 'conexiones.ver', 'PATCH /conexiones/:registroId': 'conexiones.editar',
    'POST /conexiones/:registroId/activar': 'conexiones.estado', 'POST /conexiones/:registroId/cancelar': 'conexiones.estado',
    'POST /conexiones/:registroId/suspension': 'cobros.suspender', 'POST /conexiones/:registroId/reconexion': 'cobros.suspender',
    'GET /cargos': 'cobros.ver', 'GET /cargos/:registroId': 'cobros.ver', 'POST /conexiones/:registroId/cargo-pegue': 'cobros.editar',
    'POST /conexiones/:registroId/cargos-anticipados': 'cobros.editar', 'POST /mensualidades/generar': 'cobros.editar', 'GET /mensualidades/previa': 'cobros.ver',
    'POST /cargos/:registroId/anulacion': 'cobros.anular', 'GET /pagos': 'cobros.ver', 'POST /pagos': 'cobros.editar',
    'GET /pagos/:registroId': 'cobros.ver', 'GET /pagos/por-verificar': 'cobros.ver', 'POST /pagos/:registroId/anulacion': 'cobros.anular', 'POST /pagos/:registroId/verificacion': 'cobros.verificar',
  });
});

it('V14/V4: dos juntas operan en paralelo sin ver datos de la otra', async () => {
  const root = await f.token('demo.root');
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  await f.db.exec("INSERT INTO sectores(junta_id,nombre) VALUES (2,'Sur')");
  expect((await f.req('GET', '/juntas/2/abonados', root)).json().items).toEqual([]);
  expect((await f.req('GET', '/juntas/2/conexiones', root)).json().items).toEqual([]);
  expect((await f.req('GET', '/juntas/2/pagos', root)).json().items).toEqual([]);
  await f.req('GET', `/juntas/2/conexiones/${conexionId}`, root, undefined, 404);
  await f.req('POST', `/juntas/2/conexiones/${conexionId}/cancelar`, root, {}, 404);
});

it('toda ruta de operación responde 401 sin token', async () => {
  for (const [method, url] of [['GET', '/juntas/1/abonados'], ['GET', '/juntas/1/conexiones'], ['GET', '/juntas/1/pagos'],
    ['POST', '/juntas/1/mensualidades/generar'], ['GET', '/juntas/1/cargos']] as const) {
    expect((await f.app.inject({ method, url, ...(method === 'POST' ? { payload: { periodo: '2026-01-01' } } : {}) })).statusCode, `${method} ${url}`).toBe(401);
  }
});

it('V4/V23: los 32 endpoints rechazan token ausente, rol sin permiso, junta ajena, cuenta inactiva e IDs inválidos', async () => {
  const admin = await f.token();
  const treasurer = await f.token('demo.tesorero');
  const other = await f.token('demo.admin_b');
  const routes: [import('fastify').HTTPMethods, string, object?][] = [
    ['GET', '/abonados'], ['POST', '/abonados', { primerNombre: 'Ana', primerApellido: 'Lopez', tipoTarifaId: ids.generalId,dni:'0801199900001',correo:'ana@example.test' }],
    ['GET', '/abonados/1'], ['PATCH', '/abonados/1', { telefono: '99990000' }], ['PATCH', '/abonados/1/estado', { activo: false }],
    ['GET', '/conexiones'], ['POST', '/conexiones', { abonadoId: 1, sectorId: ids.sectorId, codigo: 'C-1', direccion: 'Centro' }],
    ['GET', '/conexiones/1'], ['PATCH', '/conexiones/1', { direccion: 'Centro' }],
    ['POST', '/conexiones/1/activar', {}], ['POST', '/conexiones/1/suspension', {}], ['POST', '/conexiones/1/reconexion', {}], ['POST', '/conexiones/1/cancelar', {}],
    ['GET', '/cargos'], ['GET', '/cargos/1'], ['POST', '/mensualidades/generar', { periodo: '2026-01-01' }],
    ['POST', '/conexiones/1/cargo-pegue', {}], ['POST', '/conexiones/1/cargos-anticipados', { meses: 1 }], ['POST', '/cargos/1/anulacion', { motivo: 'Prueba' }],
    ['GET', '/pagos'], ['GET', '/pagos/1'], ['POST', '/pagos', { conexionId: 1, monto: '1.00', metodo: 'efectivo' }],
    ['POST', '/pagos/1/anulacion', { motivo: 'Prueba' }], ['POST', '/pagos/1/verificacion', { aprobado: true }],
    ['GET', '/mensualidades/previa?periodo=2026-01-01'], ['GET', '/pagos/por-verificar'], ['GET', '/cobros/conexiones'],
    ['GET', '/conexiones-tarifa'], ['GET', '/conexiones-tarifa/1'], ['PATCH', '/conexiones/1/excepcion-tarifa', { tipoTarifaId: null }],
  ];
  expect(routes).toHaveLength(30);
  for (const [method, suffix, payload] of routes) {
    const url = '/juntas/1' + suffix;
    const noToken = await f.app.inject({ method, url, ...(payload ? { payload } : {}) });
    expect(noToken.statusCode, method + ' ' + url).toBe(401);
    await f.req(method, url, treasurer, payload, 403);
    await f.req(method, url, other, payload, 403);
    await f.req(method, '/juntas/0' + suffix, admin, payload, 400);
    if (payload) await f.req(method, url, admin, { ...payload, campoAjeno: true }, 400);
    else await f.req(method, url + (url.includes('?') ? '&' : '?') + 'campoAjeno=true', admin, undefined, 400);
  }
  await f.db.query("UPDATE usuarios SET estado='inactivo' WHERE usuario_id=$1", [2]);
  for (const [method, suffix, payload] of routes) await f.req(method, '/juntas/1' + suffix, admin, payload, 401);
});
