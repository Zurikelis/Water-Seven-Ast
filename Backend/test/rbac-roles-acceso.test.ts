import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startFixture, type Fixture } from './helpers-integration.js';

/**
 * B6 (QA DEF-004, M-13, ROL-ADM-05): el servidor es la autoridad de autorización (V4, V23).
 * Un cobrador recibe en /auth/me solo sus permisos efectivos y no lee finanzas aunque Frontend no tenga guardia de rutas.
 * PERMISOS_COBRADOR es PROVISIONAL: `cobrador_jN` nace sin permisos (V57) y QA debe confirmar los que usó en ROL-ADM-05.
 */
const PERMISOS_COBRADOR = ['cobros.editar', 'cobros.ver'];

/** Lecturas de finanzas; la primera prueba exige que coincida con el OpenAPI para que una ruta nueva no quede sin probar. */
const LECTURAS_FINANZAS = [
  '/finanzas/categorias',
  '/juntas/{juntaId}/categorias-financieras',
  '/juntas/{juntaId}/cuentas-bancarias',
  '/juntas/{juntaId}/informes/gastos-por-categoria',
  '/juntas/{juntaId}/informes/recaudacion-por-concepto',
  '/juntas/{juntaId}/informes/resumen-mensual',
  '/juntas/{juntaId}/informes/resumen-trimestral',
  '/juntas/{juntaId}/mapeo-cargo-categoria',
  '/juntas/{juntaId}/movimientos',
  '/juntas/{juntaId}/movimientos/{registroId}',
  '/juntas/{juntaId}/saldos-bancarios',
  '/juntas/{juntaId}/saldos-bancarios/conciliacion',
];
const url = (path: string, juntaId = 1) => path.replace('{juntaId}', String(juntaId)).replace('{registroId}', '1');

let f: Fixture;
let cobrador: string;
let rolCobrador: number;

beforeAll(async () => {
  f = await startFixture();
  await f.reset();
  rolCobrador = (await f.db.query<{ id: number }>("INSERT INTO roles(junta_id,codigo,nombre) VALUES(1,'cobrador_j1','Cobrador') RETURNING rol_id AS id")).rows[0]!.id;
  await f.db.query('INSERT INTO roles_permisos(rol_id,permiso_id) SELECT $1,permiso_id FROM permisos WHERE codigo=ANY($2::text[])', [rolCobrador, PERMISOS_COBRADOR]);
  // demo.tesorero (usuario 3, junta 1) solo tiene tesorero_j1, que en el fixture no tiene permisos.
  await f.db.query('INSERT INTO usuarios_roles(usuario_id,junta_id,rol_id) VALUES(3,1,$1)', [rolCobrador]);
  cobrador = await f.token('demo.tesorero');
}, 60000);
afterAll(async () => { await f?.close(); });

describe('B6 · cobrador frente a finanzas', () => {
  it('la lista de lecturas de finanzas coincide con las rutas GET de Finanzas del OpenAPI', async () => {
    const spec = (await f.app.inject('/docs/json')).json() as { paths: Record<string, Record<string, { tags?: string[] }>> };
    const publicadas = Object.entries(spec.paths)
      .filter(([, methods]) => methods.get?.tags?.includes('Finanzas'))
      .map(([path]) => path).sort();
    expect(publicadas).toEqual([...LECTURAS_FINANZAS].sort());
  });

  it('/auth/me entrega exactamente los permisos efectivos del cobrador en su junta', async () => {
    const me = (await f.req('GET', '/auth/me', cobrador)).json() as { user: { superadmin: boolean }; juntas: { id: number; permissions: string[] }[] };
    expect(me.user.superadmin).toBe(false);
    expect(me.juntas).toHaveLength(1);
    expect(me.juntas[0]!.id).toBe(1);
    expect([...me.juntas[0]!.permissions].sort()).toEqual(PERMISOS_COBRADOR);
  });

  it.each(LECTURAS_FINANZAS)('GET %s → 403 sin finanzas.ver', async (path) => {
    const response = await f.req('GET', url(path), cobrador, undefined, 403);
    expect(response.json().error.code).toBe('FORBIDDEN');
  });

  it('control positivo: con cobros.ver lee pagos de su junta (200)', async () => {
    expect((await f.req('GET', '/juntas/1/pagos', cobrador)).json()).toMatchObject({ items: [], total: 0 });
  });

  it('otra junta → 403 aunque tenga cobros.ver', async () => {
    await f.req('GET', '/juntas/2/pagos', cobrador, undefined, 403);
    await f.req('GET', '/juntas/2/movimientos', cobrador, undefined, 403);
  });

  it('administrador y superadmin siguen leyendo /finanzas/categorias (200)', async () => {
    await f.req('GET', '/finanzas/categorias', await f.token());
    await f.req('GET', '/finanzas/categorias', await f.token('demo.root'));
  });

  // Última prueba: modifica el rol compartido por las anteriores.
  it('al recibir finanzas.ver, el token anterior queda inválido (401) y uno nuevo lee finanzas (200)', async () => {
    await f.db.query("INSERT INTO roles_permisos(rol_id,permiso_id) SELECT $1,permiso_id FROM permisos WHERE codigo='finanzas.ver'", [rolCobrador]);
    await f.req('GET', '/juntas/1/movimientos', cobrador, undefined, 401);
    const nuevo = await f.token('demo.tesorero');
    await f.req('GET', '/juntas/1/movimientos', nuevo);
    await f.req('GET', '/finanzas/categorias', nuevo);
    expect([...(await f.req('GET', '/auth/me', nuevo)).json().juntas[0].permissions].sort()).toEqual([...PERMISOS_COBRADOR, 'finanzas.ver'].sort());
  });
});
