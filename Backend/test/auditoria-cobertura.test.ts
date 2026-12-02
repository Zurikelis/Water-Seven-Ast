import { afterAll, beforeAll, expect, it } from 'vitest';
import { startFixture, type Fixture } from './helpers-integration.js';
import { coberturaAuditoria } from './auditoria-cobertura.js';
import { existsSync } from 'node:fs';
let f: Fixture;
beforeAll(async () => { f = await startFixture(); }, 60000);
afterAll(async () => { await f?.close(); });
it('toda ruta mutadora publicada tiene clasificación de auditoría explícita', async () => {
  const paths = (await f.app.inject('/docs/json')).json().paths;
  const mutaciones = Object.entries(paths).flatMap(([path, methods]) => Object.keys(methods as object)
    .filter(m => ['post', 'put', 'patch', 'delete'].includes(m)).map(m => `${m.toUpperCase()} ${path}`)).sort();
  expect(mutaciones).toEqual(coberturaAuditoria.map(c => c.ruta).sort());
  expect(new Set(coberturaAuditoria.map(c => c.ruta)).size).toBe(coberturaAuditoria.length);
  for (const item of coberturaAuditoria) {
    expect(existsSync(new URL(item.prueba, import.meta.url)), item.ruta).toBe(true);
    expect(item.tabla.length, item.ruta).toBeGreaterThan(0);
    if (item.origen === 'excepcion') expect(item.condicion?.length, item.ruta).toBeGreaterThan(20);
    else expect(item.acciones.length, item.ruta).toBeGreaterThan(0);
  }
});
