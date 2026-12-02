import { randomUUID } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { cabeceraConciliacionSchema, previaConciliacionRespuestaSchema, reporteConciliacionesRespuestaSchema } from '../src/modules/conciliaciones/conciliaciones.schema.js';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture } from './helpers-integration.js';
import { crearCuentaBanco, crearMovimiento } from './conciliaciones-fixture.js';
import { seedCategorias } from './finanzas-fixture.js';

let f: Fixture;
let cuentaId: number;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => {
  await f.reset();
  await seedCategorias(f.db as unknown as PGlite);
  cuentaId = await crearCuentaBanco(f.db, { juntaId: 1, banco: 'Banco integración', saldoInicial: '1000.00' });
  await f.db.query("UPDATE cuentas_bancarias SET fecha_apertura='2025-01-01' WHERE cuenta_id=$1", [cuentaId]);
});
afterAll(async () => { await f?.close(); });

const cuerpo = (extra: Record<string, unknown> = {}) => ({
  desde: '2025-01-01', hasta: '2025-01-31', origen: { tipo: 'cuenta', cuentaId },
  saldosReales: [{ cuentaId, saldoReal: '1000.00' }], ...extra,
});
const post = async (payload = cuerpo(), key = randomUUID(), usuario = 'demo.admin_a') =>
  f.app.inject({ method: 'POST', url: '/juntas/1/conciliaciones', payload,
    headers: { authorization: `Bearer ${await f.token(usuario)}`, 'idempotency-key': key } });

it('028 real: genera, lista y detalla; replay persiste sin auditoría duplicada', async () => {
  const key = randomUUID();
  const primero = await post(cuerpo(), key);
  expect(primero.statusCode, primero.body).toBe(201);
  const c = cabeceraConciliacionSchema.parse(primero.json());
  expect(c.cuentas[0]).toMatchObject({ saldoInicial: '1000.00', saldoReal: '1000.00', diferencia: '0.00' });
  const replay = await post(cuerpo(), key);
  expect(replay.statusCode, replay.body).toBe(200);
  expect(replay.json().conciliacionId).toBe(c.conciliacionId);
  expect(replay.headers['idempotent-replayed']).toBe('true');
  const eventos = await f.db.query("SELECT count(*)::int AS n FROM bitacora WHERE accion='CREAR_CONCILIACION'");
  expect(eventos.rows[0]).toEqual({ n: 1 });
  const token = await f.token();
  const historial = await f.req('GET', '/juntas/1/conciliaciones', token);
  expect(historial.json().total).toBe(1);
  const detalle = await f.req('GET', `/juntas/1/conciliaciones/${c.conciliacionId}/detalle`, token);
  expect(detalle.json()).toMatchObject({ total: 1, items: [{ tipoLinea: 'saldo_inicial', movimientoId: null }] });
});

it('B63: la caja (banco null) se concilia sola con arqueo; previa, cabecera, historial, detalle y reporte responden 200', async () => {
  const caja = (await f.db.query<{ id: number }>("INSERT INTO cuentas_bancarias(junta_id,tipo,alias) VALUES(1,'caja','Caja chica') RETURNING cuenta_id AS id")).rows[0]!.id;
  await f.db.query("UPDATE cuentas_bancarias SET fecha_apertura='2025-01-01' WHERE cuenta_id=$1", [caja]);
  const token = await f.token();
  const previa = await f.req('GET', `/juntas/1/conciliaciones/previa?tipoOrigen=cuenta&cuentaId=${caja}&desde=2025-01-01&hasta=2025-01-31`, token);
  expect(previaConciliacionRespuestaSchema.parse(previa.json()).cuentas).toEqual([expect.objectContaining({ cuentaId: caja, banco: null, activa: true })]);
  const creada = await post({ desde: '2025-01-01', hasta: '2025-01-31', origen: { tipo: 'cuenta', cuentaId: caja }, saldosReales: [{ cuentaId: caja, saldoReal: '0.00' }] });
  expect(creada.statusCode, creada.body).toBe(201);
  const c = cabeceraConciliacionSchema.parse(creada.json());
  // vw_conciliaciones_por_cuenta ya rotula la caja («Caja»); fn_conciliacion_previa la entrega null.
  expect(c.cuentas).toEqual([expect.objectContaining({ cuentaId: caja, banco: 'Caja', saldoReal: '0.00', diferencia: '0.00' })]);
  for (const url of ['/juntas/1/conciliaciones', `/juntas/1/conciliaciones/${c.conciliacionId}`,
    `/juntas/1/conciliaciones/${c.conciliacionId}/detalle`, '/juntas/1/conciliaciones/reportes?anio=2025']) await f.req('GET', url, token);
  expect(reporteConciliacionesRespuestaSchema.parse((await f.req('GET', '/juntas/1/conciliaciones/reportes?anio=2025', token)).json()).serieMensual).toHaveLength(12);
});

it('028 real: clave con otra solicitud da 409 y reemplazo exige versión explícita', async () => {
  const key = randomUUID();
  const primero = await post(cuerpo(), key);
  expect(primero.statusCode, primero.body).toBe(201);
  const id = primero.json().conciliacionId;
  const distinta = await post(cuerpo({ saldosReales: [{ cuentaId, saldoReal: '999.00' }] }), key);
  expect(distinta.statusCode, distinta.body).toBe(409);
  expect(distinta.json().error.code).toBe('CONCILIACION_CLAVE_REUTILIZADA');
  const sinVersion = await post();
  expect(sinVersion.statusCode, sinVersion.body).toBe(409);
  expect(sinVersion.json().error.details?.vigenteId).toBe(id);
  const reemplazo = await post(cuerpo({ reemplazaId: id }));
  expect(reemplazo.statusCode, reemplazo.body).toBe(201);
  const obsoleta = await post(cuerpo({ reemplazaId: id }));
  expect(obsoleta.statusCode, obsoleta.body).toBe(409);
  expect(obsoleta.json().error.code).toBe('CONCILIACION_REEMPLAZO_INVALIDO');
  // Replay tardío: no se reevalúa el reemplazo ni se crea otra versión.
  const tardio = await post(cuerpo(), key);
  expect(tardio.statusCode, tardio.body).toBe(200);
  expect(tardio.json()).toMatchObject({ conciliacionId: id, estado: 'reemplazada' });
});

it('028 real: previa conserva nulos de cuenta inactiva como aviso, no bloqueo', async () => {
  const inactiva = await crearCuentaBanco(f.db, { juntaId: 1, banco: 'Banco integración', saldoInicial: '10.00' });
  await f.db.query("UPDATE cuentas_bancarias SET estado='inactivo' WHERE cuenta_id=$1", [inactiva]);
  const query = new URLSearchParams({ desde: '2025-01-01', hasta: '2025-01-31', tipoOrigen: 'banco', banco: 'Banco integración' });
  const r = await f.req('GET', `/juntas/1/conciliaciones/previa?${query}`, await f.token());
  const previa = previaConciliacionRespuestaSchema.parse(r.json());
  expect(previa.periodo.valido).toBe(true);
  expect(previa.cuentas.find(c => c.cuentaId === inactiva)).toMatchObject({ activa: false, saldoInicial: null, saldoFinal: '10.00' });
  expect(previa.problemas).toContainEqual(expect.objectContaining({ cuentaId: inactiva, bloquea: false, problema: 'cuenta_inactiva_con_saldo' }));
});

it('028 real: reporte devuelve doce meses con cobertura y estados de datos', async () => {
  await crearMovimiento(f.db, { cuentaId, fecha: '2025-01-15', categoria: 'Otros ingresos', monto: '100.00' });
  const generado = await post(cuerpo({ saldosReales: [{ cuentaId, saldoReal: '1100.00' }] }));
  expect(generado.statusCode, generado.body).toBe(201);
  const r = await f.req('GET', '/juntas/1/conciliaciones/reportes?anio=2025', await f.token());
  const reporte = reporteConciliacionesRespuestaSchema.parse(r.json());
  expect(reporte.serieMensual).toHaveLength(12);
  expect(reporte.serieMensual[0]).toMatchObject({ mes: '2025-01', ingresos: '100.00', cobertura: { estado: 'completa' } });
  expect(reporte.serieMensual[1]?.cobertura.estado).toBe('incompleta');
});

it('028 real: CO012 por HTTP revierte cambio de banco', async () => {
  expect((await post()).statusCode).toBe(201);
  const r = await f.req('PATCH', `/juntas/1/cuentas-bancarias/${cuentaId}`, await f.token(), { banco: 'Otro banco' }, 409);
  expect(r.json().error.code).toBe('CUENTA_BANCO_CON_CONCILIACIONES');
  const banco = await f.db.query('SELECT banco FROM cuentas_bancarias WHERE cuenta_id=$1', [cuentaId]);
  expect(banco.rows[0]?.banco).toBe('Banco integración');
});

it('028 real: otro actor o nota con la misma UUID produce conflicto sin otra versión', async () => {
  const key = randomUUID();
  expect((await post(cuerpo(), key)).statusCode).toBe(201);
  await f.db.exec(`INSERT INTO roles_permisos(rol_id,permiso_id)
    SELECT 3,permiso_id FROM permisos WHERE codigo='finanzas.editar' ON CONFLICT DO NOTHING`);
  const actor = await post(cuerpo(), key, 'demo.tesorero');
  expect(actor.statusCode, actor.body).toBe(409);
  expect(actor.json().error.code).toBe('CONCILIACION_CLAVE_REUTILIZADA');
  const nota = await post(cuerpo({ saldosReales: [{ cuentaId, saldoReal: '1000.00', nota: 'Otra nota' }] }), key);
  expect(nota.statusCode, nota.body).toBe(409);
  expect(nota.json().error.code).toBe('CONCILIACION_CLAVE_REUTILIZADA');
  expect((await f.db.query('SELECT count(*)::int AS n FROM conciliaciones')).rows[0]?.n).toBe(1);
});

it('028 real: banco completo incluye sus cuentas y continuidad rechaza huecos', async () => {
  const segunda = await crearCuentaBanco(f.db, { juntaId: 1, banco: 'Banco integración', saldoInicial: '50.00' });
  const r = await post(cuerpo({ origen: { tipo: 'banco', banco: 'Banco integración' },
    saldosReales: [{ cuentaId, saldoReal: '1000.00' }, { cuentaId: segunda, saldoReal: '50.00' }] }));
  expect(r.statusCode, r.body).toBe(201);
  expect(cabeceraConciliacionSchema.parse(r.json()).cuentas).toHaveLength(2);
  const hueco = await post(cuerpo({ desde: '2025-03-01', hasta: '2025-03-31' }));
  expect(hueco.statusCode, hueco.body).toBe(409);
  expect(hueco.json().error.code).toBe('CONCILIACION_SIN_CONTINUIDAD');
});

it('028 real: fallo de auditoría revierte cabecera, detalle, saldos y UUID', async () => {
  await f.db.exec(`CREATE FUNCTION public.qa_fallar_auditoria_conciliacion() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'Fallo controlado de auditoria local'; END $$;
    CREATE TRIGGER qa_fallo_conciliacion BEFORE INSERT ON public.bitacora FOR EACH ROW
      WHEN (NEW.accion='CREAR_CONCILIACION') EXECUTE FUNCTION public.qa_fallar_auditoria_conciliacion();`);
  try {
    const r = await post();
    expect(r.statusCode, r.body).toBe(500);
    for (const table of ['conciliaciones', 'conciliaciones_detalle', 'conciliaciones_saldos_reales', 'conciliaciones_idempotencia']) {
      expect((await f.db.query(`SELECT count(*)::int AS n FROM public.${table}`)).rows[0]?.n, table).toBe(0);
    }
  } finally {
    await f.db.exec('DROP TRIGGER qa_fallo_conciliacion ON public.bitacora; DROP FUNCTION public.qa_fallar_auditoria_conciliacion();');
  }
});

it('028 real: pendientes bloquean con pagoIds; rechazado queda como aviso y no ingreso', async () => {
  const ids = await seedOperacion(f.db);
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2026-01-01' });
  const pago = (await f.req('POST', '/juntas/1/pagos', admin, { conexionId, monto: '50.00', metodo: 'transferencia',
    referenciaComprobante: 'Prueba de conciliación', fecha: '2026-01-15', cuentaId }, 201)).json();
  const payload = cuerpo({ desde: '2026-01-01', hasta: '2026-01-31' });
  const bloqueado = await post(payload);
  expect(bloqueado.statusCode, bloqueado.body).toBe(409);
  expect(bloqueado.json().error).toMatchObject({ code: 'CONCILIACION_PAGOS_PENDIENTES', details: { pagoIds: [String(pago.pagoId)] } });
  const query = new URLSearchParams({ desde: '2026-01-01', hasta: '2026-01-31', tipoOrigen: 'cuenta', cuentaId: String(cuentaId) });
  const pendiente = await f.req('GET', `/juntas/1/conciliaciones/previa?${query}`, admin);
  expect(pendiente.json().problemas).toContainEqual(expect.objectContaining({ bloquea: true, problema: 'pago_pendiente' }));
  await f.req('POST', `/juntas/1/pagos/${pago.pagoId}/verificacion`, admin, { aprobado: false });
  const rechazado = await f.req('GET', `/juntas/1/conciliaciones/previa?${query}`, admin);
  expect(rechazado.json().problemas).toContainEqual(expect.objectContaining({ bloquea: false, problema: 'pago_rechazado' }));
  const generado = await post(payload);
  expect(generado.statusCode, generado.body).toBe(201);
  expect(generado.json().saldoFinal).toBe('1000.00');
});

it('028 real: una cuenta sin fecha ni cierre conciliado sigue visible como dato desconocido', async () => {
  await f.db.query('UPDATE cuentas_bancarias SET fecha_apertura=NULL WHERE cuenta_id=$1', [cuentaId]);
  const r = await f.req('GET', '/juntas/1/conciliaciones/reportes?anio=2025', await f.token());
  expect(r.json().cuentasAlCierre).toContainEqual(expect.objectContaining({
    cuentaId, existencia: 'desconocida', saldoLibro: null, saldoReal: null, motivo: 'apertura_sin_fecha',
  }));
});
