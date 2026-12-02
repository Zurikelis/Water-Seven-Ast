import { readFile } from 'node:fs/promises';
import { expect,it } from 'vitest';
import { knownPermissions } from '../src/security/policy.js';
it('el catálogo tiene exactamente los 36 códigos entregados al DBA', async () => {
  const doc=await readFile(new URL('../../docs/solicitudes/dba/2026-11-13T20-00-00-carga-permisos-rbac.md',import.meta.url),'utf8');
  const insert=doc.split('INSERT INTO public.permisos (codigo, descripcion) VALUES')[1]!.split('ON CONFLICT')[0]!;
  const codes=[...insert.matchAll(/\('([a-z]+\.[a-z_]+)'/g)].map(match => match[1]);
  const nuevo=await readFile(new URL('../../docs/solicitudes/dba/2026-11-15T13-06-45-solicitud-unica-dba.md',import.meta.url),'utf8');
  const sql019=nuevo.split('INSERT INTO public.permisos')[1]!.split('ON CONFLICT')[0]!;
  codes.push(...[...sql019.matchAll(/\('([a-z]+\.[a-z_]+)'/g)].map(match=>match[1]));
  // DBA 022, respuesta confirmada 2026-11-16: el script no está versionado como carga de datos.
  codes.push('invitaciones.ver','invitaciones.crear','invitaciones.revocar');
  const docIa = await readFile(new URL('../../docs/solicitudes/dba/2026-12-02T02-23-31-permiso-ia-consultar.md', import.meta.url), 'utf8');
  const insertIa = docIa.split('INSERT INTO public.permisos (codigo, descripcion) VALUES')[1]!.split('ON CONFLICT')[0]!;
  codes.push(...[...insertIa.matchAll(/\('([a-z]+\.[a-z_]+)'/g)].map(match => match[1]));
  expect(knownPermissions).toHaveLength(36);
  expect(new Set(knownPermissions).size).toBe(36);
  for(const code of knownPermissions) expect(code).toMatch(/^[a-z]+\.[a-z_]+$/);
  expect([...knownPermissions].sort()).toEqual(codes.sort());
});
