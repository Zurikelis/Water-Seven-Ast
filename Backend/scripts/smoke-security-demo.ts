import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const credentials = JSON.parse(await readFile(new URL('../.local/security-demo-development/credentials.json', import.meta.url), 'utf8'));
const base = `http://127.0.0.1:${Number(process.env.DEMO_PORT ?? 3001)}`;
const origin = new URL(process.env.DEMO_FRONTEND_URL ?? 'http://localhost:5174').origin;
const login = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin },
  body: JSON.stringify({ login: 'demo.admin_a', password: credentials.password }) });
assert.equal(login.status, 200, 'Login demo');
let accessToken = (await login.json()).accessToken;
const cookie = login.headers.getSetCookie()[0]?.split(';')[0];
assert.ok(cookie, 'Cookie refresh');
const get = (url: string) => fetch(`${base}${url}`, { headers: { authorization: `Bearer ${accessToken}` } });
assert.equal((await get('/auth/me')).status, 200, 'Perfil autenticado');
assert.equal((await get('/juntas/1/usuarios')).status, 200, 'Acceso a junta propia');
assert.equal((await get('/juntas/2/usuarios')).status, 403, 'Aislamiento entre juntas');
const refreshed = await fetch(`${base}/auth/refresh`, { method: 'POST', headers: { cookie, origin } });
assert.equal(refreshed.status, 200, 'Refresco de sesión');
accessToken = (await refreshed.json()).accessToken;
assert.equal((await fetch(`${base}/auth/logout`, { method: 'POST', headers: { authorization: `Bearer ${accessToken}`, origin } })).status, 200, 'Logout');
assert.equal((await get('/auth/me')).status, 401, 'JWT revocado tras logout');
console.log('Humo HTTP demo: login, perfil, junta propia, aislamiento, refresh y logout: OK.');
