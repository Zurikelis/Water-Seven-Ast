import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

let f: Fixture, ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => {
  await f.reset(); ids = await seedOperacion(f.db);
  await f.db.exec("CREATE OR REPLACE FUNCTION public.fn_hoy() RETURNS date LANGUAGE sql STABLE AS $$ SELECT date '2026-03-15' $$");
});
afterAll(async () => { await f.close(); });

const tarifaDe = async (tipo: number) => (await f.db.query<{ id: number }>('SELECT tarifa_id AS id FROM tarifas WHERE tipo_tarifa_id=$1 ORDER BY tarifa_id LIMIT 1', [tipo])).rows[0]!.id;
const estadoDe = async (id: number) => (await f.db.query<{ estado: string }>('SELECT estado FROM tarifas WHERE tarifa_id=$1', [id])).rows[0]!.estado;
const auditorias = async (id: number) => (await f.db.query("SELECT 1 FROM bitacora WHERE accion='CANCELAR_TARIFA' AND registro_id=$1", [String(id)])).rows.length;
const cancelar = (access: string, tarifa: number, body: object, status = 200, junta = 1) =>
  f.req('PATCH', `/juntas/${junta}/tarifas/${tarifa}/estado`, access, body, status);

it('cancela una tarifa sin cargos, guarda quién, cuándo y por qué, y la audita', async () => {
  const a = await f.token(), tarifa = await tarifaDe(ids.terceraEdadId);
  const body = (await cancelar(a, tarifa, { cancelada: true, motivo: '  Monto mal digitado  ' })).json();
  expect(body).toMatchObject({ tarifaId: tarifa, estado: 'cancelada', motivoCancelacion: 'Monto mal digitado' });
  expect(body.canceladaEn).toEqual(expect.any(String));
  const fila = (await f.db.query('SELECT cancelada_por IS NOT NULL AS quien FROM tarifas WHERE tarifa_id=$1', [tarifa])).rows[0];
  expect(fila).toEqual({ quien: true });
  expect(await auditorias(tarifa)).toBe(1);
  const listado = (await f.req('GET', '/juntas/1/tarifas', a)).json();
  expect(listado.find((t: { tarifaId: number }) => t.tarifaId === tarifa)).toMatchObject({ estado: 'cancelada' });
  expect(listado.find((t: { tarifaId: number }) => t.tarifaId !== tarifa)).toMatchObject({ estado: 'activa', motivoCancelacion: null, canceladaEn: null });
});

it('libera las fechas: la tarifa correcta entra en la misma vigencia y es la que se cobra', async () => {
  const a = await f.token(), { conexionId } = await conexionActiva(f, a, ids);
  await adelantarAlta(f.db, conexionId);
  const mala = await tarifaDe(ids.generalId);
  await cancelar(a, mala, { cancelada: true, motivo: 'Cargada con monto equivocado' });
  const buena = (await f.req('POST', '/juntas/1/tarifas', a, { tipoTarifaId: ids.generalId, montoMensual: 160, vigenteDesde: '2026-01-01' }, 201)).json();
  expect(buena).toMatchObject({ estado: 'activa', montoMensual: 160 });
  // Dos activas que se cruzan siguen rechazadas.
  await f.req('POST', '/juntas/1/tarifas', a, { tipoTarifaId: ids.generalId, montoMensual: 170, vigenteDesde: '2026-02-01' }, 409);
  // B5: el DNI solo coincide completo, así que la caja se busca por el código de la conexión.
  const { codigo } = (await f.db.query('SELECT codigo FROM conexiones WHERE conexion_id=$1', [conexionId])).rows[0] as { codigo: string };
  const caja = (await f.req('GET', `/juntas/1/cobros/conexiones?q=${encodeURIComponent(codigo)}`, a)).json();
  expect(caja).toHaveLength(1);
  expect(caja[0].montoMensual).toBe('160.00');
  expect((await f.req('GET', `/juntas/1/conexiones-tarifa/${conexionId}`, a)).json()).toMatchObject({ montoVigente: '160.00', vigenteDesde: '2026-01-01', tarifaSinExcepcion: { montoVigente: '160.00' } });
  const previa = (await f.req('GET', '/juntas/1/mensualidades/previa?periodo=2026-03-01', a)).json();
  expect(previa.items).toHaveLength(1);
  expect(previa.items[0].monto).toBe('160.00');
  expect((await f.req('GET', `/juntas/1/conexiones/${conexionId}/talonario`, a)).json().tarifa.montoMensual).toBe('160.00');
});

it('reemplazarVigente ignora la tarifa cancelada sin fecha final', async () => {
  const a = await f.token(), mala = await tarifaDe(ids.generalId);
  await cancelar(a, mala, { cancelada: true, motivo: 'Duplicada' });
  const nueva = (await f.req('POST', '/juntas/1/tarifas', a, { tipoTarifaId: ids.generalId, montoMensual: 155, vigenteDesde: '2026-01-01', reemplazarVigente: true }, 201)).json();
  expect(nueva).toMatchObject({ estado: 'activa', vigenteHasta: null });
  expect((await f.db.query('SELECT vigente_hasta FROM tarifas WHERE tarifa_id=$1', [mala])).rows[0]).toEqual({ vigente_hasta: null });
});

it('con cargos no anulados rechaza la cancelación sin escribir ni auditar', async () => {
  const a = await f.token(), { conexionId } = await conexionActiva(f, a, ids);
  await adelantarAlta(f.db, conexionId);
  await f.db.query("SELECT public.fn_crear_mensualidad($1, DATE '2026-02-01', 2)", [conexionId]);
  const tarifa = await tarifaDe(ids.generalId);
  expect((await cancelar(a, tarifa, { cancelada: true, motivo: 'Error' }, 409)).json().error.message).toMatch(/cargos emitidos/);
  expect(await estadoDe(tarifa)).toBe('activa');
  expect(await auditorias(tarifa)).toBe(0);
  await f.db.query("UPDATE cargos SET estado='anulado' WHERE conexion_id=$1", [conexionId]);
  expect((await cancelar(a, tarifa, { cancelada: true, motivo: 'Error' })).json().estado).toBe('cancelada');
});

it('una tarifa cancelada no se vuelve a cancelar ni se edita', async () => {
  const a = await f.token(), tarifa = await tarifaDe(ids.terceraEdadId);
  await cancelar(a, tarifa, { cancelada: true, motivo: 'Error' });
  expect((await cancelar(a, tarifa, { cancelada: true, motivo: 'Otra vez' }, 409)).json().error.message).toMatch(/ya está cancelada/);
  expect((await f.req('PATCH', `/juntas/1/tarifas/${tarifa}`, a, { montoMensual: '80.00' }, 409)).json().error.message).toMatch(/cancelada/);
  expect(await auditorias(tarifa)).toBe(1);
});

it('valida el cuerpo, la junta y el permiso', async () => {
  const a = await f.token(), tarifa = await tarifaDe(ids.terceraEdadId);
  for (const body of [{ cancelada: true }, { cancelada: true, motivo: '   ' }, { cancelada: false, motivo: 'x' }, { cancelada: true, motivo: 'x'.repeat(201) }, { cancelada: true, motivo: 'ok', extra: 1 }]) {
    await cancelar(a, tarifa, body, 400);
  }
  await cancelar(await f.token('demo.root'), tarifa, { cancelada: true, motivo: 'Error' }, 404, 2);
  await cancelar(await f.token('demo.tesorero'), tarifa, { cancelada: true, motivo: 'Error' }, 403);
  expect(await estadoDe(tarifa)).toBe('activa');
});
