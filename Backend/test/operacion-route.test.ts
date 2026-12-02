import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError } from '../src/errors/app-error.js';
import { createGuardedRoute } from '../src/modules/operacion/operacion.route.js';
import { pageFields } from '../src/modules/operacion/operacion.schema.js';
import { startFixture, type Fixture } from './helpers-integration.js';

let f: Fixture;
const base = '/__test/juntas/1';
const sector = z.strictObject({ nombre: z.string().trim().min(1).max(60) });
const response = z.object({ id: z.number(), juntaId: z.number(), nombre: z.string() });
beforeAll(async () => {
  f = await startFixture(async (app, service) => {
    await app.register(async (api) => {
      const route = createGuardedRoute(api, service);
      const create = async (tx: import('../src/security/repository.js').SecurityTx, juntaId: number, nombre: string) =>
        (await tx.rows<{ id: number; juntaId: number; nombre: string }>(
          'INSERT INTO sectores(junta_id,nombre) VALUES($1,$2) RETURNING sector_id AS id,junta_id AS "juntaId",nombre', [juntaId, nombre]))[0]!;
      route({ method: 'POST', url: '/__test/juntas/:juntaId/sectores', tag: 'Prueba', summary: 'Crear solo en fixture', permission: 'abonados.crear',
        body: sector, response, status: 201, audit: { action: 'GUARD_CREAR', table: 'sectores', idKey: 'id' },
        work: ({ tx, juntaId }, body) => create(tx, juntaId, body.nombre) });
      route({ method: 'GET', url: '/__test/juntas/:juntaId/sectores/:registroId', tag: 'Prueba', summary: 'Detalle solo en fixture', permission: 'abonados.ver', response,
        work: async ({ tx, juntaId, registroId }) => {
          const rows = await tx.rows('SELECT sector_id AS id,junta_id AS "juntaId",nombre FROM sectores WHERE junta_id=$1 AND sector_id=$2', [juntaId, registroId]);
          if (!rows[0]) throw new AppError('NOT_FOUND', 'Sector no encontrado');
          return rows[0];
        } });
      route({ method: 'PATCH', url: '/__test/juntas/:juntaId/sectores/:registroId/estado', tag: 'Prueba', summary: 'Estado solo en fixture', permission: 'conexiones.estado',
        body: z.strictObject({ activo: z.boolean() }), response: z.null(), status: 204, audit: { action: 'GUARD_ESTADO', table: 'sectores' },
        work: async ({ tx, juntaId, registroId }, body) => {
          await tx.rows('UPDATE sectores SET estado=$3 WHERE junta_id=$1 AND sector_id=$2', [juntaId, registroId, body.activo ? 'activo' : 'inactivo']);
        } });
      route({ method: 'GET', url: '/__test/juntas/:juntaId/pagina', tag: 'Prueba', summary: 'Paginación solo en fixture', permission: 'cobros.ver',
        query: z.strictObject(pageFields), response: z.object({ limit: z.number(), offset: z.number() }), work: async (_context, _body, query) => query });
      route({ method: 'GET', url: '/__test/juntas/:juntaId/desconocido', tag: 'Prueba', summary: 'Capacidad inválida solo en fixture', permission: 'desconocido.ver',
        response: z.null(), work: async () => null });
      route({ method: 'POST', url: '/__test/juntas/:juntaId/audit-propio', tag: 'Prueba', summary: 'Auditoría propia solo en fixture', permission: 'abonados.crear',
        body: sector, response, status: 201, work: async ({ tx, actor, juntaId }, body) => {
          const row = await create(tx, juntaId, body.nombre);
          await tx.audit(actor.id, juntaId, 'GUARD_PROPIO', 'sectores', row.id, {}, 'operacion');
          return row;
        } });
      route({ method: 'POST', url: '/__test/juntas/:juntaId/fallo-trabajo', tag: 'Prueba', summary: 'Rollback solo en fixture', permission: 'abonados.crear',
        body: sector, response, audit: { action: 'GUARD_CREAR', table: 'sectores', idKey: 'id' }, work: async ({ tx, juntaId }, body) => {
          await create(tx, juntaId, body.nombre);
          throw new AppError('CONFLICT', 'Fallo de negocio de prueba');
        } });
      route({ method: 'POST', url: '/__test/juntas/:juntaId/sin-cuerpo', tag: 'Prueba', summary: 'Sin entrada solo en fixture', permission: 'abonados.crear',
        response: z.null(), status: 204, work: async () => undefined });
    });
  });
}, 60000);
beforeEach(async () => { await f.reset(); });
afterAll(async () => { await f?.close(); });

it('V4,V7,V26: fábrica autoriza permiso operativo y confirma mutación con una auditoría sin valores', async () => {
  const access = await f.token();
  const created = (await f.req('POST', `${base}/sectores`, access, { nombre: 'Centro privado' }, 201)).json();
  expect(created).toMatchObject({ juntaId: 1, nombre: 'Centro privado' });
  expect((await f.req('GET', `${base}/sectores/${created.id}`, access)).json()).toEqual(created);
  const audits = (await f.db.query<{ actor: number; junta: number; id: string; detalle: object; ip: string }>(
    'SELECT usuario_id AS actor,junta_id AS junta,registro_id::text AS id,detalle,ip_origen::text AS ip FROM bitacora WHERE accion=$1', ['GUARD_CREAR'])).rows;
  expect(audits).toHaveLength(1);
  expect(audits[0]).toMatchObject({ actor: 2, junta: 1, id: String(created.id), detalle: { module: 'operacion', fields: ['nombre'] } });
  expect(JSON.stringify(audits)).not.toContain('Centro privado');
  expect(audits[0]!.ip).toContain('127.0.0.1');
  await f.req('PATCH', `${base}/sectores/${created.id}/estado`, access, { activo: false }, 204);
  const stateAudit = (await f.db.query<{ id: string }>('SELECT registro_id::text AS id FROM bitacora WHERE accion=$1', ['GUARD_ESTADO'])).rows;
  expect(stateAudit).toEqual([{ id: String(created.id) }]);
});

it('V4,V23: rechaza token ausente o mal formado, falta de permiso, junta ajena y permiso desconocido incluso para root', async () => {
  const url = `${base}/sectores`;
  expect((await f.app.inject({ method: 'POST', url, payload: { nombre: 'No' } })).statusCode).toBe(401);
  for (const authorization of ['Basic x', 'Bearer x y', 'Bearer inválido']) {
    expect((await f.app.inject({ method: 'POST', url, headers: { authorization }, payload: { nombre: 'No' } })).statusCode).toBe(401);
  }
  await f.req('POST', url, await f.token('demo.tesorero'), { nombre: 'No' }, 403);
  const admin = await f.token();
  await f.req('POST', '/__test/juntas/2/sectores', admin, { nombre: 'No' }, 403);
  await f.req('GET', `${base}/desconocido`, await f.token('demo.root'), undefined, 403);
  await f.req('GET', '/__test/juntas/3/pagina', await f.token('demo.root'), undefined, 403);
  expect((await f.db.query<{ n: number }>('SELECT count(*)::int AS n FROM sectores')).rows[0]!.n).toBe(0);
});

it('V4: recurso de otra junta queda oculto aun para superadmin en contexto equivocado', async () => {
  const root = await f.token('demo.root');
  const other = (await f.req('POST', '/__test/juntas/2/sectores', root, { nombre: 'Otro' }, 201)).json();
  await f.req('GET', `${base}/sectores/${other.id}`, root, undefined, 404);
});

it('V4,V8: vuelve a verificar cuenta activa, cambio obligatorio y sesión revocada en cada petición', async () => {
  const admin = await f.token();
  await f.db.query('UPDATE usuarios SET debe_cambiar_password=true WHERE usuario_id=$1', [2]);
  await f.req('GET', `${base}/pagina`, admin, undefined, 401);
  await f.req('GET', `${base}/pagina`, await f.token(), undefined, 403);
  await f.db.query('UPDATE usuarios SET debe_cambiar_password=false WHERE usuario_id=$1', [2]);
  await f.db.query("UPDATE usuarios SET estado='inactivo' WHERE usuario_id=$1", [2]);
  await f.req('GET', `${base}/pagina`, admin, undefined, 401);
  await f.db.query("UPDATE usuarios SET estado='activo' WHERE usuario_id=$1", [2]);
  const fresh = await f.token();
  await f.db.query('UPDATE auth_sesiones SET revocada_en=now() WHERE usuario_id=$1', [2]);
  await f.req('GET', `${base}/pagina`, fresh, undefined, 401);
});

it('Zod valida cuerpo, params y query; paginación transforma una vez y no admite entradas ajenas', async () => {
  const access = await f.token();
  for (const body of [{ nombre: '' }, { nombre: 'A', extra: true }, { nombre: 1 }]) await f.req('POST', `${base}/sectores`, access, body, 400);
  await f.req('POST', '/__test/juntas/0/sectores', access, { nombre: 'No' }, 400);
  await f.req('GET', `${base}/sectores/x`, access, undefined, 400);
  await f.req('GET', `${base}/sectores/1?extra=1`, access, undefined, 400);
  expect((await f.req('GET', `${base}/pagina`, access)).json()).toEqual({ limit: 25, offset: 0 });
  expect((await f.req('GET', `${base}/pagina?limit=5&offset=2`, access)).json()).toEqual({ limit: 5, offset: 2 });
  for (const query of ['limit=101', 'offset=-1', 'extra=1']) await f.req('GET', `${base}/pagina?${query}`, access, undefined, 400);
  await f.req('POST', `${base}/sin-cuerpo`, access, { extra: 1 }, 400);
  await f.req('POST', `${base}/sin-cuerpo`, access, undefined, 204);
});

it('V7: fallo del trabajo revierte datos y no deja auditoría', async () => {
  await f.req('POST', `${base}/fallo-trabajo`, await f.token(), { nombre: 'No persistir' }, 409);
  expect((await f.db.query<{ n: number }>('SELECT count(*)::int AS n FROM sectores')).rows[0]!.n).toBe(0);
  expect((await f.db.query<{ n: number }>('SELECT count(*)::int AS n FROM bitacora WHERE accion=$1', ['GUARD_CREAR'])).rows[0]!.n).toBe(0);
});

it('V7: fallo de auditoría revierte la mutación y responde error seguro', async () => {
  const access = await f.token();
  await f.db.exec(`CREATE FUNCTION reject_guard_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.accion='GUARD_CREAR' THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_guard_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_guard_audit();`);
  try {
    const failed = await f.req('POST', `${base}/sectores`, access, { nombre: 'No persistir' }, 500);
    expect(failed.json()).toMatchObject({ error: { code: 'INTERNAL_ERROR' } });
    expect(failed.body).not.toContain('audit unavailable');
    expect((await f.db.query<{ n: number }>('SELECT count(*)::int AS n FROM sectores')).rows[0]!.n).toBe(0);
  } finally {
    await f.db.exec('DROP TRIGGER reject_guard_audit ON bitacora; DROP FUNCTION reject_guard_audit();');
  }
});

it('auditoría propia comparte transacción y no se duplica cuando se omite audit', async () => {
  await f.req('POST', `${base}/audit-propio`, await f.token(), { nombre: 'Propio' }, 201);
  const rows = (await f.db.query<{ accion: string }>("SELECT accion FROM bitacora WHERE accion LIKE 'GUARD_%'")).rows;
  expect(rows).toEqual([{ accion: 'GUARD_PROPIO' }]);
});

it('registro cableado preserva S1 y publica abonados protegidos', async () => {
  const spec = (await f.app.inject('/docs/json')).json();
  expect(spec.paths['/juntas/{juntaId}/usuarios/{usuarioId}'].get).toBeDefined();
  expect(spec.paths['/juntas/{juntaId}/abonados'].get.security).toEqual([{ bearerAuth: [] }]);
  const result = await f.req('GET', '/juntas/1/sectores', await f.token());
  expect(result.headers['cache-control']).toBe('no-store');
});