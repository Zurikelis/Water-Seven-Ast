import { beforeAll, beforeEach, afterAll, expect, it } from 'vitest';
import type { HTTPMethods } from 'fastify';
import { startFixture, seedOperacion, type Fixture } from './helpers-integration.js';
let f: Fixture;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); await seedOperacion(f.db); });
afterAll(async () => { await f?.close(); });

it('V7: gasto y saldo auditan su ID propio aunque difiera de categoría y cuenta', async () => {
  const a = await f.token();
  const categoria = (await f.db.query<{ id: number }>("INSERT INTO categorias_financieras(nombre,tipo) VALUES ('Gasto T2','egreso') RETURNING categoria_id AS id")).rows[0]!.id;
  const cuenta = (await f.req('POST', '/juntas/1/cuentas-bancarias', a, { tipo: 'caja', alias: 'Segunda caja', saldoInicial: '10.00' }, 201)).json().cuentaId;
  const gasto = (await f.req('POST', '/juntas/1/movimientos', a, { categoriaId: categoria, cuentaId: cuenta, monto: '1.00', descripcion: 'Gasto T2' }, 201)).json();
  const saldo = (await f.req('POST', '/juntas/1/saldos-bancarios', a, { cuentaId: cuenta, fechaCorte: '2026-01-31', saldo: '1.00' }, 201)).json();
  const registros = (await f.db.query("SELECT accion,tabla,registro_id::text AS id FROM bitacora WHERE accion IN ('REGISTRAR_GASTO','REGISTRAR_SALDO_CORTE') ORDER BY bitacora_id")).rows;
  expect(registros).toEqual([
    { accion: 'REGISTRAR_GASTO', tabla: 'movimientos', id: String(gasto.movimientoId) },
    { accion: 'REGISTRAR_SALDO_CORTE', tabla: 'saldos_bancarios', id: String(saldo.saldoId) },
  ]);
});

for (const base of ['/juntas/1/categorias-financieras', '/finanzas/categorias']) {
  for (const operacion of ['crear', 'editar', 'estado'] as const) {
    it(`V7: ${operacion} en ${base} tiene actor, ámbito, recurso y rollback`, async () => {
      const root = await f.token('demo.root');
      const id = (await f.db.query<{ id: number }>("INSERT INTO categorias_financieras(nombre,tipo) VALUES ('Categoría T2','egreso') RETURNING categoria_id AS id")).rows[0]!.id;
      const accion = { crear: 'CREAR_CATEGORIA_FINANCIERA', editar: 'EDITAR_CATEGORIA_FINANCIERA', estado: 'ESTADO_CATEGORIA_FINANCIERA' }[operacion];
      const method: HTTPMethods = operacion === 'crear' ? 'POST' : 'PATCH';
      const url = base + (operacion === 'crear' ? '' : `/${id}${operacion === 'estado' ? '/estado' : ''}`);
      const payload = operacion === 'crear' ? { nombre: 'Nueva T2', tipo: 'egreso' } : operacion === 'editar' ? { nombre: 'Editada T2' } : { activa: false };
      const before = (await f.db.query('SELECT * FROM categorias_financieras ORDER BY categoria_id')).rows;
      await f.db.exec(`ALTER TABLE bitacora ADD CONSTRAINT t2_audit_failure CHECK (accion <> '${accion}') NOT VALID`);
      try { await f.req(method, url, root, payload, 400); }
      finally { await f.db.exec('ALTER TABLE bitacora DROP CONSTRAINT t2_audit_failure'); }
      expect((await f.db.query('SELECT * FROM categorias_financieras ORDER BY categoria_id')).rows).toEqual(before);
      const result = await f.req(method, url, root, payload, operacion === 'crear' ? 201 : operacion === 'estado' ? 204 : 200);
      const target = operacion === 'crear' ? result.json().categoriaId : id;
      expect((await f.db.query('SELECT usuario_id,junta_id,tabla,registro_id::text AS id FROM bitacora WHERE accion=$1', [accion])).rows)
        .toEqual([{ usuario_id: 1, junta_id: base.startsWith('/juntas') ? 1 : null, tabla: 'categorias_financieras', id: String(target) }]);
    });
  }
}
it('V7: cambio de estado de cuenta audita y revierte ante fallo', async () => {
  const a = await f.token();
  await f.db.exec("ALTER TABLE bitacora ADD CONSTRAINT t2_account_failure CHECK (accion <> 'ESTADO_CUENTA_BANCARIA') NOT VALID");
  try { await f.req('PATCH', '/juntas/1/cuentas-bancarias/1/estado', a, { activa: false }, 400); }
  finally { await f.db.exec('ALTER TABLE bitacora DROP CONSTRAINT t2_account_failure'); }
  expect((await f.db.query('SELECT estado FROM cuentas_bancarias WHERE cuenta_id=1')).rows[0]!.estado).toBe('activo');
  await f.req('PATCH', '/juntas/1/cuentas-bancarias/1/estado', a, { activa: false }, 204);
  expect((await f.db.query("SELECT registro_id::text AS id FROM bitacora WHERE accion='ESTADO_CUENTA_BANCARIA'")).rows).toEqual([{ id: '1' }]);
});
it('V7: mapeo usa clave textual tipoCargo, nunca ID de la categoría; rollback conserva mapeo', async () => {
  const root = await f.token('demo.root');
  const categoria = (await f.db.query<{ id: number }>("INSERT INTO categorias_financieras(nombre,tipo) VALUES ('Ingreso T2','ingreso') RETURNING categoria_id AS id")).rows[0]!.id;
  const before = (await f.db.query('SELECT * FROM mapeo_cargo_categoria ORDER BY tipo_cargo')).rows;
  await f.db.exec("ALTER TABLE bitacora ADD CONSTRAINT t2_map_failure CHECK (accion <> 'ACTUALIZAR_MAPEO_CARGO') NOT VALID");
  try { await f.req('PUT', '/juntas/1/mapeo-cargo-categoria/mensualidad', root, { categoriaId: categoria }, 400); }
  finally { await f.db.exec('ALTER TABLE bitacora DROP CONSTRAINT t2_map_failure'); }
  expect((await f.db.query('SELECT * FROM mapeo_cargo_categoria ORDER BY tipo_cargo')).rows).toEqual(before);
  await f.req('PUT', '/juntas/1/mapeo-cargo-categoria/mensualidad', root, { categoriaId: categoria });
  const audit = (await f.db.query("SELECT usuario_id,junta_id,registro_id,detalle FROM bitacora WHERE accion='ACTUALIZAR_MAPEO_CARGO'")).rows[0]!;
  expect(audit).toMatchObject({ usuario_id: 1, junta_id: 1, registro_id: null, detalle: { tipoCargo: 'mensualidad', fields: ['categoriaId'], module: 'finanzas' } });
  expect((await f.req('GET', '/juntas/1/bitacora?accion=ACTUALIZAR_MAPEO_CARGO', root)).json()[0].detalle.tipoCargo).toBe('mensualidad');
});
