import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startFixture, type Fixture } from './helpers-integration.js';

/**
 * Informe QA del 23/11/2026: integridad de cuentas y catálogos, gasto de caja, corte de cuentas y motivo de la suspensión
 * forzada en la bitácora. Las comprobaciones de nombre son del servicio (aún no hay índices únicos normalizados en la base).
 */
describe('QA 23/11: cuentas, catálogos y bitácora', () => {
  let f: Fixture;
  beforeAll(async () => { f = await startFixture(); }, 60000);
  beforeEach(async () => { await f.reset(); });
  afterAll(async () => { await f?.close(); });

  const hoy = async () => (await f.db.query<{ d: string }>('SELECT public.fn_hoy()::text AS d')).rows[0]!.d;
  const cuenta = async (a: string, body: object) => (await f.req('POST', '/juntas/1/cuentas-bancarias', a, body, 201)).json();
  const errorDe = (r: { json: () => { error: { code: string; message: string; details?: Record<string, unknown> } } }) => r.json().error;

  it('DEF-009/010: el nombre de una cuenta no se repite (sin distinguir mayúsculas, acentos ni espacios) y el número solo lleva dígitos', async () => {
    const a = await f.token('demo.admin_a');
    const caja = await cuenta(a, { alias: 'Caja Écono', tipo: 'caja', saldoInicial: '100.00' });
    const repetida = await f.req('POST', '/juntas/1/cuentas-bancarias', a, { alias: '  CAJA econo ', tipo: 'caja' }, 409);
    expect(errorDe(repetida)).toMatchObject({ code: 'CONFLICT', message: 'Ya existe una cuenta con ese nombre en la junta', details: { campo: 'alias' } });
    // Otra junta sí puede usar el mismo nombre; la propia cuenta se puede editar con su nombre.
    await f.req('PATCH', `/juntas/1/cuentas-bancarias/${caja.cuentaId}`, a, { alias: 'CAJA ÉCONO' }, 200);
    const otra = await cuenta(a, { alias: 'Otra caja', tipo: 'caja' });
    const choque = await f.req('PATCH', `/juntas/1/cuentas-bancarias/${otra.cuentaId}`, a, { alias: 'caja econo' }, 409);
    expect(errorDe(choque).details).toEqual({ campo: 'alias' });
    // Número de cuenta con letras, espacios o guiones: 400; solo dígitos: 201.
    for (const numeroCuenta of ['ABC-letras', '1234 5678', '12-34']) {
      await f.req('POST', '/juntas/1/cuentas-bancarias', a, { alias: `Banco ${numeroCuenta}`, tipo: 'corriente', banco: 'Ficohsa', numeroCuenta, saldoInicial: '0.00' }, 400);
    }
    await f.req('POST', '/juntas/1/cuentas-bancarias', a, { alias: 'Banco bueno', tipo: 'corriente', banco: 'Ficohsa', numeroCuenta: '2100001234', saldoInicial: '0.00' }, 201);
    await f.req('PATCH', `/juntas/1/cuentas-bancarias/${otra.cuentaId}`, a, { numeroCuenta: 'ABC' }, 400);
  });

  it('DEF-011: una caja no puede quedar en negativo (ni con dos gastos que juntos la superan); una cuenta bancaria admite sobregiro', async () => {
    const a = await f.token('demo.admin_a');
    const root = await f.token('demo.root');
    const categoria = (await f.req('POST', '/juntas/1/categorias-financieras', root, { nombre: 'Gasto QA', tipo: 'egreso' }, 201)).json();
    const caja = await cuenta(a, { alias: 'Caja con saldo', tipo: 'caja', saldoInicial: '100.00' });
    const gasto = (monto: string, cuentaId: number, status: number) =>
      f.req('POST', '/juntas/1/movimientos', a, { categoriaId: categoria.categoriaId, cuentaId, monto, descripcion: 'Compra', fecha: '2026-10-15' }, status);
    const rechazo = errorDe(await gasto('150.00', caja.cuentaId, 409));
    expect(rechazo).toMatchObject({ code: 'CONFLICT', message: 'El efectivo no alcanza: la caja tiene L 100.00', details: { campo: 'monto', saldoDisponible: '100.00' } });
    await gasto('100.00', caja.cuentaId, 201); // justo lo que hay
    expect((await f.req('GET', `/juntas/1/cuentas-bancarias?estado=activo`, a)).json().find((c: { cuentaId: number }) => c.cuentaId === caja.cuentaId).saldoCalculado).toBe('0.00');
    await gasto('0.01', caja.cuentaId, 409);
    // Dos gastos simultáneos que juntos superan el saldo: solo uno pasa.
    const otra = await cuenta(a, { alias: 'Caja simultánea', tipo: 'caja', saldoInicial: '100.00' });
    const intento = () => f.app.inject({ method: 'POST', url: '/juntas/1/movimientos', headers: { authorization: `Bearer ${a}` },
      payload: { categoriaId: categoria.categoriaId, cuentaId: otra.cuentaId, monto: '70.00', descripcion: 'Compra simultánea', fecha: '2026-10-15' } });
    const respuestas = await Promise.all([intento(), intento()]);
    expect(respuestas.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    const saldo = (await f.req('GET', '/juntas/1/cuentas-bancarias?estado=activo', a)).json().find((c: { cuentaId: number }) => c.cuentaId === otra.cuentaId).saldoCalculado;
    expect(saldo).toBe('30.00');
    // Cuenta bancaria: el mismo gasto se acepta aunque deje saldo negativo.
    const banco = await cuenta(a, { alias: 'Banco con poco', tipo: 'corriente', banco: 'Ficohsa', numeroCuenta: '555500', saldoInicial: '10.00' });
    await gasto('500.00', banco.cuentaId, 201);
  });

  it('DEF-012: el corte no lista una cuenta abierta después de la fecha, salvo que ya tenga historial a esa fecha', async () => {
    const a = await f.token('demo.admin_a');
    const root = await f.token('demo.root');
    const categoria = (await f.req('POST', '/juntas/1/categorias-financieras', root, { nombre: 'Gasto corte', tipo: 'egreso' }, 201)).json();
    const sinHistorial = await cuenta(a, { alias: 'Sin historial', tipo: 'caja', saldoInicial: '100.00' });
    const conHistorial = await cuenta(a, { alias: 'Con historial', tipo: 'corriente', banco: 'Ficohsa', numeroCuenta: '777000', saldoInicial: '500.00' });
    const antigua = await cuenta(a, { alias: 'Antigua', tipo: 'caja', saldoInicial: '50.00' });
    // El trigger del DBA pone la fecha de apertura (hoy, Honduras); una cuenta anterior al trigger no la tiene.
    const fechas = (await f.db.query<{ alias: string; fecha: string | null }>('SELECT alias, fecha_apertura::text AS fecha FROM public.cuentas_bancarias WHERE alias IN (\'Sin historial\',\'Con historial\',\'Antigua\') ORDER BY alias')).rows;
    expect(fechas.map((x) => x.fecha)).toEqual([await hoy(), await hoy(), await hoy()]);
    await f.db.query('UPDATE public.cuentas_bancarias SET fecha_apertura = NULL WHERE cuenta_id = $1', [antigua.cuentaId]);
    await f.req('POST', '/juntas/1/movimientos', a, { categoriaId: categoria.categoriaId, cuentaId: conHistorial.cuentaId, monto: '25.00', descripcion: 'Movimiento anterior al corte', fecha: '2026-10-15' }, 201);
    const alias = async (corte: string) => ((await f.req('GET', `/juntas/1/saldos-bancarios/conciliacion?fechaCorte=${corte}`, a)).json() as { alias: string }[]).map((x) => x.alias);
    const alCorte = await alias('2026-10-31');
    expect(alCorte).not.toContain('Sin historial');
    expect(alCorte).toContain('Con historial');
    expect(alCorte).toContain('Antigua');
    // Con saldo registrado a esa fecha también se lista; y a la fecha de hoy todas existen.
    await f.req('POST', '/juntas/1/saldos-bancarios', a, { cuentaId: sinHistorial.cuentaId, fechaCorte: '2026-10-31', saldo: '100.00' }, 201);
    expect(await alias('2026-10-31')).toContain('Sin historial');
    expect(await alias(await hoy())).toEqual(expect.arrayContaining(['Sin historial', 'Con historial', 'Antigua']));
  });

  it('SUS-02: la bitácora entrega el motivo y si fue forzada solo en CONEXION_SUSPENDIDA, y nunca otros datos libres', async () => {
    const a = await f.token('demo.admin_a');
    const texto200 = 'x'.repeat(250);
    await f.db.query(`INSERT INTO public.bitacora(junta_id, usuario_id, accion, tabla, registro_id, detalle)
      VALUES (1, (SELECT usuario_id FROM public.usuarios WHERE usuario = 'demo.admin_a'), 'CONEXION_SUSPENDIDA', 'conexiones', 1, $1::jsonb),
             (1, (SELECT usuario_id FROM public.usuarios WHERE usuario = 'demo.admin_a'), 'EDITAR_SECTOR', 'sectores', 1, $2::jsonb)`,
      [JSON.stringify({ meses_adeudados: 5, forzada: true, motivo: texto200, secreto: 'no' }), JSON.stringify({ motivo: 'no debe salir', forzada: true })]);
    const filas = (await f.req('GET', '/juntas/1/bitacora?limit=50', a)).json() as { accion: string; detalle: Record<string, unknown> }[];
    const suspension = filas.find((x) => x.accion === 'CONEXION_SUSPENDIDA')!;
    expect(suspension.detalle.forzada).toBe(true);
    expect(suspension.detalle.motivo).toBe(texto200.slice(0, 200));
    expect(suspension.detalle).not.toHaveProperty('secreto');
    expect(suspension.detalle).not.toHaveProperty('meses_adeudados');
    const otra = filas.find((x) => x.accion === 'EDITAR_SECTOR')!;
    expect(otra.detalle).not.toHaveProperty('motivo');
    expect(otra.detalle).not.toHaveProperty('forzada');
  });
});
