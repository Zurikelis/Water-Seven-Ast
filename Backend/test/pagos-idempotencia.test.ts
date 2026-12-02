import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

let f: Fixture, ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f.close(); });
async function deuda(a: string, codigo = 'C-001') {
  const { conexionId } = await conexionActiva(f, a, ids, { conexion: { codigo } });
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', a, { periodo: '2026-01-01' });
  return conexionId;
}
const post = (a: string, key: string | undefined, conexionId: number, monto = '50.00', junta = 1) => f.app.inject({ method: 'POST', url: `/juntas/${junta}/pagos`,
  headers: { authorization: `Bearer ${a}`, ...(key === undefined ? {} : { 'Idempotency-Key': key }) }, payload: { conexionId, monto, metodo: 'efectivo' } });

it('V63: reintento devuelve 200 y mismo detalle sin nuevos pagos, recibos, aplicación, movimientos ni auditoría', async () => {
  const a = await f.token(), conexionId = await deuda(a), key = randomUUID();
  const first = await post(a, key, conexionId);
  expect(first.statusCode, first.body).toBe(201);
  const second = await post(a, key.toUpperCase(), conexionId, '50');
  expect(second.statusCode, second.body).toBe(200);
  expect(second.headers['idempotent-replayed']).toBe('true');
  expect(second.json()).toEqual(first.json());
  for (const table of ['pagos', 'pago_detalle', 'movimientos', 'contadores_recibo']) expect((await f.db.query(`SELECT 1 FROM ${table}`)).rows).toHaveLength(1);
  expect((await f.db.query("SELECT 1 FROM bitacora WHERE accion='PAGO_REGISTRADO'")).rows).toHaveLength(1);
  expect((await post(a, randomUUID(), conexionId)).json().numeroRecibo).toBe('SIS-000002');
});

it('V63: clave con otro total u otra conexión da 409 sin estado parcial', async () => {
  const a = await f.token(), c1 = await deuda(a), c2 = await deuda(a, 'C-002'), key = randomUUID();
  expect((await post(a, key, c1)).statusCode).toBe(201);
  for (const [conexionId, monto] of [[c1, '51.00'], [c2, '50.00']] as const) {
    const r = await post(a, key, conexionId, monto);
    expect(r.statusCode, r.body).toBe(409);
    expect(r.json().error.message).toBe('La clave de idempotencia ya se usó con otros datos');
  }
  expect((await f.db.query('SELECT 1 FROM pagos')).rows).toHaveLength(1);
});

it('V63: UUID inválido 400; sin clave cada envío conserva 201 y nuevo recibo; OpenAPI documenta 200/201', async () => {
  const a = await f.token(), c = await deuda(a);
  for (const key of ['incorrecta', '', '1']) expect((await post(a, key, c)).statusCode).toBe(400);
  expect((await post(a, undefined, c)).statusCode).toBe(201);
  const second = await post(a, undefined, c);
  expect(second.statusCode).toBe(201); expect(second.headers['idempotent-replayed']).toBeUndefined();
  expect(second.json().numeroRecibo).toBe('SIS-000002');
  const path = (await f.app.inject('/docs/json')).json().paths['/juntas/{juntaId}/pagos'].post;
  expect(path.responses['200']).toBeDefined(); expect(path.responses['201']).toBeDefined();
  expect(path.parameters).toEqual(expect.arrayContaining([expect.objectContaining({ in: 'header', name: 'idempotency-key', required: false })]));
});

it('V63: un recibo explícito repetido conserva su conflicto aun con claves distintas', async () => {
  const a = await f.token(), c = await deuda(a);
  const send = (key: string) => f.app.inject({ method: 'POST', url: '/juntas/1/pagos',
    headers: { authorization: `Bearer ${a}`, 'Idempotency-Key': key },
    payload: { conexionId: c, monto: '50.00', metodo: 'efectivo', numeroRecibo: 'RECIBO-EXPLICITO' } });
  expect((await send(randomUUID())).statusCode).toBe(201);
  const conflict = await send(randomUUID());
  expect(conflict.statusCode, conflict.body).toBe(409);
  expect(conflict.json().error.message).not.toContain('en curso con esta clave');
  expect((await f.db.query('SELECT 1 FROM pagos')).rows).toHaveLength(1);
});

it('V63: clave por junta, permisos vigentes, cuenta inactiva, junta y conexión ajenas', async () => {
  const a = await f.token(), root = await f.token('demo.root'), c = await deuda(a), key = randomUUID();
  expect((await post(a, key, c)).statusCode).toBe(201);
  expect((await post(await f.token('demo.tesorero'), key, c)).statusCode).toBe(403);
  expect((await post(await f.token('demo.admin_b'), key, c)).statusCode).toBe(403);
  expect((await post(root, key, c, '50.00', 2)).statusCode).toBe(404);
  expect((await f.app.inject({ method: 'POST', url: '/juntas/1/pagos', headers: { 'Idempotency-Key': key }, payload: { conexionId: c, monto: '50.00', metodo: 'efectivo' } })).statusCode).toBe(401);
  await f.db.exec(`INSERT INTO tipos_tarifa(junta_id,codigo,nombre) VALUES(2,'OTR','Otra');
    INSERT INTO abonados(junta_id,tipo_tarifa_id,dni,correo,primer_nombre,primer_apellido) SELECT 2,tipo_tarifa_id,'0801199900099','otra@example.test','Otra','Junta' FROM tipos_tarifa WHERE junta_id=2;
    INSERT INTO sectores(junta_id,nombre) VALUES(2,'Otro');
    INSERT INTO conexiones(junta_id,sector_id,abonado_id,codigo,direccion,estado,fecha_alta) SELECT 2,s.sector_id,a.abonado_id,'OTRA','Otra','activa',current_date FROM sectores s,abonados a WHERE s.junta_id=2 AND a.junta_id=2;
    INSERT INTO cargos(junta_id,conexion_id,tipo,monto,fecha_vencimiento,usuario_id) SELECT 2,conexion_id,'pegue',100,current_date,4 FROM conexiones WHERE junta_id=2;
    INSERT INTO cuentas_bancarias(junta_id,tipo,alias) VALUES(2,'caja','Otra')`);
  const other = (await f.db.query<{ id: number }>('SELECT conexion_id AS id FROM conexiones WHERE junta_id=2')).rows[0]!.id;
  expect((await post(root, key, other, '50.00', 2)).statusCode).toBe(201);
  const inactive = await f.token(); await f.db.exec("UPDATE usuarios SET estado='inactivo' WHERE usuario_id=2");
  expect((await post(inactive, key, c)).statusCode).toBe(401);
});

it('V63: solicitudes simultáneas dejan un solo pago; PGlite serializa el segundo como reintento', async () => {
  const a = await f.token(), c = await deuda(a), key = randomUUID();
  const rs = await Promise.all([post(a, key, c), post(a, key, c)]);
  expect(rs.map(r => r.statusCode).sort()).toEqual([200, 201]);
  expect((await f.db.query('SELECT 1 FROM pagos')).rows).toHaveLength(1);
});

it('V63: cobra bajo bloqueo transaccional de la clave antes de que la función inserte', async () => {
  const a = await f.token(), c = await deuda(a);
  await f.db.exec(`CREATE FUNCTION require_payment_key_lock() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_locks WHERE locktype='advisory' AND granted AND pid=pg_backend_pid()
      AND classid::bigint=(hashtext('pago_idempotencia_junta_'||NEW.junta_id::text)::bigint & 4294967295)
      AND objid::bigint=(hashtext(NEW.clave_idempotencia::text)::bigint & 4294967295) AND objsubid=2)
      THEN RAISE EXCEPTION 'Falta bloqueo de la clave'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER require_payment_key_lock BEFORE INSERT ON pagos FOR EACH ROW EXECUTE FUNCTION require_payment_key_lock()`);
  try {
    const r = await post(a, randomUUID(), c);
    expect(r.statusCode, r.body).toBe(201);
  } finally { await f.db.exec('DROP TRIGGER require_payment_key_lock ON pagos; DROP FUNCTION require_payment_key_lock()'); }
});

it.each(['23505', 'P0001'])('V63: rechazo concurrente %s devuelve conflicto seguro y rollback', async (code) => {
  const a = await f.token(), c = await deuda(a);
  await f.db.exec(`CREATE FUNCTION collision_payment() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'La clave de idempotencia ya se uso con otra conexion u otro monto' USING ERRCODE='${code}'; END $$;
    CREATE TRIGGER collision_payment BEFORE INSERT ON pagos FOR EACH ROW EXECUTE FUNCTION collision_payment()`);
  try {
    const r = await post(a, randomUUID(), c);
    expect(r.statusCode, r.body).toBe(409);
    expect(r.json().error.message).toBe('Hay un cobro en curso con esta clave; vuelva a intentar');
    for (const table of ['pagos', 'pago_detalle', 'movimientos', 'contadores_recibo']) expect((await f.db.query(`SELECT 1 FROM ${table}`)).rows).toHaveLength(0);
  } finally { await f.db.exec('DROP TRIGGER collision_payment ON pagos; DROP FUNCTION collision_payment()'); }
});
