import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { abonadoBody, adelantarAlta, conexionActiva, conexionBody, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

// Reglas de suspensión (solicitud de Backend 2026-11-14T21-48-16, S3): la suspensión forzada exige motivo y, si no se
// fuerza y no se llega al umbral de mora, el 409 dice cuánto debe y desde cuándo suspende la junta.
let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); }); // meses_suspension = 2
afterAll(async () => { await f.close(); });

const suspender = (access: string, conexionId: number, body: object, status: number) =>
  f.req('POST', `/juntas/1/conexiones/${conexionId}/suspension`, access, body, status);
const suspensiones = async () => (await f.db.query('SELECT 1 FROM public.suspensiones')).rows.length;

it('forzar sin motivo (ausente, vacío o en blanco) responde 400 y no suspende', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  for (const body of [{ forzar: true }, { forzar: true, motivo: '' }, { forzar: true, motivo: '   ' }]) {
    const error = (await suspender(admin, conexionId, body, 400)).json().error;
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(error.details)).toContain('motivo');
  }
  expect(await suspensiones()).toBe(0);
  expect((await f.req('GET', `/juntas/1/conexiones/${conexionId}`, admin)).json().estado).toBe('activa');
});

it('sin forzar y bajo el umbral: 409 con los meses que debe, el umbral de la junta y el detalle', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2026-01-01' });
  const error = (await suspender(admin, conexionId, { motivo: 'Moroso' }, 409)).json().error;
  expect(error.message).toBe('Debe 1 mes(es); la junta suspende desde 2');
  expect(error.details).toEqual({ mesesAdeudados: 1, mesesSuspension: 2 });
  expect(await suspensiones()).toBe(0);
});

it('forzar con motivo suspende bajo el umbral, deja el motivo y la bitácora lo marca como forzada', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  const { suspensionId } = (await suspender(admin, conexionId, { forzar: true, motivo: 'Solicitud de la junta' }, 200)).json();
  expect(suspensionId).toEqual(expect.any(Number));
  expect((await f.req('GET', `/juntas/1/conexiones/${conexionId}`, admin)).json().suspensionAbierta).toMatchObject({ motivo: 'Solicitud de la junta' });
  const bitacora = (await f.db.query<{ forzada: boolean }>("SELECT (detalle->>'forzada')::boolean AS forzada FROM public.bitacora WHERE accion='CONEXION_SUSPENDIDA'")).rows;
  expect(bitacora).toEqual([{ forzada: true }]);
});

it('con mora suficiente suspende sin motivo ni forzar, y una conexión no activa conserva su mensaje de estado', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  await adelantarAlta(f.db, conexionId);
  for (const periodo of ['2026-01-01', '2026-02-01']) await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo });
  await suspender(admin, conexionId, {}, 200);
  expect(await suspensiones()).toBe(1);
  const abonado = (await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids), 201)).json();
  const solicitada = (await f.req('POST', '/juntas/1/conexiones', admin, conexionBody(abonado.abonadoId, ids, { codigo: 'C-SOL' }), 201)).json();
  const error = (await suspender(admin, solicitada.conexionId, {}, 409)).json().error;
  expect(error.message).toMatch(/Solo se suspende una conexion activa/);
});
