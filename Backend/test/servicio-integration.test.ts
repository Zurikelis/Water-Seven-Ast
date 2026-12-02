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
import { hoyMas, JPEG, PNG, WEBP, seedCalle, seedInterrupcion, seedMantenimiento } from './servicio-fixture.js';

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
async function req(method: HTTPMethods, url: string, access: string, payload?: object, status = 200) {
  const response = await app.inject({ method, url, headers: { authorization: `Bearer ${access}` }, ...(payload ? { payload } : {}) });
  expect(response.statusCode, response.body).toBe(status); return response;
}
const enHoras = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const cuenta = async (accion: string) => (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM bitacora WHERE accion=$1', [accion])).rows[0]!.n;

// ---------------- Interrupciones ----------------

it('interrupciones: alta feliz con nombres, hora de la junta y auditoría', async () => {
  const a = await token();
  const { calleId, sectorId } = await seedCalle(db, { juntaId: 1, sector: 'Norte', calle: 'Calle 1' });
  const r = (await req('POST', '/juntas/1/interrupciones', a, { calleId, motivo: 'Cambio de válvula', fechaInicio: '2026-11-12T14:30:00Z', notificada: true, medioNotificacion: 'Altavoz' }, 201)).json();
  expect(r).toEqual({ interrupcionId: expect.any(Number), calleId, calleNombre: 'Calle 1', sectorId, sectorNombre: 'Norte', motivo: 'Cambio de válvula',
    programada: true, fechaInicio: '2026-11-12T08:30:00.000000-06:00', fechaFin: null, notificada: true, medioNotificacion: 'Altavoz', usuarioId: 2 });
  expect(await cuenta('CREAR_INTERRUPCION')).toBe(1);
});

it('interrupciones: calle de otra junta 404, inactiva 409, fin anterior 400; nada se inserta', async () => {
  const a = await token();
  const ajena = await seedCalle(db, { juntaId: 2 });
  const inactiva = await seedCalle(db, { juntaId: 1, calleActiva: false });
  const sectorInactivo = await seedCalle(db, { juntaId: 1, sector: 'Viejo', sectorActivo: false });
  const propia = await seedCalle(db, { juntaId: 1 });
  const base = { motivo: 'x', fechaInicio: '2026-11-12T08:00:00-06:00' };
  expect((await req('POST', '/juntas/1/interrupciones', a, { ...base, calleId: ajena.calleId }, 404)).json().error.message).toBe('La calle no existe en esta junta');
  await req('POST', '/juntas/1/interrupciones', a, { ...base, calleId: inactiva.calleId }, 409);
  await req('POST', '/juntas/1/interrupciones', a, { ...base, calleId: sectorInactivo.calleId }, 409);
  expect((await req('POST', '/juntas/1/interrupciones', a, { ...base, calleId: propia.calleId, fechaFin: '2026-11-12T07:00:00-06:00' }, 400)).json().error.message)
    .toBe('La fecha de fin debe ser posterior al inicio');
  expect((await db.query('SELECT count(*)::int AS n FROM interrupciones')).rows[0]).toEqual({ n: 0 });
});

it('interrupciones: lista aislada, resumen independiente de filtros, filtros, q literal y orden', async () => {
  const a = await token();
  const norte = await seedCalle(db, { juntaId: 1, sector: 'Norte', calle: 'Principal' });
  const sur = await seedCalle(db, { juntaId: 1, sector: 'Sur', calle: 'Secundaria' });
  const ajena = await seedCalle(db, { juntaId: 2 });
  const enCurso = await seedInterrupcion(db, { calleId: norte.calleId, fechaInicio: enHoras(-2), notificada: false, motivo: 'Fuga 100%' });
  const futura = await seedInterrupcion(db, { calleId: sur.calleId, fechaInicio: enHoras(24), notificada: true, programada: false });
  const cerrada = await seedInterrupcion(db, { calleId: norte.calleId, fechaInicio: enHoras(-48), fechaFin: enHoras(-47), notificada: false });
  await seedInterrupcion(db, { calleId: ajena.calleId, fechaInicio: enHoras(-1) });
  const todo = (await req('GET', '/juntas/1/interrupciones', a)).json();
  expect(todo.total).toBe(3);
  expect(todo.items.map((i: { interrupcionId: number }) => i.interrupcionId)).toEqual([futura, enCurso, cerrada]);
  expect(todo.resumen).toEqual({ enCurso: 1, programadas: 1, sinNotificar: 1 });
  const abiertas = (await req('GET', '/juntas/1/interrupciones?estado=abierta', a)).json();
  expect(abiertas).toMatchObject({ total: 2, resumen: todo.resumen });
  expect((await req('GET', '/juntas/1/interrupciones?estado=cerrada', a)).json().items.map((i: { interrupcionId: number }) => i.interrupcionId)).toEqual([cerrada]);
  expect((await req('GET', '/juntas/1/interrupciones?programada=false', a)).json().total).toBe(1);
  expect((await req('GET', `/juntas/1/interrupciones?sectorId=${sur.sectorId}`, a)).json().total).toBe(1);
  expect((await req('GET', `/juntas/1/interrupciones?calleId=${norte.calleId}`, a)).json().total).toBe(2);
  expect((await req('GET', '/juntas/1/interrupciones?q=secundaria', a)).json().total).toBe(1);
  expect((await req('GET', '/juntas/1/interrupciones?q=sur', a)).json().total).toBe(1);
  expect((await req('GET', '/juntas/1/interrupciones?q=100%25', a)).json().total).toBe(1);
  expect((await req('GET', '/juntas/1/interrupciones?q=%25', a)).json().total).toBe(1);
  expect((await req('GET', '/juntas/1/interrupciones?q=_', a)).json().total).toBe(0);
  expect((await req('GET', '/juntas/1/interrupciones?limit=1&offset=1', a)).json()).toMatchObject({ total: 3, items: [{ interrupcionId: enCurso }] });
});

it('interrupciones: desde/hasta usan la fecha civil de la junta (inicio 20:00 local = día siguiente en UTC)', async () => {
  const a = await token();
  const { calleId } = await seedCalle(db, { juntaId: 1 });
  const id = await seedInterrupcion(db, { calleId, fechaInicio: '2026-11-12T20:00:00-06:00' });
  expect((await req('GET', '/juntas/1/interrupciones?desde=2026-11-12&hasta=2026-11-12', a)).json().items.map((i: { interrupcionId: number }) => i.interrupcionId)).toEqual([id]);
  expect((await req('GET', '/juntas/1/interrupciones?desde=2026-11-13', a)).json().total).toBe(0);
});

it('interrupciones: cerrar, regla de cerrada, PATCH vacío y auditoría de edición', async () => {
  const a = await token();
  const { calleId } = await seedCalle(db, { juntaId: 1 });
  const otra = await seedCalle(db, { juntaId: 1 });
  const id = await seedInterrupcion(db, { calleId, fechaInicio: '2026-11-12T08:00:00-06:00', notificada: true });
  const cerrada = (await req('PATCH', `/juntas/1/interrupciones/${id}`, a, { fechaFin: '2026-11-12T10:00:00-06:00' })).json();
  expect(cerrada.fechaFin).toBe('2026-11-12T10:00:00.000000-06:00');
  for (const cambio of [{ fechaInicio: '2026-11-12T09:00:00-06:00' }, { calleId: otra.calleId }, { fechaFin: null }]) {
    expect((await req('PATCH', `/juntas/1/interrupciones/${id}`, a, cambio, 409)).json().error.message).toBe('La interrupción ya está cerrada');
  }
  expect((await req('PATCH', `/juntas/1/interrupciones/${id}`, a, { motivo: 'Corregido', notificada: false })).json())
    .toMatchObject({ motivo: 'Corregido', notificada: false, medioNotificacion: null });
  expect((await req('PATCH', `/juntas/1/interrupciones/${id}`, a, {})).json()).toMatchObject({ motivo: 'Corregido' });
  expect(await cuenta('EDITAR_INTERRUPCION')).toBe(3);
});

it('interrupciones: si falla la auditoría no queda nada', async () => {
  const a = await token();
  const { calleId } = await seedCalle(db, { juntaId: 1 });
  await db.exec("ALTER TABLE bitacora ADD CONSTRAINT t_falla CHECK (accion <> 'CREAR_INTERRUPCION') NOT VALID");
  try {
    const r = await req('POST', '/juntas/1/interrupciones', a, { calleId, motivo: 'x', fechaInicio: '2026-11-12T08:00:00-06:00' }, 400);
    expect(r.json().error.message).toBe('Los valores no cumplen las restricciones del registro');
    expect(r.body).not.toMatch(/t_falla|bitacora|violates/i);
  } finally {
    await db.exec('ALTER TABLE bitacora DROP CONSTRAINT t_falla');
  }
  expect((await db.query('SELECT count(*)::int AS n FROM interrupciones')).rows[0]).toEqual({ n: 0 });
});

it('interrupciones: negativas', async () => {
  const { calleId } = await seedCalle(db, { juntaId: 1 });
  const ajena = await seedCalle(db, { juntaId: 2 });
  const idAjena = await seedInterrupcion(db, { calleId: ajena.calleId, fechaInicio: enHoras(-1) });
  const payload = { calleId, motivo: 'x', fechaInicio: '2026-11-12T08:00:00-06:00' };
  expect((await app.inject('/juntas/1/interrupciones')).statusCode).toBe(401);
  expect((await app.inject({ method: 'POST', url: '/juntas/1/interrupciones', payload })).statusCode).toBe(401);
  const t = await token('demo.tesorero');
  await req('GET', '/juntas/1/interrupciones', t, undefined, 403);
  await req('POST', '/juntas/1/interrupciones', t, payload, 403);
  const a = await token();
  await req('GET', '/juntas/2/interrupciones', a, undefined, 403);
  await req('POST', '/juntas/1/interrupciones', a, { ...payload, extra: 1 }, 400);
  await req('POST', '/juntas/1/interrupciones', a, { ...payload, fechaInicio: '2026-11-12T08:00:00' }, 400);
  expect((await req('PATCH', `/juntas/1/interrupciones/${idAjena}`, a, { motivo: 'x' }, 404)).json().error.message).toBe('La interrupción no existe en esta junta');
  await req('GET', '/juntas/1/interrupciones?estado=otra', a, undefined, 400);
});

// ---------------- Mantenimientos ----------------

it('mantenimientos: alta feliz con valores por defecto, sin sector y auditada; detalle aislado', async () => {
  const a = await token();
  const hoy = await hoyMas(db);
  const r = (await req('POST', '/juntas/1/mantenimientos', a, { titulo: 'Revisión de tanque', tipo: 'preventivo' }, 201)).json();
  expect(r).toEqual({ mantenimientoId: expect.any(Number), sectorId: null, sectorNombre: null, movimientoId: null, titulo: 'Revisión de tanque',
    descripcion: null, tipo: 'preventivo', fechaReporte: hoy, fechaResolucion: null, estado: 'pendiente', costo: '0.00', responsable: null,
    tieneFoto: false, usuarioId: 2 });
  expect(await cuenta('CREAR_MANTENIMIENTO')).toBe(1);
  const { sectorId } = await seedCalle(db, { juntaId: 1, sector: 'Norte' });
  expect((await req('POST', '/juntas/1/mantenimientos', a, { titulo: 'Fuga', tipo: 'correctivo', sectorId, costo: '10.5', responsable: 'Juan' }, 201)).json())
    .toMatchObject({ sectorId, sectorNombre: 'Norte', costo: '10.50', responsable: 'Juan' });
  expect((await req('GET', `/juntas/1/mantenimientos/${r.mantenimientoId}`, a)).json()).toEqual(r);
  const ajeno = await seedMantenimiento(db, { juntaId: 2 });
  expect((await req('GET', `/juntas/1/mantenimientos/${ajeno}`, a, undefined, 404)).json().error.message).toBe('El mantenimiento no existe en esta junta');
});

it('mantenimientos: sector ajeno 404, inactivo 409, fecha futura 400; nada se inserta', async () => {
  const a = await token();
  const ajeno = await seedCalle(db, { juntaId: 2 });
  const inactivo = await seedCalle(db, { juntaId: 1, sector: 'Viejo', sectorActivo: false });
  await req('POST', '/juntas/1/mantenimientos', a, { titulo: 'x', tipo: 'correctivo', sectorId: ajeno.sectorId }, 404);
  await req('POST', '/juntas/1/mantenimientos', a, { titulo: 'x', tipo: 'correctivo', sectorId: inactivo.sectorId }, 409);
  await req('POST', '/juntas/1/mantenimientos', a, { titulo: 'x', tipo: 'correctivo', fechaReporte: await hoyMas(db, 1) }, 400);
  await req('POST', '/juntas/1/mantenimientos', a, { titulo: 'x', tipo: 'correctivo', costo: '-1' }, 400);
  expect((await db.query('SELECT count(*)::int AS n FROM mantenimientos')).rows[0]).toEqual({ n: 0 });
});

it('mantenimientos: flujo pendiente → en_proceso → resuelto con fecha automática y luego cerrado', async () => {
  const a = await token();
  const id = await seedMantenimiento(db, { juntaId: 1, fechaReporte: '2026-01-10' });
  await req('PATCH', `/juntas/1/mantenimientos/${id}`, a, { estado: 'resuelto' }, 409);
  expect((await req('PATCH', `/juntas/1/mantenimientos/${id}`, a, { estado: 'en_proceso', costo: '25' })).json()).toMatchObject({ estado: 'en_proceso', costo: '25.00' });
  await req('PATCH', `/juntas/1/mantenimientos/${id}`, a, { estado: 'resuelto', fechaResolucion: '2026-01-09' }, 400);
  expect((await req('PATCH', `/juntas/1/mantenimientos/${id}`, a, { estado: 'resuelto' })).json())
    .toMatchObject({ estado: 'resuelto', fechaResolucion: await hoyMas(db) });
  expect((await req('PATCH', `/juntas/1/mantenimientos/${id}`, a, { titulo: 'otro' }, 409)).json().error.message).toBe('El mantenimiento ya está cerrado');
  const cancelable = await seedMantenimiento(db, { juntaId: 1 });
  await req('PATCH', `/juntas/1/mantenimientos/${cancelable}`, a, { estado: 'cancelado' });
  await req('PATCH', `/juntas/1/mantenimientos/${cancelable}`, a, { estado: 'pendiente' }, 409);
  await req('PATCH', `/juntas/1/mantenimientos/${id}`, a, {}, 409);
  expect(await cuenta('EDITAR_MANTENIMIENTO')).toBe(3);
});

it('mantenimientos: lista con resumen independiente de filtros, costoTotal sin cancelados, filtros y q', async () => {
  const a = await token();
  const norte = await seedCalle(db, { juntaId: 1, sector: 'Norte' });
  const m1 = await seedMantenimiento(db, { juntaId: 1, sectorId: norte.sectorId, costo: '100.00', fechaReporte: '2026-03-01', tipo: 'preventivo', responsable: 'Ana_Lopez' });
  const m2 = await seedMantenimiento(db, { juntaId: 1, estado: 'en_proceso', costo: '50.50', fechaReporte: '2026-03-05', titulo: 'Bomba' });
  const m3 = await seedMantenimiento(db, { juntaId: 1, estado: 'cancelado', costo: '999.00', fechaReporte: '2026-02-01' });
  await seedMantenimiento(db, { juntaId: 2, costo: '7.00' });
  const todo = (await req('GET', '/juntas/1/mantenimientos', a)).json();
  expect(todo.total).toBe(3);
  expect(todo.items.map((m: { mantenimientoId: number }) => m.mantenimientoId)).toEqual([m2, m1, m3]);
  expect(todo.resumen).toEqual({ pendientes: 1, enProceso: 1, resueltos: 0, costoTotal: '150.50' });
  expect(todo.items.every((m: Record<string, unknown>) => !('foto' in m))).toBe(true);
  const filtrado = (await req('GET', '/juntas/1/mantenimientos?tipo=preventivo', a)).json();
  expect(filtrado).toMatchObject({ total: 1, resumen: todo.resumen, items: [{ mantenimientoId: m1 }] });
  expect((await req('GET', '/juntas/1/mantenimientos?estado=cancelado', a)).json().total).toBe(1);
  expect((await req('GET', `/juntas/1/mantenimientos?sectorId=${norte.sectorId}`, a)).json().total).toBe(1);
  expect((await req('GET', '/juntas/1/mantenimientos?desde=2026-03-01&hasta=2026-03-04', a)).json().total).toBe(1);
  expect((await req('GET', '/juntas/1/mantenimientos?q=bomba', a)).json().total).toBe(1);
  expect((await req('GET', '/juntas/1/mantenimientos?q=norte', a)).json().total).toBe(1);
  expect((await req('GET', '/juntas/1/mantenimientos?q=a_l', a)).json().total).toBe(1);
  expect((await req('GET', '/juntas/1/mantenimientos?q=%25', a)).json().total).toBe(0);
});

it('mantenimientos: rollback y negativas', async () => {
  const a = await token();
  await db.exec("ALTER TABLE bitacora ADD CONSTRAINT t_falla CHECK (accion <> 'CREAR_MANTENIMIENTO') NOT VALID");
  try {
    const r = await req('POST', '/juntas/1/mantenimientos', a, { titulo: 'x', tipo: 'correctivo' }, 400);
    expect(r.body).not.toMatch(/t_falla|bitacora|violates/i);
  } finally {
    await db.exec('ALTER TABLE bitacora DROP CONSTRAINT t_falla');
  }
  expect((await db.query('SELECT count(*)::int AS n FROM mantenimientos')).rows[0]).toEqual({ n: 0 });
  const id = await seedMantenimiento(db, { juntaId: 1 });
  const ajeno = await seedMantenimiento(db, { juntaId: 2 });
  expect((await app.inject('/juntas/1/mantenimientos')).statusCode).toBe(401);
  const t = await token('demo.tesorero');
  await req('GET', '/juntas/1/mantenimientos', t, undefined, 403);
  await req('PATCH', `/juntas/1/mantenimientos/${id}`, t, { titulo: 'x' }, 403);
  await req('GET', '/juntas/2/mantenimientos', a, undefined, 403);
  await req('PATCH', `/juntas/1/mantenimientos/${ajeno}`, a, { titulo: 'x' }, 404);
  await req('POST', '/juntas/1/mantenimientos', a, { titulo: 'x', tipo: 'correctivo', extra: 1 }, 400);
  await req('PATCH', `/juntas/1/mantenimientos/${id}`, a, { movimientoId: 1 }, 400);
});

// ---------------- Foto ----------------

const subir = (url: string, access: string, body: Buffer, tipo: string) =>
  app.inject({ method: 'PUT', url, headers: { authorization: `Bearer ${access}`, 'content-type': tipo }, payload: body });

it('foto: subir, leer los mismos bytes con cabeceras seguras, reemplazar y tieneFoto', async () => {
  const a = await token();
  const id = await seedMantenimiento(db, { juntaId: 1 });
  const url = `/juntas/1/mantenimientos/${id}/foto`;
  expect((await req('GET', url, a, undefined, 404)).json().error.message).toBe('El mantenimiento no tiene foto');
  const put = await subir(url, a, PNG, 'image/png');
  expect(put.statusCode, put.body).toBe(204);
  const get = await app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${a}` } });
  expect(get.statusCode).toBe(200);
  expect(get.headers['content-type']).toBe('image/png');
  expect(get.headers['cache-control']).toBe('no-store');
  expect(get.headers['x-content-type-options']).toBe('nosniff');
  expect(get.rawPayload.equals(PNG)).toBe(true);
  expect((await subir(url, a, JPEG, 'image/jpeg')).statusCode).toBe(204);
  const otra = await app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${a}` } });
  expect(otra.headers['content-type']).toBe('image/jpeg');
  expect(otra.rawPayload.equals(JPEG)).toBe(true);
  expect((await req('GET', `/juntas/1/mantenimientos/${id}`, a)).json().tieneFoto).toBe(true);
  const audit = (await db.query<{ detalle: string; tabla: string; registro: string }>(
    "SELECT detalle::text AS detalle, tabla, registro_id::text AS registro FROM bitacora WHERE accion='SUBIR_FOTO_MANTENIMIENTO' ORDER BY 1")).rows;
  expect(audit).toHaveLength(2);
  expect(audit[0]).toMatchObject({ tabla: 'mantenimientos', registro: String(id) });
  expect(audit.map(r => JSON.parse(r.detalle))).toEqual(expect.arrayContaining([
    expect.objectContaining({ tipo: 'image/png', bytes: PNG.length }), expect.objectContaining({ tipo: 'image/jpeg', bytes: JPEG.length })]));
  // La imagen nunca llega a la bitácora: el detalle solo tiene tipo, tamaño y módulo.
  for (const r of audit) expect(Object.keys(JSON.parse(r.detalle)).sort()).toEqual(['bytes', 'module', 'tipo']);
});

it('foto: tipo no admitido 415, demasiado grande 413, firma falsa 400, tipo con mayúsculas y parámetros aceptado', async () => {
  const a = await token();
  const id = await seedMantenimiento(db, { juntaId: 1 });
  const url = `/juntas/1/mantenimientos/${id}/foto`;
  expect((await subir(url, a, Buffer.from('hola'), 'text/plain')).statusCode).toBe(415);
  const grande = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]);
  expect((await subir(url, a, grande, 'image/png')).statusCode).toBe(413);
  const falsa = await subir(url, a, JPEG, 'image/png');
  expect(falsa.statusCode).toBe(400);
  expect(falsa.json().error.message).toBe('El archivo no es una imagen válida');
  expect((await subir(url, a, Buffer.alloc(0), 'image/png')).statusCode).toBe(400);
  expect((await db.query<{ n: number }>('SELECT count(*)::int AS n FROM mantenimientos WHERE foto IS NOT NULL')).rows[0]!.n).toBe(0);
  const mayus = await subir(url, a, WEBP, 'image/WEBP; charset=binary');
  expect(mayus.statusCode, mayus.body).toBe(204);
});

it('foto: cerrado 409, otra junta, sin token y sin permiso', async () => {
  const a = await token();
  const resuelto = await seedMantenimiento(db, { juntaId: 1, estado: 'resuelto' });
  expect((await subir(`/juntas/1/mantenimientos/${resuelto}/foto`, a, PNG, 'image/png')).statusCode).toBe(409);
  const ajeno = await seedMantenimiento(db, { juntaId: 2 });
  expect((await subir(`/juntas/1/mantenimientos/${ajeno}/foto`, a, PNG, 'image/png')).statusCode).toBe(404);
  await req('GET', `/juntas/1/mantenimientos/${ajeno}/foto`, a, undefined, 404);
  expect((await subir(`/juntas/2/mantenimientos/${ajeno}/foto`, a, PNG, 'image/png')).statusCode).toBe(403);
  const id = await seedMantenimiento(db, { juntaId: 1 });
  const url = `/juntas/1/mantenimientos/${id}/foto`;
  expect((await app.inject({ method: 'PUT', url, headers: { 'content-type': 'image/png' }, payload: PNG })).statusCode).toBe(401);
  expect((await app.inject({ method: 'GET', url })).statusCode).toBe(401);
  const t = await token('demo.tesorero');
  expect((await subir(url, t, PNG, 'image/png')).statusCode).toBe(403);
  await req('GET', url, t, undefined, 403);
  expect((await db.query<{ n: number }>("SELECT count(*)::int AS n FROM bitacora WHERE accion='SUBIR_FOTO_MANTENIMIENTO'")).rows[0]!.n).toBe(0);
});

it('foto: si falla la auditoría la foto no queda guardada', async () => {
  const a = await token();
  const id = await seedMantenimiento(db, { juntaId: 1 });
  await db.exec("ALTER TABLE bitacora ADD CONSTRAINT t_falla CHECK (accion <> 'SUBIR_FOTO_MANTENIMIENTO') NOT VALID");
  try {
    const r = await subir(`/juntas/1/mantenimientos/${id}/foto`, a, PNG, 'image/png');
    expect(r.statusCode).toBe(400);
    expect(r.body).not.toMatch(/t_falla|bitacora|violates/i);
  } finally {
    await db.exec('ALTER TABLE bitacora DROP CONSTRAINT t_falla');
  }
  expect((await db.query<{ n: number }>('SELECT count(*)::int AS n FROM mantenimientos WHERE foto IS NOT NULL')).rows[0]!.n).toBe(0);
});

it('servicio: OpenAPI publica las 9 rutas protegidas; una ruta inexistente conserva "Ruta no encontrada:"', async () => {
  const paths = (await app.inject('/docs/json')).json().paths;
  const rutas = [['get', '/juntas/{juntaId}/interrupciones'], ['post', '/juntas/{juntaId}/interrupciones'], ['patch', '/juntas/{juntaId}/interrupciones/{registroId}'],
    ['get', '/juntas/{juntaId}/mantenimientos'], ['post', '/juntas/{juntaId}/mantenimientos'], ['get', '/juntas/{juntaId}/mantenimientos/{registroId}'],
    ['patch', '/juntas/{juntaId}/mantenimientos/{registroId}'], ['get', '/juntas/{juntaId}/mantenimientos/{registroId}/foto'],
    ['put', '/juntas/{juntaId}/mantenimientos/{registroId}/foto']] as const;
  for (const [m, p] of rutas) {
    expect(paths[p]?.[m]?.security, `${m} ${p}`).toEqual([{ bearerAuth: [] }]);
    expect(paths[p][m].tags).toEqual(['Servicio']);
  }
  const r = await app.inject('/juntas/1/servicio/no-existe');
  expect(r.statusCode).toBe(404);
  expect(r.json().error.message.startsWith('Ruta no encontrada:')).toBe(true);
});

// ---------------- Regresiones de la revisión ----------------

it('revisión: PATCH de mantenimiento con cuerpo completo y fechaResolucion null (como lo manda Frontend)', async () => {
  const a = await token();
  const { sectorId } = await seedCalle(db, { juntaId: 1, sector: 'Norte' });
  const id = await seedMantenimiento(db, { juntaId: 1, sectorId });
  const completo = { titulo: 'Fuga', descripcion: null, tipo: 'correctivo', sectorId, costo: '5', responsable: null, estado: 'en_proceso', fechaResolucion: null };
  expect((await req('PATCH', `/juntas/1/mantenimientos/${id}`, a, completo)).json()).toMatchObject({ estado: 'en_proceso', fechaResolucion: null, costo: '5.00' });
  expect((await req('PATCH', `/juntas/1/mantenimientos/${id}`, a, { ...completo, estado: 'resuelto' })).json())
    .toMatchObject({ estado: 'resuelto', fechaResolucion: await hoyMas(db) });
});

it('revisión: un sector desactivado después no impide cerrar el mantenimiento si no se cambia de sector', async () => {
  const a = await token();
  const { sectorId } = await seedCalle(db, { juntaId: 1, sector: 'Norte' });
  const id = await seedMantenimiento(db, { juntaId: 1, sectorId });
  await db.query("UPDATE sectores SET estado='inactivo' WHERE sector_id=$1", [sectorId]);
  expect((await req('PATCH', `/juntas/1/mantenimientos/${id}`, a, { sectorId, estado: 'cancelado' })).json()).toMatchObject({ estado: 'cancelado', sectorId });
  const otro = await seedMantenimiento(db, { juntaId: 1 });
  await req('PATCH', `/juntas/1/mantenimientos/${otro}`, a, { sectorId }, 409);
});

it('revisión: los instantes conservan las fracciones de segundo en respuestas y comparaciones', async () => {
  const a = await token();
  const { calleId } = await seedCalle(db, { juntaId: 1 });
  const r = (await req('POST', '/juntas/1/interrupciones', a, { calleId, motivo: 'x', fechaInicio: '2026-11-12T10:00:00.900-06:00' }, 201)).json();
  expect(Date.parse(r.fechaInicio)).toBe(Date.parse('2026-11-12T10:00:00.900-06:00'));
  expect((await req('PATCH', `/juntas/1/interrupciones/${r.interrupcionId}`, a, { fechaFin: '2026-11-12T10:00:00.500-06:00' }, 400)).json().error.message)
    .toBe('La fecha de fin debe ser posterior al inicio');
  await req('PATCH', `/juntas/1/interrupciones/${r.interrupcionId}`, a, { fechaFin: '2026-11-12T11:00:00-06:00' });
  expect((await req('PATCH', `/juntas/1/interrupciones/${r.interrupcionId}`, a, { fechaInicio: '2026-11-12T16:00:00.900Z', motivo: 'corregido' })).json().motivo).toBe('corregido');
});

it('revisión: POST de mantenimiento acepta y descarta estado pendiente y fechaResolucion null (formulario de Frontend)', async () => {
  const a = await token();
  const base = { titulo: 'Fuga', tipo: 'correctivo' };
  expect((await req('POST', '/juntas/1/mantenimientos', a, { ...base, estado: 'pendiente', fechaResolucion: null }, 201)).json())
    .toMatchObject({ estado: 'pendiente', fechaResolucion: null });
  await req('POST', '/juntas/1/mantenimientos', a, { ...base, estado: 'resuelto' }, 400);
  await req('POST', '/juntas/1/mantenimientos', a, { ...base, fechaResolucion: '2026-01-01' }, 400);
  expect((await db.query('SELECT count(*)::int AS n FROM mantenimientos')).rows[0]).toEqual({ n: 1 });
});
