import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { startFixture, type Fixture } from './helpers-integration.js';
import { deriveRoleCode } from '../src/security/role-code.js';

let f: Fixture;
beforeAll(async () => { f = await startFixture(); });
afterAll(async () => { await f.close(); });
beforeEach(async () => { await f.reset(); });

const code = async (id: number) => (await f.db.query<{ codigo: string }>('SELECT codigo FROM roles WHERE rol_id=$1', [id])).rows[0]!.codigo;

it('deriva el código del nombre: minúsculas, sin tildes, sufijo de junta y longitud máxima', () => {
  expect(deriveRoleCode('Técnico de Campo', 7, new Set())).toBe('tecnico_de_campo_j7');
  expect(deriveRoleCode('  Ñandú / Lector!! ', 1, new Set())).toBe('nandu_lector_j1');
  expect(deriveRoleCode('2do turno', 1, new Set())).toBe('rol_2do_turno_j1');
  expect(deriveRoleCode('¡¡¡', 1, new Set())).toBe('rol_j1');
  const largo = deriveRoleCode('Encargado de mantenimiento preventivo de la red', 123, new Set());
  expect(largo.length).toBeLessThanOrEqual(30);
  expect(largo).toMatch(/^[a-z][a-z0-9_]*_j123$/);
});

it('agrega sufijo si el código existe y nunca produce superadmin ni admin_j<N>', () => {
  expect(deriveRoleCode('Tesorero', 1, new Set(['tesorero_j1']))).toBe('tesorero_2_j1');
  expect(deriveRoleCode('Tesorero', 1, new Set(['tesorero_j1', 'tesorero_2_j1']))).toBe('tesorero_3_j1');
  expect(deriveRoleCode('Admin', 1, new Set())).toBe('admin_2_j1');
  expect(deriveRoleCode('ADMIN', 5, new Set(['admin_2_j5']))).toBe('admin_3_j5');
  expect(deriveRoleCode('Superadmin', 1, new Set())).toBe('superadmin_2_j1');
  for (const name of ['admin', 'Admin ', 'superadmin', 'SUPERADMIN']) {
    const value = deriveRoleCode(name, 1, new Set());
    expect(value).not.toBe('admin_j1');
    expect(value).not.toBe('superadmin');
  }
});

it('POST /roles sin code genera uno único en la junta y lo devuelve', async () => {
  const token = await f.token();
  const first = (await f.req('POST', '/roles', token, { juntaId: 1, name: 'Tesorero' }, 201)).json();
  expect(first.code).toBe('tesorero_2_j1');
  expect(await code(first.id)).toBe('tesorero_2_j1');
  const second = (await f.req('POST', '/roles', token, { juntaId: 1, name: 'Tesorero' }, 201)).json();
  expect(second.code).toBe('tesorero_3_j1');
  const admin = (await f.req('POST', '/roles', token, { juntaId: 1, name: 'Admin' }, 201)).json();
  expect(admin.code).toBe('admin_2_j1');
  const audit = await f.db.query("SELECT 1 FROM bitacora WHERE accion='CREAR_ROL' AND registro_id=$1", [String(admin.id)]);
  expect(audit.rows).toHaveLength(1);
});

it('un rol generado con nombre «admin» no hereda la guardia de administrador', async () => {
  const root = await f.token('demo.root');
  const created = (await f.req('POST', '/roles', root, { juntaId: 1, name: 'admin' }, 201)).json();
  const roles = (await f.req('GET', '/juntas/1/roles', root)).json() as { id: number; code: string }[];
  expect(roles.filter(r => r.code === 'admin_j1')).toHaveLength(1);
  expect(roles.find(r => r.id === created.id)!.code).not.toBe('admin_j1');
});

it('el mismo nombre en otra junta usa su propio sufijo de junta', async () => {
  const root = await f.token('demo.root');
  const a = (await f.req('POST', '/roles', root, { juntaId: 1, name: 'Lector' }, 201)).json();
  const b = (await f.req('POST', '/roles', root, { juntaId: 2, name: 'Lector' }, 201)).json();
  expect([a.code, b.code]).toEqual(['lector_j1', 'lector_j2']);
});

it('creaciones simultáneas con el mismo nombre no chocan', async () => {
  const token = await f.token();
  const replies = await Promise.all([1, 2, 3].map(() => f.req('POST', '/roles', token, { juntaId: 1, name: 'Cobrador' }, 201)));
  expect(new Set(replies.map(r => r.json().code)).size).toBe(3);
});

it('code explícito sigue aceptado, pero nunca superadmin ni admin_j<N>', async () => {
  const root = await f.token('demo.root');
  expect((await f.req('POST', '/roles', root, { juntaId: 1, code: 'lector', name: 'Lector' }, 201)).json().code).toBe('lector');
  await f.req('POST', '/roles', root, { juntaId: 1, code: 'superadmin', name: 'X' }, 403);
  await f.req('POST', '/roles', root, { juntaId: 1, code: 'SuperAdmin', name: 'X' }, 403);
  await f.req('POST', '/roles', root, { juntaId: 2, code: 'admin_j2', name: 'X' }, 403);
  await f.req('POST', '/roles', root, { juntaId: 1, code: 'admin_j9', name: 'X' }, 403);
});

it('PUT /roles/:id permite omitir code y sigue rechazando cambiarlo', async () => {
  const token = await f.token();
  const created = (await f.req('POST', '/roles', token, { juntaId: 1, name: 'Lector' }, 201)).json();
  const updated = (await f.req('PUT', `/roles/${created.id}`, token, { juntaId: 1, name: 'Lector general' }, 200)).json();
  expect(updated).toEqual({ id: created.id, code: 'lector_j1' });
  await f.req('PUT', `/roles/${created.id}`, token, { juntaId: 1, code: 'otro', name: 'Lector' }, 400);
});
