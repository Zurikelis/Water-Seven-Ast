import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { abonadoBody, adelantarAlta, conexionActiva, conexionBody, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)('concurrencia HTTP entre conexiones PostgreSQL reales', () => {
  let f: Fixture;
  let ids: SeedIds;
  let actors: string[];
  beforeAll(async () => {
    f = await startFixture();
    expect(f.mode).toBe('postgres');
  }, 60_000);
  afterAll(async () => { await f?.close(); });
  beforeEach(async () => {
    await f.reset();
    ids = await seedOperacion(f.db);
    // Actores distintos: withActor bloquea la cuenta y una sola cuenta ocultaría las carreras.
    const usernames: string[] = [];
    for (let index = 0; index < 10; index++) {
      const username = `race.admin_${index}`;
      const row = (await f.db.query<{ id: number }>(`INSERT INTO usuarios
        (usuario,correo,junta_id,primer_nombre,primer_apellido,contrasena_hash,debe_cambiar_password,dni)
        SELECT $1,$2,1,'Prueba','Concurrencia',contrasena_hash,false,$3 FROM usuarios WHERE usuario_id=2
        RETURNING usuario_id AS id`, [username, `${username}@example.test`, `08011999001${String(index).padStart(2,"0")}`])).rows[0]!;
      await f.db.query('INSERT INTO usuarios_roles(usuario_id,junta_id,rol_id) VALUES($1,1,2)', [row.id]);
      usernames.push(username);
    }
    actors = await Promise.all(usernames.map(username => f.token(username)));
  });

  async function deuda() {
    const { conexionId } = await conexionActiva(f, actors[0]!, ids);
    await adelantarAlta(f.db, conexionId);
    await f.req('POST', '/juntas/1/mensualidades/generar', actors[0]!, { periodo: '2026-01-01' });
    return conexionId;
  }
  const simultaneous = (url: string, payload: object, tokens = actors, method: 'POST' | 'PATCH' = 'POST') =>
    Promise.all(tokens.map(access => f.app.inject({ method, url, headers: { authorization: `Bearer ${access}` }, payload })));

  it('a: diez pagos con recibo explícito igual confirman uno y rechazan nueve', async () => {
    const conexionId = await deuda();
    const results = await simultaneous(`/juntas/1/pagos`, { conexionId: conexionId,  monto: '10.00', metodo: 'efectivo', numeroRecibo: 'SIS-REPETIDO' });
    expect(results.map(r => r.statusCode).sort()).toEqual([201, ...Array(9).fill(409)]);
    const rows = (await f.db.query<{ n: number; total: string }>('SELECT count(*)::int AS n,sum(total)::text AS total FROM pagos')).rows;
    expect(rows).toEqual([{ n: 1, total: '10.00' }]);
    const sessions = (await f.db.query<{ n: number }>('SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database()')).rows[0]!.n;
    expect(sessions).toBeGreaterThan(2);
  });

  it('b: serie automática sin duplicados ni huecos y aplicación limitada a la deuda', async () => {
    const conexionId = await deuda();
    const results = await simultaneous(`/juntas/1/pagos`, { conexionId: conexionId,  monto: '20.00', metodo: 'efectivo' });
    expect(results.filter(r => r.statusCode === 201)).toHaveLength(7);
    expect(results.filter(r => r.statusCode === 409)).toHaveLength(3);
    const receipts = (await f.db.query<{ numero_recibo: string }>('SELECT numero_recibo FROM pagos ORDER BY numero_recibo')).rows;
    expect(receipts.map(r => r.numero_recibo)).toEqual(Array.from({ length: 7 }, (_, i) => `SIS-${String(i + 1).padStart(6, '0')}`));
    const balance = (await f.db.query<{ aplicado: string; dentro: boolean }>(`SELECT sum(pd.monto_aplicado)::text AS aplicado,
      sum(pd.monto_aplicado) <= (SELECT sum(monto) FROM cargos WHERE conexion_id=$1) AS dentro
      FROM pago_detalle pd JOIN pagos p USING(pago_id) WHERE p.conexion_id=$1 AND p.estado='registrado'`, [conexionId])).rows[0];
    expect(balance).toEqual({ aplicado: '140.00', dentro: true });
    expect((await f.db.query<{ ultimo: number }>('SELECT ultimo FROM contadores_recibo')).rows).toEqual([{ ultimo: 7 }]);
  });

  it('c: diez generaciones del mismo periodo dejan una sola mensualidad', async () => {
    const { conexionId } = await conexionActiva(f, actors[0]!, ids);
    await adelantarAlta(f.db, conexionId);
    const results = await simultaneous('/juntas/1/mensualidades/generar', { periodo: '2026-01-01' });
    expect(results.map(r => r.statusCode)).toEqual(Array(10).fill(200));
    expect(results.map(r => r.json().creadas).sort()).toEqual([...Array(9).fill(0), 1]);
    expect((await f.db.query<{ n: number }>("SELECT count(*)::int AS n FROM cargos WHERE tipo='mensualidad'")).rows).toEqual([{ n: 1 }]);
  });

  it('d: dos anulaciones simultáneas tienen un único efecto y auditoría', async () => {
    const conexionId = await deuda();
    const pago = (await f.req('POST', `/juntas/1/pagos`, actors[0]!, { conexionId: conexionId,  monto: '150.00', metodo: 'efectivo' }, 201)).json();
    const results = await simultaneous(`/juntas/1/pagos/${pago.pagoId}/anulacion`, { motivo: 'Prueba simultánea' }, actors.slice(0, 2), 'POST');
    expect(results.map(r => r.statusCode).sort()).toEqual([200, 409]);
    expect((await f.db.query<{ estado: string }>('SELECT estado FROM pagos')).rows).toEqual([{ estado: 'anulado' }]);
    expect((await f.db.query<{ estado: string }>('SELECT estado FROM cargos')).rows).toEqual([{ estado: 'pendiente' }]);
    expect((await f.db.query<{ n: number }>("SELECT count(*)::int AS n FROM bitacora WHERE accion='PAGO_ANULADO'")).rows).toEqual([{ n: 1 }]);
  });

  it('e: crear conexión y desactivar abonado nunca dejan una conexión viva con abonado inactivo', async () => {
    for (let index = 0; index < 10; index++) {
      const abonado = (await f.req('POST', '/juntas/1/abonados', actors[0]!, abonadoBody(ids, {}), 201)).json();
      const requests = [
        { method: 'PATCH' as const, url: `/juntas/1/abonados/${abonado.abonadoId}/estado`, headers: { authorization: `Bearer ${actors[0]}` }, payload: { activo: false } },
        { method: 'POST' as const, url: '/juntas/1/conexiones', headers: { authorization: `Bearer ${actors[1]}` }, payload: conexionBody(abonado.abonadoId, ids, { codigo: `RACE-${index}` }) },
      ];
      if (index % 2) requests.reverse();
      const results = await Promise.all(requests.map(request => f.app.inject(request)));
      expect(results.map(r => r.statusCode).sort()).toSatisfy((statuses: number[]) =>
        JSON.stringify(statuses) === JSON.stringify([201, 409]) || JSON.stringify(statuses) === JSON.stringify([204, 404]));
      const invalid = (await f.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM conexiones c JOIN abonados a USING(abonado_id)
        WHERE a.estado='inactivo' AND c.estado IN ('solicitada','activa','suspendida')`)).rows[0]!.n;
      expect(invalid).toBe(0);
    }
  });
});
