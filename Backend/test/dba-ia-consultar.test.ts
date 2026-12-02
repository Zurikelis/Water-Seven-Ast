import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { startFixture, type Fixture } from './helpers-integration.js';

// Script DBA del permiso ia.consultar (Asistente IA): se prueba tal como está en la solicitud, contra la referencia development.
const doc = await readFile(new URL('../../docs/solicitudes/dba/2026-12-02T02-23-31-permiso-ia-consultar.md', import.meta.url), 'utf8');
const script = doc.split('```sql')[1]!.split('```')[0]!;

let f: Fixture;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => {
  await f.reset();
  // Estado previo al script, sin importar si knownPermissions ya incluye el código.
  await f.db.exec("DELETE FROM roles_permisos WHERE permiso_id IN (SELECT permiso_id FROM permisos WHERE codigo='ia.consultar'); DELETE FROM permisos WHERE codigo='ia.consultar'");
});
afterAll(async () => { await f.close(); });

const conPermiso = async () => (await f.db.query<{ codigo: string }>(`SELECT r.codigo FROM roles r JOIN roles_permisos rp USING (rol_id)
  JOIN permisos p USING (permiso_id) WHERE p.codigo='ia.consultar' ORDER BY r.codigo`)).rows.map(r => r.codigo);

it('agrega ia.consultar solo a los admin_jN, es idempotente y sube auth_version de sus cuentas', async () => {
  const antes = (await f.db.query<{ n: string }>('SELECT count(*)::text n FROM permisos')).rows[0]!.n;
  const versiones = async () => (await f.db.query<{ usuario: string; v: number }>(
    'SELECT usuario, auth_version v FROM usuarios ORDER BY usuario')).rows;
  const v0 = await versiones();
  await f.db.exec(script);
  expect((await f.db.query<{ n: string }>('SELECT count(*)::text n FROM permisos')).rows[0]!.n).toBe(String(Number(antes) + 1));
  const admins = (await f.db.query<{ codigo: string }>("SELECT codigo FROM roles WHERE codigo='admin_j'||junta_id ORDER BY codigo")).rows.map(r => r.codigo);
  expect(admins.length).toBeGreaterThan(0);
  expect(await conPermiso()).toEqual(admins);
  const v1 = await versiones();
  for (const fila of v1) {
    const previa = v0.find(x => x.usuario === fila.usuario)!;
    if (fila.usuario.startsWith('demo.admin')) expect(fila.v).toBeGreaterThan(previa.v);
    if (fila.usuario === 'demo.tesorero') expect(fila.v).toBe(previa.v);
  }
  await f.db.exec(script);
  expect(await conPermiso()).toEqual(admins);
  expect((await f.db.query<{ n: string }>("SELECT count(*)::text n FROM permisos WHERE codigo='ia.consultar'")).rows[0]!.n).toBe('1');
});

it('el código cumple el formato del catálogo (ck_permisos_codigo y V39)', () => {
  expect('ia.consultar').toMatch(/^[a-z]+\.[a-z_]+$/);
  expect(script).not.toMatch(/\b(DROP|ALTER|CREATE|TRUNCATE|DELETE|UPDATE)\b/i);
});
