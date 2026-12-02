import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f.close(); });

it('genera mensualidades del periodo con tarifa vigente, es idempotente y normaliza al día 1', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  await adelantarAlta(f.db, conexionId);
  expect((await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2026-01-17' })).json()).toEqual({ creadas: 1 });
  expect((await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2026-01-01' })).json()).toEqual({ creadas: 0 });
  const cargos = (await f.req('GET', `/juntas/1/cargos?conexionId=${conexionId}`, admin)).json().items;
  expect(cargos).toHaveLength(1);
  expect(cargos[0]).toMatchObject({ tipo: 'mensualidad', periodo: '2026-01-01', monto: '150.00', saldo: '150.00', estado: 'pendiente', fechaVencimiento: '2026-01-10' });
  const audit = await f.db.query<{ n: number }>("SELECT count(*)::int AS n FROM bitacora WHERE accion='GENERAR_MENSUALIDADES'");
  expect(audit.rows[0]!.n).toBe(2);
});

it('la tercera edad paga su tarifa y un periodo anterior al alta no genera cargo', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids, { abonado: { dni: '0801195012345', fechaNacimiento: '1950-05-01' } });
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2026-01-01' });
  await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2025-06-01' });
  const cargos = (await f.req('GET', `/juntas/1/cargos?conexionId=${conexionId}`, admin)).json().items;
  expect(cargos).toHaveLength(1);
  expect(cargos[0].monto).toBe('75.00');
});

it('cargo de pegue: toma el costo de la junta, solo uno por conexión y no en canceladas', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  const pegue = (await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargo-pegue`, admin, {}, 201)).json();
  expect(pegue).toMatchObject({ tipo: 'pegue', monto: '1000.00', estado: 'pendiente' });
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargo-pegue`, admin, {}, 409);
  const other = await conexionActiva(f, admin, ids, { abonado: { dni: '0801199912399' }, conexion: { codigo: 'C-002' } });
  await f.req('POST', `/juntas/1/conexiones/${other.conexionId}/cancelar`, admin, {});
  await f.req('POST', `/juntas/1/conexiones/${other.conexionId}/cargo-pegue`, admin, {}, 409);
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargo-pegue`, admin, { monto: 'abc' }, 400);
});

it('cargos anticipados crean N meses desde el actual y rechazan fuera de 1..24', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  expect((await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargos-anticipados`, admin, { meses: 3 })).json()).toEqual({ creados: 3 });
  expect((await f.req('GET', `/juntas/1/cargos?conexionId=${conexionId}&tipo=mensualidad`, admin)).json().items).toHaveLength(3);
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargos-anticipados`, admin, { meses: 0 }, 400);
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargos-anticipados`, admin, { meses: 25 }, 400);
});

it('V7: cargos anticipados auditan actor, junta y conexión y revierten si falla la auditoría', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargos-anticipados`, admin, { meses: 1 });
  const audits = (await f.db.query("SELECT usuario_id,junta_id,tabla,registro_id::text,detalle FROM bitacora WHERE accion='GENERAR_CARGOS_ANTICIPADOS'")).rows;
  expect(audits).toEqual([{ usuario_id: 2, junta_id: 1, tabla: 'conexiones', registro_id: String(conexionId), detalle: { fields: ['meses'], module: 'operacion' } }]);
  const before = (await f.db.query('SELECT count(*)::int AS n FROM cargos')).rows;
  await f.db.exec("ALTER TABLE bitacora ADD CONSTRAINT t2_rechazar_anticipados CHECK (accion <> 'GENERAR_CARGOS_ANTICIPADOS') NOT VALID");
  try { await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargos-anticipados`, admin, { meses: 1 }, 400); }
  finally { await f.db.exec('ALTER TABLE bitacora DROP CONSTRAINT t2_rechazar_anticipados'); }
  expect((await f.db.query('SELECT count(*)::int AS n FROM cargos')).rows).toEqual(before);
});

it('anular cargo: guarda motivo y actor, permite regenerar el mes y rechaza cargos con pagos aplicados', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2026-01-01' });
  const cargoId = (await f.req('GET', `/juntas/1/cargos?conexionId=${conexionId}`, admin)).json().items[0].cargoId as number;
  await f.req('POST', `/juntas/1/cargos/${cargoId}/anulacion`, admin, {}, 400);
  await f.req('POST', `/juntas/1/cargos/${cargoId}/anulacion`, admin, { motivo: 'Error de tarifa' });
  await f.req('POST', `/juntas/1/cargos/${cargoId}/anulacion`, admin, { motivo: 'Otra vez' }, 409);
  expect((await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2026-01-01' })).json()).toEqual({ creadas: 1 });
  const fresh = (await f.req('GET', `/juntas/1/cargos?conexionId=${conexionId}&estado=pendiente`, admin)).json().items[0].cargoId as number;
  const row = (await f.db.query<{ motivo_anulacion: string; anulado_por: number }>('SELECT motivo_anulacion,anulado_por FROM cargos WHERE cargo_id=$1', [cargoId])).rows[0]!;
  expect(row).toMatchObject({ motivo_anulacion: 'Error de tarifa', anulado_por: 2 });
});

it('V4/V23: permisos, junta ajena y validación del periodo', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  const treasurer = await f.token('demo.tesorero');
  await f.req('POST', '/juntas/1/mensualidades/generar', treasurer, { periodo: '2026-01-01' }, 403);
  await f.req('GET', `/juntas/1/cargos?conexionId=${conexionId}`, treasurer, undefined, 403);
  await f.req('POST', '/juntas/1/mensualidades/generar', await f.token('demo.admin_b'), { periodo: '2026-01-01' }, 403);
  expect((await f.req('GET', `/juntas/2/cargos?conexionId=${conexionId}`, await f.token('demo.root'))).json().total).toBe(0);
  await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2026-02-30' }, 400);
  await f.req('POST', '/juntas/1/mensualidades/generar', admin, {}, 400);
  expect((await f.app.inject({ method: 'POST', url: '/juntas/1/mensualidades/generar', payload: { periodo: '2026-01-01' } })).statusCode).toBe(401);
});

it('no anula cargo con pago aplicado (dependencia T12)', async () => {
  const access = await f.token();
  const { conexionId } = await conexionActiva(f, access, ids);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', access, { periodo: '2026-01-01' });
  const cargo = (await f.req('GET', `/juntas/1/cargos?conexionId=${conexionId}`, access)).json().items[0];
  await f.req('POST', `/juntas/1/pagos`, access, { conexionId: conexionId,  monto: '50.00', metodo: 'efectivo' }, 201);
  await f.req('POST', `/juntas/1/cargos/${cargo.cargoId}/anulacion`, access, { motivo: 'Con pago' }, 409);
});

it('V7: auditoría de generación falla y revierte todo el lote de mensualidades', async () => {
  const access = await f.token();
  const { conexionId } = await conexionActiva(f, access, ids);
  await adelantarAlta(f.db, conexionId);
  await f.db.exec(`CREATE FUNCTION reject_batch_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.accion='GENERAR_MENSUALIDADES' THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_batch_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_batch_audit();`);
  try {
    await f.req('POST', '/juntas/1/mensualidades/generar', access, { periodo: '2026-01-01' }, 409);
    expect((await f.db.query('SELECT 1 FROM cargos')).rows).toHaveLength(0);
  } finally { await f.db.exec('DROP TRIGGER reject_batch_audit ON bitacora; DROP FUNCTION reject_batch_audit();'); }
});

it('auditoría del pegue usa cargoId aunque difiera de conexionId y fallo revierte el cargo', async () => {
  const access = await f.token();
  const { conexionId } = await conexionActiva(f, access, ids);
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargos-anticipados`, access, { meses: 1 });
  await f.db.exec(`CREATE FUNCTION reject_pegue_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.accion='CREAR_CARGO_PEGUE' THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_pegue_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_pegue_audit();`);
  try {
    await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargo-pegue`, access, {}, 500);
    expect((await f.db.query("SELECT 1 FROM cargos WHERE tipo='pegue'")).rows).toHaveLength(0);
  } finally { await f.db.exec('DROP TRIGGER reject_pegue_audit ON bitacora; DROP FUNCTION reject_pegue_audit();'); }
  const pegue = (await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargo-pegue`, access, {}, 201)).json();
  expect(pegue.cargoId).not.toBe(conexionId);
  const audit = (await f.db.query<{ id: number }>("SELECT registro_id::int AS id FROM bitacora WHERE accion='CREAR_CARGO_PEGUE'")).rows;
  expect(audit).toEqual([{ id: pegue.cargoId }]);
  for (const monto of ['0', '-1', '1.001', 1]) await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargo-pegue`, access, { monto }, 400);
});
