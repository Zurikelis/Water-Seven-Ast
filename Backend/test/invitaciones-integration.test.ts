import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { startFixture, type Fixture } from './helpers-integration.js';
import { purgeInvitaciones } from '../src/modules/invitaciones/purge.js';
const frontend = await import(new URL('../../Frontend/src/lib/modulos/contratos-invitaciones.ts', import.meta.url).href);

let f: Fixture;
const mails: { email: string; token: string }[] = [];
let mailFails = false;
let clientNumber = 20;
let clientIp = '127.0.0.20';
beforeAll(async () => { f = await startFixture(undefined, { invitacionesMailer: { async enviar(mail) {
  if (mailFails) throw new Error('proveedor privado'); mails.push(mail);
} } }); }, 60000);
beforeEach(async () => { await f.reset(); mails.length = 0; mailFails = false; clientIp=`127.0.0.${++clientNumber}`; });
afterAll(async () => { await f.close(); });
const input = { dni: '0801199900888', firstName: 'Ana', lastName: 'Prueba', username: 'invitada', password: 'Elegida.Segura.2026!' };
const create = async (email = 'nueva@example.test', roles = [3], access?: string) => f.req('POST', '/juntas/1/invitaciones', access ?? await f.token(), { email, roleIds: roles }, 201);
const accept = (token: string, payload: object = input) => f.app.inject({ method: 'POST', url: `/invitaciones/${token}/aceptacion`, remoteAddress:clientIp, payload });
const expired = async () => {
  // Simular el paso del tiempo solo en el fixture; restaurar siempre la guardia DBA.
  await f.db.exec('ALTER TABLE invitaciones DISABLE TRIGGER trg_invitaciones_guarda');
  try { await f.db.exec("UPDATE invitaciones SET creada_en=now()-interval '10 days',expira_en=now()-interval '1 day',ultimo_envio_en=now()-interval '2 days'"); }
  finally { await f.db.exec('ALTER TABLE invitaciones ENABLE TRIGGER trg_invitaciones_guarda'); }
};

it('V65: crea sin revelar token/hash, acepta una vez, cuenta con roles y sin cambio obligatorio', async () => {
  const r = await create(), item = r.json(), token = mails[0]!.token;
  expect(frontend.invitacionEnvioSchema.parse(item).correoEnviado).toBe(true);
  frontend.invitacionesRespuestaSchema.parse((await f.req('GET', '/juntas/1/invitaciones', await f.token())).json());
  expect(item).toMatchObject({ email: 'nueva@example.test', roleIds: [3], estado: 'pendiente', correoEnviado: true });
  expect(token).toMatch(/^[\w-]{43}$/);
  const hash = (await f.db.query<{ hash: string }>('SELECT token_hash AS hash FROM invitaciones')).rows[0]!.hash;
  for (const text of [r.body, (await f.req('GET', '/juntas/1/invitaciones', await f.token())).body, JSON.stringify((await f.db.query('SELECT detalle FROM bitacora')).rows)]) {
    expect(text).not.toContain(token); expect(text).not.toContain(hash);
  }
  const publicInfo = await f.app.inject(`/invitaciones/${token}`);
  frontend.invitacionPublicaSchema.parse(publicInfo.json());
  expect(publicInfo.statusCode).toBe(200); expect(publicInfo.headers['cache-control']).toBe('no-store');
  expect(publicInfo.json()).toMatchObject({ juntaNombre: 'Demo Junta A', roles: ['Tesorero demo'] });
  expect(publicInfo.body).not.toContain('nueva@example.test');
  const responses = await Promise.all([accept(token), accept(token)]);
  expect(responses.map(r => r.statusCode).sort()).toEqual([201, 404]);
  expect(responses.find(r => r.statusCode === 201)!.json()).toEqual({ aceptada: true });
  expect(responses.find(r => r.statusCode === 201)!.headers['set-cookie']).toBeUndefined();
  expect((await f.db.query("SELECT debe_cambiar_password AS cambio FROM usuarios WHERE usuario='invitada'")).rows).toEqual([{ cambio: false }]);
  const login = await f.app.inject({ method: 'POST', url: '/auth/login', payload: { login: input.username, password: input.password } });
  expect(login.statusCode, login.body).toBe(200); expect(login.json().user.mustChangePassword).toBe(false);
  expect((await f.db.query("SELECT count(*)::int n FROM usuarios WHERE usuario='invitada'")).rows).toEqual([{ n: 1 }]);
});

it('V65: roles ajenos, superadmin, inactivos y escalada rechazados; correo existente y duplicado seguros', async () => {
  const a = await f.token();
  for (const roleIds of [[4], [1]]) await f.req('POST', '/juntas/1/invitaciones', a, { email: 'x@example.test', roleIds }, 403);
  await f.db.exec("UPDATE roles SET estado='inactivo' WHERE rol_id=3");
  await f.req('POST', '/juntas/1/invitaciones', a, { email: 'x@example.test', roleIds: [3] }, 403);
  await f.db.exec("UPDATE roles SET estado='activo' WHERE rol_id=3; INSERT INTO roles_permisos SELECT 3,permiso_id FROM permisos WHERE codigo='invitaciones.crear'");
  await f.req('POST', '/juntas/1/invitaciones', await f.token('demo.tesorero'), { email: 'x@example.test', roleIds: [2] }, 403);
  const existing = await f.req('POST', '/juntas/1/invitaciones', a, { email: 'demo.root@example.test', roleIds: [3] }, 409);
  expect(existing.json().error.code).toBe('INVITACION_EMAIL_EXISTENTE');
  await create();
  const duplicate = await f.req('POST', '/juntas/1/invitaciones', a, { email: 'NUEVA@example.test', roleIds: [3] }, 409);
  expect(duplicate.json().error.code).toBe('INVITACION_PENDIENTE_EXISTENTE');
  await expired(); await create();
  expect((await f.db.query('SELECT estado FROM invitaciones ORDER BY invitacion_id')).rows).toEqual([{ estado: 'revocada' }, { estado: 'pendiente' }]);
});

it('V65: lista paginada, vencida calculada, q literal, resumen global y aislamiento', async () => {
  await create('literal_%@example.test'); await expired(); await create('otra@example.test');
  const a = await f.token();
  const data = (await f.req('GET', '/juntas/1/invitaciones?estado=vencida&q=%25&limit=1', a)).json();
  expect(data.total).toBe(1); expect(data.items[0].email).toBe('literal_%@example.test');
  expect(data.resumen).toEqual({ pendientes: 1, vencidas: 1, aceptadas: 0, revocadas: 0, total: 2 });
  const empty = (await f.req('GET', '/juntas/1/invitaciones?estado=vencida&offset=99', a)).json();
  expect(empty.items).toEqual([]); expect(empty.total).toBe(1); expect(empty.resumen).toEqual(data.resumen);
  expect((await f.req('GET', '/juntas/2/invitaciones', await f.token('demo.root'))).json().total).toBe(0);
});

it('V65: reenvío rota token, espera 60 segundos y respeta cinco reenvíos; revocación terminal', async () => {
  const id = (await create()).json().invitacionId, a = await f.token(), old = mails[0]!.token;
  await f.req('POST', `/juntas/1/invitaciones/${id}/reenvio`, a, {}, 429);
  for (let i = 0; i < 5; i++) {
    await f.db.exec("UPDATE invitaciones SET ultimo_envio_en=now()-interval '61 seconds'");
    expect((await f.req('POST', `/juntas/1/invitaciones/${id}/reenvio`, a, {})).json().envios).toBe(i + 2);
  }
  expect((await f.app.inject(`/invitaciones/${old}`)).json().error.code).toBe('INVITACION_INVALIDA');
  await f.req('POST', `/juntas/1/invitaciones/${id}/reenvio`, a, {}, 409);
  await f.req('POST', `/juntas/1/invitaciones/${id}/revocacion`, a, {});
  await f.req('POST', `/juntas/1/invitaciones/${id}/revocacion`, a, {}, 409);
  await f.req('POST', `/juntas/1/invitaciones/${id}/reenvio`, a, {}, 409);
  const revoked = await f.app.inject(`/invitaciones/${mails.at(-1)!.token}`);
  const unknown = await f.app.inject(`/invitaciones/${randomBytes(32).toString('base64url')}`);
  expect(revoked.body).toBe(unknown.body);
});

it('V65: enlaces inválidos genéricos, cuerpo estricto, DNI y usuario duplicados, roles desactivados', async () => {
  await create(); const token = mails[0]!.token;
  for (const password of ['corta', 'x'.repeat(129)]) expect((await accept(token, { ...input, password })).statusCode).toBe(400);
  expect((await accept(token, { ...input, extra: true })).statusCode).toBe(400);
  expect((await accept(token, { ...input, dni: '0801199900001' })).statusCode).toBe(409);
  const username = await accept(token, { ...input, username: 'demo.root' });
  expect(username.statusCode).toBe(409); expect(username.json().error.code).toBe('USUARIO_EN_USO');
  const normalized = await accept(token, { ...input, username: '  DEMO.ROOT  ' });
  expect(normalized.statusCode).toBe(409); expect(normalized.json().error.code).toBe('USUARIO_EN_USO');
  await f.db.exec("UPDATE roles SET estado='inactivo' WHERE rol_id=3");
  expect((await accept(token)).statusCode).toBe(409);
  await f.db.exec("UPDATE roles SET estado='activo' WHERE rol_id=3");
  await expired();
  const expiredResponse = await f.app.inject(`/invitaciones/${token}`);
  expect(expiredResponse.body).toBe((await f.app.inject('/invitaciones/invalido')).body);
  expect((await accept(token)).json().error.code).toBe('INVITACION_INVALIDA');
});

it('V65: fallos de correo posteriores al commit no revierten invitación; auditoría fallida revierte todas las mutaciones', async () => {
  mailFails = true;
  const item = (await create()).json(); expect(item.correoEnviado).toBe(false); mailFails = false;
  await f.db.exec(`CREATE FUNCTION reject_inv_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.accion LIKE '%INVITACION' THEN RAISE EXCEPTION 'auditoría privada'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER reject_inv_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_inv_audit()`);
  try {
    const a = await f.token();
    await f.req('POST', '/juntas/1/invitaciones', a, { email: 'fallo@example.test', roleIds: [3] }, 500);
    await f.db.exec("UPDATE invitaciones SET ultimo_envio_en=now()-interval '61 seconds'");
    await f.req('POST', `/juntas/1/invitaciones/${item.invitacionId}/reenvio`, a, {}, 500);
    await f.req('POST', `/juntas/1/invitaciones/${item.invitacionId}/revocacion`, a, {}, 500);
    expect((await f.db.query('SELECT estado,envios FROM invitaciones')).rows).toEqual([{ estado: 'pendiente', envios: 1 }]);
  } finally { await f.db.exec('DROP TRIGGER reject_inv_audit ON bitacora; DROP FUNCTION reject_inv_audit()'); }
  await f.req('POST', `/juntas/1/invitaciones/${item.invitacionId}/reenvio`, await f.token(), {});
  await f.db.exec("CREATE FUNCTION reject_accept_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.accion='ACEPTAR_INVITACION' THEN RAISE EXCEPTION 'privado'; END IF; RETURN NEW; END $$; CREATE TRIGGER reject_accept_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_accept_audit()");
  try { expect((await accept(mails.at(-1)!.token)).statusCode).toBe(500); expect((await f.db.query("SELECT 1 FROM usuarios WHERE usuario='invitada'")).rows).toEqual([]); }
  finally { await f.db.exec('DROP TRIGGER reject_accept_audit ON bitacora; DROP FUNCTION reject_accept_audit()'); }
});

it('V65: permisos por ruta y OpenAPI público/protegido', async () => {
  const id = (await create()).json().invitacionId;
  for (const [method, path] of [['GET', ''], ['POST', ''], ['POST', `/${id}/reenvio`], ['POST', `/${id}/revocacion`]] as const) {
    const payload = method === 'GET' ? undefined : path ? {} : { email: 'x@example.test', roleIds: [3] };
    const url = '/juntas/1/invitaciones' + path;
    expect((await f.app.inject({ method, url, ...(payload ? { payload } : {}) })).statusCode).toBe(401);
    await f.req(method, url, await f.token('demo.tesorero'), payload, 403);
    await f.req(method, url.replace('/juntas/1/', '/juntas/2/'), await f.token(), payload, 403);
  }
  const paths = (await f.app.inject('/docs/json')).json().paths;
  expect(paths['/juntas/{juntaId}/invitaciones'].get.security).toEqual([{ bearerAuth: [] }]);
  expect(paths['/invitaciones/{token}'].get.security ?? []).toEqual([]);
});

it('V65: tasa pública GET 20 y aceptación 10 por IP', async () => {
  const token = randomBytes(32).toString('base64url');
  for (let i = 0; i < 21; i++) expect((await f.app.inject({ url: `/invitaciones/${token}`, remoteAddress: '127.0.0.8' })).statusCode).toBe(i === 20 ? 429 : 404);
  for (let i = 0; i < 11; i++) expect((await f.app.inject({ method: 'POST', url: `/invitaciones/${token}/aceptacion`, remoteAddress: '127.0.0.9', payload: input })).statusCode).toBe(i === 10 ? 429 : 404);
});

it.each([['IV002',409,'INVITACION_EMAIL_EXISTENTE'],['IV003',400,'BAD_REQUEST'],['IV004',409,'USUARIO_EN_USO'],['IV005',409,'CONFLICT']] as const)('V65: traduce %s sin detalles internos ni cuenta parcial',async(code,status,errorCode)=>{
  await create();
  await f.db.exec(`CREATE FUNCTION reject_inv_code() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'detalle privado' USING ERRCODE='${code}'; END $$;
    CREATE TRIGGER reject_inv_code BEFORE INSERT ON usuarios FOR EACH ROW EXECUTE FUNCTION reject_inv_code()`);
  try {
    const r=await accept(mails[0]!.token); expect(r.statusCode).toBe(status); expect(r.json().error.code).toBe(errorCode); expect(r.body).not.toContain('detalle privado');
    expect((await f.db.query("SELECT 1 FROM usuarios WHERE usuario='invitada'")).rows).toEqual([]);
    expect((await f.db.query('SELECT estado FROM vw_invitaciones')).rows).toEqual([{estado:'pendiente'}]);
  } finally {await f.db.exec('DROP TRIGGER reject_inv_code ON usuarios; DROP FUNCTION reject_inv_code()');}
});

it('V65: purga solo pendientes vencidas hace más de 90 días; conserva recientes y finales', async () => {
  const old=(await create('vieja@example.test')).json().invitacionId;
  const recent=(await create('reciente@example.test')).json().invitacionId;
  const revoked=(await create('revocada@example.test')).json().invitacionId;
  await f.req('POST',`/juntas/1/invitaciones/${revoked}/revocacion`,await f.token(),{});
  await create('aceptada@example.test');
  expect((await accept(mails.at(-1)!.token)).statusCode).toBe(201);
  await f.db.exec('ALTER TABLE invitaciones DISABLE TRIGGER trg_invitaciones_guarda');
  try {
    await f.db.query("UPDATE invitaciones SET creada_en=now()-interval '110 days',expira_en=now()-interval '100 days' WHERE invitacion_id=$1",[old]);
    await f.db.query("UPDATE invitaciones SET creada_en=now()-interval '30 days',expira_en=now()-interval '20 days' WHERE invitacion_id=$1",[recent]);
  } finally {await f.db.exec('ALTER TABLE invitaciones ENABLE TRIGGER trg_invitaciones_guarda');}
  expect(await purgeInvitaciones(f.db)).toBe(1);
  expect((await f.db.query<{ id: number }>('SELECT invitacion_id::int AS id FROM invitaciones ORDER BY invitacion_id')).rows.map(r=>r.id)).not.toContain(old);
  expect((await f.db.query('SELECT estado FROM vw_invitaciones ORDER BY invitacion_id')).rows).toEqual([{estado:'vencida'},{estado:'revocada'},{estado:'aceptada'}]);
});
