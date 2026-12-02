import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearCuentaBanco } from './conciliaciones-fixture.js';
import { localTestServer } from './integration-database.js';
import { startFixture, type Fixture } from './helpers-integration.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)('028 real: bloqueo entre conexiones PostgreSQL distintas', () => {
  let f: Fixture;
  let pool: Pool;
  let cuentaId: number;
  beforeAll(async () => {
    f = await startFixture();
    await f.reset();
    const name = (await f.db.query<{ name: string }>('SELECT current_database() AS name')).rows[0]!.name;
    if (!/^water7_test_[a-f0-9]{32}$/.test(name)) throw new Error('La prueba requiere su propia base desechable');
    pool = new Pool({ ...localTestServer(process.env.TEST_DATABASE_URL!), database: name, max: 4 });
  }, 60000);
  beforeEach(async () => {
    // Otra cuenta del actor por escenario: no se trunca historial inmutable.
    cuentaId = await crearCuentaBanco(f.db, { juntaId: 1, saldoInicial: '10.00' });
  });
  afterAll(async () => { await pool?.end(); await f?.close(); });

  const generar = (c: PoolClient, juntaId: number, key: string, reemplaza: string | null = null) => c.query<{ id: string; repetida: boolean }>(
    `SELECT conciliacion_id_generada::text AS id,repetida FROM fn_generar_conciliacion(
      $1,2,'2025-01-01','2025-01-31',$2,NULL,$3::jsonb,$4::bigint,$5::uuid)`,
    [juntaId, cuentaId, JSON.stringify([{ cuentaId, saldoReal: '10.00' }]), reemplaza, key]);

  async function conexiones() {
    const a = await pool.connect();
    const b = await pool.connect();
    const pidA = (await a.query<{ id: number }>('SELECT pg_backend_pid() AS id')).rows[0]!.id;
    const pidB = (await b.query<{ id: number }>('SELECT pg_backend_pid() AS id')).rows[0]!.id;
    expect(pidA).not.toBe(pidB);
    const juntaId = (await f.db.query<{ id: number }>('SELECT junta_id AS id FROM cuentas_bancarias WHERE cuenta_id=$1', [cuentaId])).rows[0]!.id;
    return { a, b, pidA, pidB, juntaId };
  }

  async function esperarBloqueo(pidBloqueado: number, pidBloqueador: number) {
    await expect.poll(async () => {
      const r = await pool.query<{ bloqueadores: number[] }>('SELECT pg_blocking_pids($1) AS bloqueadores', [pidBloqueado]);
      return r.rows[0]!.bloqueadores;
    }, { timeout: 3000, interval: 20 }).toContain(pidBloqueador);
  }

  it('misma UUID espera al primer commit y devuelve el mismo ID una sola vez', async () => {
    const { a, b, pidA, pidB, juntaId } = await conexiones();
    try {
      await a.query('BEGIN'); await b.query('BEGIN');
      const key = randomUUID();
      const primero = (await generar(a, juntaId, key)).rows[0]!;
      const segundo = generar(b, juntaId, key);
      await esperarBloqueo(pidB, pidA);
      await a.query('COMMIT');
      expect((await segundo).rows[0]).toEqual({ id: primero.id, repetida: true });
      await b.query('COMMIT');
      expect((await pool.query('SELECT count(*)::int AS n FROM conciliaciones WHERE junta_id=$1 AND cuenta_id=$2', [juntaId, cuentaId])).rows[0]?.n).toBe(1);
    } finally { await a.query('ROLLBACK'); await b.query('ROLLBACK'); a.release(); b.release(); }
  });

  it('UUID distintas no crean dos cierres: el segundo exige reemplazo explícito', async () => {
    const { a, b, pidA, pidB, juntaId } = await conexiones();
    try {
      await a.query('BEGIN'); await b.query('BEGIN');
      await generar(a, juntaId, randomUUID());
      const segundo = generar(b, juntaId, randomUUID()).catch((e: unknown) => e);
      await esperarBloqueo(pidB, pidA);
      await a.query('COMMIT');
      expect(await segundo).toMatchObject({ code: 'CO010' });
      await b.query('ROLLBACK');
      expect((await pool.query('SELECT count(*)::int AS n FROM conciliaciones WHERE junta_id=$1 AND cuenta_id=$2', [juntaId, cuentaId])).rows[0]?.n).toBe(1);
    } finally { await a.query('ROLLBACK'); await b.query('ROLLBACK'); a.release(); b.release(); }
  });

  it('dos reemplazos del mismo ID: solo uno confirma y el otro recibe CO011', async () => {
    const { a, b, pidA, pidB, juntaId } = await conexiones();
    try {
      const original = (await generar(a, juntaId, randomUUID())).rows[0]!.id;
      await a.query('BEGIN'); await b.query('BEGIN');
      const reemplazo = (await generar(a, juntaId, randomUUID(), original)).rows[0]!.id;
      const segundo = generar(b, juntaId, randomUUID(), original).catch((e: unknown) => e);
      await esperarBloqueo(pidB, pidA);
      await a.query('COMMIT');
      expect(await segundo).toMatchObject({ code: 'CO011' });
      await b.query('ROLLBACK');
      const estado = await pool.query('SELECT reemplazada_por::text AS id FROM vw_conciliaciones_vigencia WHERE conciliacion_id=$1', [original]);
      expect(estado.rows[0]?.id).toBe(reemplazo);
    } finally { await a.query('ROLLBACK'); await b.query('ROLLBACK'); a.release(); b.release(); }
  });

  it('rollback del primero libera la UUID y el segundo genera sin replay de datos no confirmados', async () => {
    const { a, b, pidA, pidB, juntaId } = await conexiones();
    try {
      await a.query('BEGIN'); await b.query('BEGIN');
      const key = randomUUID();
      const descartado = (await generar(a, juntaId, key)).rows[0]!.id;
      const segundo = generar(b, juntaId, key);
      await esperarBloqueo(pidB, pidA);
      await a.query('ROLLBACK');
      const confirmado = (await segundo).rows[0]!;
      expect(confirmado.repetida).toBe(false);
      expect(confirmado.id).not.toBe(descartado);
      await b.query('COMMIT');
      expect((await pool.query('SELECT count(*)::int AS n FROM conciliaciones WHERE conciliacion_id=$1', [descartado])).rows[0]?.n).toBe(0);
    } finally { await a.query('ROLLBACK'); await b.query('ROLLBACK'); a.release(); b.release(); }
  });

  it('el timeout real del POST devuelve 409 y revierte sin crear UUID ni conciliación', async () => {
    const a = await pool.connect();
    const key = randomUUID();
    try {
      await a.query('BEGIN');
      await a.query("SELECT pg_advisory_xact_lock(hashtext('water7.conciliaciones'),1)");
      const r = await f.app.inject({ method: 'POST', url: '/juntas/1/conciliaciones',
        headers: { authorization: `Bearer ${await f.token()}`, 'idempotency-key': key },
        payload: { desde: '2025-01-01', hasta: '2025-01-31', origen: { tipo: 'cuenta', cuentaId },
          saldosReales: [{ cuentaId, saldoReal: '10.00' }] } });
      expect(r.statusCode, r.body).toBe(409);
      expect(r.json().error.code).toBe('OPERACION_EN_CURSO');
      expect((await pool.query('SELECT count(*)::int AS n FROM conciliaciones_idempotencia WHERE clave=$1', [key])).rows[0]?.n).toBe(0);
    } finally { await a.query('ROLLBACK'); a.release(); }
  });
});
