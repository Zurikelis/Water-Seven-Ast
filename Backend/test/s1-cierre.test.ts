import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { password, startFixture, type Fixture } from './helpers-integration.js';

let f: Fixture;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); });
afterAll(async () => { await f.close(); });

it('GET /juntas/:j/usuarios/:id devuelve la cuenta con sus roleIds', async () => {
  const admin = await f.token();
  const body = (await f.req('GET', '/juntas/1/usuarios/3', admin)).json();
  expect(body).toMatchObject({ id: 3, username: 'demo.tesorero', juntaId: 1, active: true });
  expect(body.roleIds).toHaveLength(1);
  expect(body).not.toHaveProperty('passwordHash');
});

it('GET detalle: 404 si la cuenta es de otra junta, 403 sin permiso, 401 sin token', async () => {
  const admin = await f.token();
  await f.req('GET', '/juntas/1/usuarios/4', admin, undefined, 404);
  await f.req('GET', '/juntas/1/usuarios/999', admin, undefined, 404);
  await f.req('GET', '/juntas/1/usuarios/3', await f.token('demo.tesorero'), undefined, 403);
  await f.req('GET', '/juntas/2/usuarios/4', admin, undefined, 403);
  expect((await f.app.inject('/juntas/1/usuarios/3')).statusCode).toBe(401);
});



it('V4: detalle valida identificadores y rechaza sesión de cuenta inactiva', async () => {
  const admin = await f.token();
  for (const url of ['/juntas/0/usuarios/3', '/juntas/1/usuarios/x', '/juntas/1/usuarios/2147483648']) {
    await f.req('GET', url, admin, undefined, 400);
  }
  await f.db.query("UPDATE usuarios SET estado='inactivo' WHERE usuario_id=$1", [2]);
  await f.req('GET', '/juntas/1/usuarios/3', admin, undefined, 401);
});it('reset-password por admin: nueva clave temporal, cambio obligatorio y sesiones revocadas', async () => {
  const admin = await f.token();
  const victim = await f.token('demo.tesorero');
  await f.req('POST', '/juntas/1/usuarios/3/reset-password', admin, { password: 'Otra.clave.temporal.2026' });
  await f.req('GET', '/auth/me', victim, undefined, 401);
  const old = await f.app.inject({ method: 'POST', url: '/auth/login', payload: { login: 'demo.tesorero', password } });
  expect(old.statusCode).toBe(401);
  const fresh = await f.app.inject({ method: 'POST', url: '/auth/login', payload: { login: 'demo.tesorero', password: 'Otra.clave.temporal.2026' } });
  expect(fresh.statusCode).toBe(200);
  expect(fresh.json().user.mustChangePassword).toBe(true);
  const audit = await f.db.query<{ n: number }>("SELECT count(*)::int AS n FROM bitacora WHERE accion='RESET_PASSWORD_ADMIN' AND registro_id=3");
  expect(audit.rows[0]!.n).toBe(1);
});

it('reset-password: rechaza clave corta, cuenta propia, superadmin, otra junta y falta de permiso', async () => {
  const admin = await f.token();
  await f.req('POST', '/juntas/1/usuarios/3/reset-password', admin, { password: 'corta' }, 400);
  await f.req('POST', '/juntas/1/usuarios/2/reset-password', admin, { password: 'Otra.clave.temporal.2026' }, 403);
  await f.req('POST', '/juntas/1/usuarios/1/reset-password', await f.token('demo.root'), { password: 'Otra.clave.temporal.2026' }, 409);
  await f.req('POST', '/juntas/1/usuarios/1/reset-password', admin, { password: 'Otra.clave.temporal.2026' }, 403);
  await f.req('POST', '/juntas/1/usuarios/4/reset-password', admin, { password: 'Otra.clave.temporal.2026' }, 404);
  await f.req('POST', '/juntas/1/usuarios/2/reset-password', await f.token('demo.tesorero'), { password: 'Otra.clave.temporal.2026' }, 403);
});

it('V4,V6: reset rechaza ausencia de token, junta ajena, cuenta inactiva y cuerpo inválido', async () => {
  const payload = { password: 'Otra.clave.temporal.2026' };
  expect((await f.app.inject({ method: 'POST', url: '/juntas/1/usuarios/3/reset-password', payload })).statusCode).toBe(401);
  const admin = await f.token();
  await f.req('POST', '/juntas/2/usuarios/4/reset-password', admin, payload, 403);
  await f.req('POST', '/juntas/1/usuarios/999/reset-password', admin, payload, 404);
  for (const body of [{ password: 'x'.repeat(129) }, { ...payload, extra: true }, {}]) {
    await f.req('POST', '/juntas/1/usuarios/3/reset-password', admin, body, 400);
  }
  await f.db.query("UPDATE usuarios SET estado='inactivo' WHERE usuario_id=$1", [2]);
  await f.req('POST', '/juntas/1/usuarios/3/reset-password', admin, payload, 401);
});

it('V6,V7: fallo de auditoría revierte clave, cambio obligatorio, sesiones y recuperaciones', async () => {
  const admin = await f.token();
  const victim = await f.token('demo.tesorero');
  await f.app.inject({ method: 'POST', url: '/auth/forgot-password', payload: { email: 'demo.tesorero@example.test' } });
  await f.db.exec(`CREATE FUNCTION reject_reset_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.accion='RESET_PASSWORD_ADMIN' THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_reset_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_reset_audit();`);
  try {
    const failed = await f.req('POST', '/juntas/1/usuarios/3/reset-password', admin, { password: 'Otra.clave.temporal.2026' }, 500);
    expect(failed.json()).toMatchObject({ error: { code: 'INTERNAL_ERROR' } });
    expect(failed.body).not.toContain('audit unavailable');
    expect((await f.req('GET', '/auth/me', victim)).json().user.mustChangePassword).toBe(false);
    await f.token('demo.tesorero');
    const tickets = await f.db.query<{ n: number }>('SELECT count(*)::int AS n FROM auth_recuperaciones WHERE usuario_id=$1 AND usado_en IS NULL', [3]);
    expect(tickets.rows[0]!.n).toBe(1);
    const audit = await f.db.query<{ n: number }>("SELECT count(*)::int AS n FROM bitacora WHERE accion='RESET_PASSWORD_ADMIN'");
    expect(audit.rows[0]!.n).toBe(0);
  } finally {
    await f.db.exec('DROP TRIGGER reject_reset_audit ON bitacora; DROP FUNCTION reject_reset_audit();');
  }
});it('PATCH /roles/:id/estado: superadmin desactiva un rol y sus titulares pierden acceso al instante', async () => {
  const root = await f.token('demo.root');
  const admin = await f.token();
  await f.req('GET', '/juntas/1/sectores', admin);
  const adminRole = (await f.db.query<{ id: number }>("SELECT rol_id AS id FROM roles WHERE codigo='admin_j1'")).rows[0]!.id;
  await f.req('PATCH', `/roles/${adminRole}/estado`, root, { active: false });
  await f.req('GET', '/juntas/1/sectores', admin, undefined, 403);
  await f.req('PATCH', `/roles/${adminRole}/estado`, root, { active: true });
  await f.req('GET', '/juntas/1/sectores', admin);
  const audit = await f.db.query<{ n: number }>("SELECT count(*)::int AS n FROM bitacora WHERE accion='ESTADO_ROL'");
  expect(audit.rows[0]!.n).toBe(2);
});

it('PATCH /roles/:id/estado: no desactiva superadmin, exige administrador autorizado y valida el cuerpo', async () => {
  const root = await f.token('demo.root');
  const rootRole = (await f.db.query<{ id: number }>("SELECT rol_id AS id FROM roles WHERE codigo='superadmin'")).rows[0]!.id;
  await f.req('PATCH', `/roles/${rootRole}/estado`, root, { active: false }, 403);
  await f.req('PATCH', `/roles/${rootRole}/estado`, await f.token(), { active: true }, 403);
  await f.req('PATCH', '/roles/9999/estado', root, { active: false }, 404);
  await f.req('PATCH', `/roles/${rootRole}/estado`, root, { activo: false }, 400);
});

it('V4,V5: estado de rol exige token, cuenta activa y cuerpo booleano estricto', async () => {
  const root = await f.token('demo.root');
  expect((await f.app.inject({ method: 'PATCH', url: '/roles/2/estado', payload: { active: false } })).statusCode).toBe(401);
  await f.req('PATCH', '/roles/2/estado', await f.token('demo.tesorero'), { active: false }, 403);
  for (const body of [{ active: 'false' }, {}, { active: false, juntaId: 2 }]) {
    await f.req('PATCH', '/roles/2/estado', root, body, 400);
  }
  await f.req('PATCH', '/roles/0/estado', root, { active: false }, 400);
  await f.db.query("UPDATE usuarios SET estado='inactivo' WHERE usuario_id=$1", [1]);
  await f.req('PATCH', '/roles/2/estado', root, { active: false }, 401);
});

it('V7: fallo de auditoría revierte estado del rol y conserva acceso de sus titulares', async () => {
  const root = await f.token('demo.root');
  const admin = await f.token();
  await f.db.exec(`CREATE FUNCTION reject_role_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.accion='ESTADO_ROL' THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_role_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_role_audit();`);
  try {
    await f.req('PATCH', '/roles/2/estado', root, { active: false }, 500);
    await f.req('GET', '/juntas/1/sectores', admin);
    const rows = await f.db.query<{ estado: string }>('SELECT estado FROM roles WHERE rol_id=$1', [2]);
    expect(rows.rows[0]!.estado).toBe('activo');
    const audit = await f.db.query<{ n: number }>("SELECT count(*)::int AS n FROM bitacora WHERE accion='ESTADO_ROL'");
    expect(audit.rows[0]!.n).toBe(0);
  } finally {
    await f.db.exec('DROP TRIGGER reject_role_audit ON bitacora; DROP FUNCTION reject_role_audit();');
  }
});