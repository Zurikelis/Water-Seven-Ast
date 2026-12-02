import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import type { FastifyInstance, HTTPMethods } from 'fastify';
import { initializeDevelopmentFixture, seedDevelopmentFixture } from '../scripts/development-fixture.js';
import { poolDePruebas } from './pg-tipos.js';
import { buildApp } from '../src/app.js';
import { SecurityRepository } from '../src/security/repository.js';
import { SecurityService } from '../src/security/service.js';
import { hashPassword } from '../src/security/crypto.js';
import { reiniciarDatosDePrueba, testConfig } from './helpers.js';

// El mismo esquema que valida la respuesta en la pantalla; no se duplica el contrato.
const { dashboardRespuestaSchema } = await import(new URL('../../Frontend/src/lib/modulos/contratos.ts', import.meta.url).href);

const USUARIO = 2;
let db: PGlite, app: FastifyInstance, hash: string;
const password = 'Temporal.segura.2026!';
beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist } }); await initializeDevelopmentFixture(db); hash = await hashPassword(password);
  const service = await SecurityService.create(new SecurityRepository(poolDePruebas(db)), 'testing-secret-with-at-least-thirty-two-bytes', { async sendReset() {} });
  app = await buildApp(testConfig(), { security: { service, secureCookie: false, sameSite: 'lax', allowedOrigins: ['http://localhost:5173'], rateLimitMax: 1000 } });
  await app.ready();
}, 60000);
beforeEach(async () => { await reiniciarDatosDePrueba(db); await seedDevelopmentFixture(db, hash); });
afterAll(async () => { await app?.close(); await db?.close(); });

async function token(user = 'demo.admin_a') {
  const r = await app.inject({ method: 'POST', url: '/auth/login', payload: { login: user, password } });
  expect(r.statusCode, r.body).toBe(200); return r.json().accessToken as string;
}
async function req(method: HTTPMethods, url: string, access: string, status = 200) {
  const response = await app.inject({ method, url, headers: { authorization: `Bearer ${access}` } });
  expect(response.statusCode, response.body).toBe(status); return response;
}
const one = async <T>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0]!;
const mesActual = async () => (await one<{ m: string }>("SELECT to_char(fn_hoy(),'YYYY-MM') AS m")).m;

let dni = 1;
async function abonado(juntaId: number, nombre: string, estado = 'activo'): Promise<number> {
  const tipo = (await db.query<{ id: number }>("SELECT tipo_tarifa_id AS id FROM tipos_tarifa WHERE junta_id=$1 AND estado='activo' AND NOT requiere_tercera_edad AND NOT requiere_cisterna", [juntaId])).rows[0]
    ?? await one<{ id: number }>("INSERT INTO tipos_tarifa(junta_id,codigo,nombre) VALUES($1,'GENERAL','General') RETURNING tipo_tarifa_id AS id", [juntaId]);
  return (await one<{ id: number }>(
    `INSERT INTO abonados(junta_id,tipo_tarifa_id,dni,correo,primer_nombre,primer_apellido,estado) VALUES($1,$2,$3,$4,$5,'Prueba',$6) RETURNING abonado_id AS id`,
    [juntaId, tipo.id, String(dni).padStart(13, '0'), `abonado${dni++}@example.test`, nombre, estado])).id;
}
/** Conexión con `meses` mensualidades de `monto` vencidas y sin pagar (meses anteriores al actual). */
async function conexion(juntaId: number, codigo: string, meses: number, o: { estado?: string; monto?: string; nombre?: string; calle?: string } = {}) {
  const sector = (await db.query<{ id: number }>("SELECT sector_id AS id FROM sectores WHERE junta_id=$1 AND nombre='Centro'", [juntaId])).rows[0]
    ?? await one<{ id: number }>("INSERT INTO sectores(junta_id,nombre) VALUES($1,'Centro') RETURNING sector_id AS id", [juntaId]);
  const calle = o.calle ? (await one<{ id: number }>('INSERT INTO calles(sector_id,nombre) VALUES($1,$2) RETURNING calle_id AS id', [sector.id, o.calle])).id : null;
  const ab = await abonado(juntaId, o.nombre ?? `Abonado ${codigo}`);
  const estado = o.estado ?? 'activa';
  const id = (await one<{ id: number }>(
    `INSERT INTO conexiones(junta_id,sector_id,calle_id,abonado_id,codigo,direccion,estado,fecha_solicitud,fecha_alta)
     VALUES($1,$2,$3,$4,$5,'Dirección de prueba','activa',date '2020-01-01',date '2020-01-02') RETURNING conexion_id AS id`,
    [juntaId, sector.id, calle, ab, codigo])).id;
  for (let i = 1; i <= meses; i++) {
    await db.query(`INSERT INTO cargos(junta_id,conexion_id,tipo,periodo,monto,fecha_emision,fecha_vencimiento,usuario_id)
      SELECT $1,$2,'mensualidad',p,$5::numeric,p,p+9,$3 FROM (SELECT (date_trunc('month',fn_hoy()) - make_interval(months=>$4))::date AS p) x`,
      [juntaId, id, USUARIO, i, o.monto ?? '100.00']);
  }
  if (estado !== 'activa') await db.query('UPDATE conexiones SET estado=$2 WHERE conexion_id=$1', [id, estado]);
  return id;
}
/** Pago cuadrado (con su detalle sobre un cargo nuevo de una conexión al día), en la fecha indicada. */
async function pago(conexionId: number, fecha: string, total: string, o: { anulado?: boolean; rechazado?: boolean; verificacion?: 'pendiente' | 'verificado' } = {}) {
  await db.exec('BEGIN');
  try {
    const cargo = (await one<{ id: number }>(`INSERT INTO cargos(junta_id,conexion_id,tipo,periodo,monto,fecha_emision,fecha_vencimiento,usuario_id)
      SELECT junta_id,conexion_id,'multa',NULL,$2::numeric,$3::date,$3::date+30,$4 FROM conexiones WHERE conexion_id=$1 RETURNING cargo_id AS id`,
      [conexionId, total, fecha, USUARIO])).id;
    const p = (await one<{ id: number }>(`INSERT INTO pagos(conexion_id,numero_recibo,fecha_pago,total,metodo,referencia_comprobante,usuario_id,estado_verificacion)
      VALUES($1,$2,$3::date,$4::numeric,'transferencia','REF-1',$5,$6) RETURNING pago_id AS id`,
      [conexionId, `R-${Math.random().toString(36).slice(2, 10)}`, fecha, total, USUARIO, o.rechazado || o.verificacion ? 'pendiente' : 'no_requerida'])).id;
    await db.query('INSERT INTO pago_detalle(pago_id,conexion_id,cargo_id,monto_aplicado) VALUES($1,$2,$3,$4::numeric)', [p, conexionId, cargo, total]);
    await db.exec('COMMIT');
    if (o.verificacion === 'verificado') await db.query("UPDATE pagos SET estado_verificacion='verificado', verificado_por=$2, verificado_en=now() WHERE pago_id=$1", [p, USUARIO]);
    if (o.rechazado) await db.query("UPDATE pagos SET estado_verificacion='rechazado', verificado_por=$2, verificado_en=now() WHERE pago_id=$1", [p, USUARIO]);
    if (o.anulado) await db.query("UPDATE pagos SET estado='anulado', anulado_por=$2, anulado_en=now(), motivo_anulacion='Prueba' WHERE pago_id=$1", [p, USUARIO]);
  } catch (e) { await db.exec('ROLLBACK'); throw e; }
}

it('dashboard: indicadores, morosos con marcas y orden, y pagos por día del mes', async () => {
  const a = await token();
  const mes = await mesActual();
  const dia = (d: number) => `${mes}-${String(d).padStart(2, '0')}`;
  await abonado(1, 'Inactivo', 'inactivo');
  const A = await conexion(1, 'A-1', 3, { nombre: 'Ana', calle: 'Calle 1' });          // candidata (umbral 3)
  const B = await conexion(1, 'B-1', 1, { nombre: 'Beto', monto: '150.00' });            // morosa, no candidata
  const C = await conexion(1, 'C-1', 4, { estado: 'suspendida', nombre: 'Carla' });     // ya suspendida, supera el umbral: no cuenta como candidata
  const F = await conexion(1, 'F-1', 1, { nombre: 'Fito' });                            // su abonado se desactiva: moroso, pero no cuenta como abonado
  await db.query("UPDATE abonados SET estado='inactivo' WHERE abonado_id=(SELECT abonado_id FROM conexiones WHERE conexion_id=$1)", [F]);
  await conexion(1, 'D-1', 5, { estado: 'cancelada' });                                  // cancelada: no cuenta
  const E = await conexion(1, 'E-1', 0);                                                 // al día: recibe los pagos
  await conexion(2, 'Z-1', 4);                                                           // otra junta
  await pago(E, dia(2), '25.50'); await pago(E, dia(2), '4.50', { verificacion: 'pendiente' });
  await pago(E, dia(1), '50.00'); await pago(E, dia(1), '60.00', { verificacion: 'verificado' });
  await pago(E, dia(2), '999.00', { anulado: true }); await pago(E, dia(2), '888.00', { rechazado: true });
  const anterior = (await one<{ d: string }>("SELECT (date_trunc('month',fn_hoy()) - interval '1 day')::date::text AS d")).d;
  await pago(E, anterior, '7.00');

  const r = (await req('GET', '/juntas/1/dashboard', a)).json();
  expect(() => dashboardRespuestaSchema.parse(r)).not.toThrow();
  expect(r.mes).toBe(mes);
  expect(r.indicadores).toEqual({ abonados: 5, conexionesMorosas: 4, debenSuspenderse: 1, deudaMensualidades: '950.00' });
  expect(r.morosos).toEqual([
    { conexionId: C, conexion: 'C-1', abonado: 'Carla Prueba', calle: null, estado: 'suspendida', meses: 4, deuda: '400.00', marca: 'ya_suspendida' },
    { conexionId: A, conexion: 'A-1', abonado: 'Ana Prueba', calle: 'Calle 1', estado: 'activa', meses: 3, deuda: '300.00', marca: 'debe_suspenderse' },
    { conexionId: B, conexion: 'B-1', abonado: 'Beto Prueba', calle: null, estado: 'activa', meses: 1, deuda: '150.00', marca: null },
    { conexionId: F, conexion: 'F-1', abonado: 'Fito Prueba', calle: null, estado: 'activa', meses: 1, deuda: '100.00', marca: null },
  ]);
  expect(r.pagosPorDia).toEqual([{ fecha: dia(1), total: '110.00' }, { fecha: dia(2), total: '30.00' }]);
  const previo = (await req('GET', `/juntas/1/dashboard?mes=${anterior.slice(0, 7)}`, a)).json();
  expect(previo.pagosPorDia).toEqual([{ fecha: anterior, total: '7.00' }]);
  expect(previo.indicadores).toEqual(r.indicadores);
});

it('dashboard: solo los 10 morosos con más deuda, desempate por código; junta sin datos en cero', async () => {
  const a = await token();
  // Creadas en orden inverso: el desempate debe ser por código, no por id.
  for (let i = 12; i >= 1; i--) await conexion(1, `M-${String(i).padStart(2, '0')}`, 1, { monto: i === 5 || i === 9 ? '500.00' : '100.00' });
  const r = (await req('GET', '/juntas/1/dashboard', a)).json();
  expect(r.indicadores.conexionesMorosas).toBe(12);
  expect(r.morosos).toHaveLength(10);
  expect(r.morosos.map((m: { conexion: string }) => m.conexion)).toEqual(['M-05', 'M-09', 'M-01', 'M-02', 'M-03', 'M-04', 'M-06', 'M-07', 'M-08', 'M-10']);
  const vacia = (await req('GET', '/juntas/2/dashboard', await token('demo.admin_b'))).json();
  expect(() => dashboardRespuestaSchema.parse(vacia)).not.toThrow();
  expect(vacia).toMatchObject({ indicadores: { abonados: 0, conexionesMorosas: 0, debenSuspenderse: 0, deudaMensualidades: '0.00' }, pagosPorDia: [], morosos: [] });
});

it('dashboard: mes futuro o inválido 400; negativas de permisos', async () => {
  const a = await token();
  const siguiente = (await one<{ m: string }>("SELECT to_char(fn_hoy() + interval '1 month','YYYY-MM') AS m")).m;
  expect((await req('GET', `/juntas/1/dashboard?mes=${siguiente}`, a, 400)).json().error.message).toBe('El mes no puede ser futuro');
  await req('GET', '/juntas/1/dashboard?mes=2026-13', a, 400);
  await req('GET', '/juntas/1/dashboard?otro=1', a, 400);
  expect((await app.inject('/juntas/1/dashboard')).statusCode).toBe(401);
  await req('GET', '/juntas/1/dashboard', await token('demo.tesorero'), 403);
  await req('GET', '/juntas/2/dashboard', a, 403);
});

it('dashboard: OpenAPI y "Ruta no encontrada:" intacto', async () => {
  const p = (await app.inject('/docs/json')).json().paths['/juntas/{juntaId}/dashboard'];
  expect(p.get.security).toEqual([{ bearerAuth: [] }]);
  expect(p.get.tags).toEqual(['Dashboard']);
  const r = await app.inject('/juntas/1/dashboard/no-existe');
  expect(r.statusCode).toBe(404);
  expect(r.json().error.message.startsWith('Ruta no encontrada:')).toBe(true);
});
