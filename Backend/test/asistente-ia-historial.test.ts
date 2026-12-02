import type { FastifyInstance, HTTPMethods } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { purgeConversacionesIa } from '../src/modules/asistente-ia/purge.js';
import type { SecurityService } from '../src/security/service.js';
import { startFixture, type Fixture } from './helpers-integration.js';
import { testConfig } from './helpers.js';

const base = (junta = 1) => `/juntas/${junta}/asistente-ia`;
const lista = `${base()}/conversaciones`;
const detalle = (id: string) => `${lista}/${id}`;
const pregunta = '¿Cuántos abonados hay?';
const enviar = vi.fn<typeof fetch>();
let f: Fixture;
let app: FastifyInstance;
let service: SecurityService;

beforeAll(async () => { f = await startFixture((_app, seguridad) => { service = seguridad; }); }, 60_000);
beforeEach(async () => {
  await f.reset();
  enviar.mockReset().mockImplementation(async () => delModelo('ia01_resumen_abonados'));
  const config = loadConfig({ NODE_ENV: 'test', OPENAI_API_KEY: 'clave-ficticia', OPENAI_MODEL: 'modelo-prueba',
    OPENAI_BASE_URL: 'https://modelo.test/v1/' });
  app = await buildApp({ ...testConfig(), openAi: config.openAi }, {
    security: { service, secureCookie: false, sameSite: 'lax', allowedOrigins: testConfig().corsOrigins },
    openAiFetch: enviar,
  });
});
afterEach(async () => { await app?.close(); });
afterAll(async () => { await f?.close(); });

function delModelo(name: string, argumentos = '{}') {
  return Response.json({ choices: [{ message: { role: 'assistant',
    tool_calls: [{ type: 'function', function: { name, arguments: argumentos } }],
  } }] });
}

async function pedir(method: HTTPMethods, url: string, access: string, status = 200, payload?: object) {
  const r = await app.inject({ method, url, headers: { authorization: `Bearer ${access}` }, ...(payload && { payload }) });
  expect(r.statusCode, r.body).toBe(status);
  expect(r.headers['cache-control']).toBe('no-store');
  return r;
}

async function consultar(access: string, payload: object = { pregunta }, status = 200, junta = 1) {
  return (await pedir('POST', `${base(junta)}/consultas`, access, status, payload)).json();
}

async function concederIaTesorero() {
  await f.db.exec(`INSERT INTO roles_permisos(rol_id,permiso_id)
    SELECT r.rol_id,p.permiso_id FROM roles r CROSS JOIN permisos p
    WHERE r.codigo='tesorero_j1' AND p.codigo='ia.consultar'`);
  return f.token('demo.tesorero');
}

it('crea conversación en la primera pregunta y agrega turnos con conversacionId', async () => {
  await f.db.exec('ALTER TABLE ia_conversaciones ALTER COLUMN conversacion_id RESTART WITH 9007199254740993');
  const admin = await f.token();
  const primero = await consultar(admin);
  const id = primero.conversacionId;
  expect(id).toBe('9007199254740993');
  await f.db.query("UPDATE ia_conversaciones SET actualizada_en='2020-01-01T00:00:00Z' WHERE conversacion_id=$1", [id]);
  const segundaPregunta = '¿Cuál es el total de abonados?';
  const segundo = await consultar(admin, { pregunta: segundaPregunta, conversacionId: id });
  expect(segundo.conversacionId).toBe(id);
  const chat = (await pedir('GET', detalle(id), admin)).json();
  expect(chat).toMatchObject({ conversacionId: id, titulo: pregunta, mensajes: [
    { rol: 'usuario', texto: pregunta, respuesta: null },
    { rol: 'asistente', texto: primero.texto, respuesta: primero.respuesta },
    { rol: 'usuario', texto: segundaPregunta, respuesta: null },
    { rol: 'asistente', texto: segundo.texto, respuesta: segundo.respuesta },
  ] });
  expect(chat.mensajes.map((m: { mensajeId: string }) => m.mensajeId)).toEqual(['1', '2', '3', '4']);
  expect((await pedir('GET', lista, admin)).json()).toEqual({
    items: [{ conversacionId: id, titulo: pregunta, actualizadaEn: chat.mensajes[3].creadoEn }], total: 1,
  });
  expect(Date.parse(chat.mensajes[3].creadoEn)).toBeGreaterThan(Date.parse('2020-01-01T00:00:00Z'));
  expect((await pedir('GET', `${lista}?limit=1&offset=1`, admin)).json()).toEqual({ items: [], total: 1 });
});

it('título de una línea ≤ 80', async () => {
  const admin = await f.token();
  const larga = ('Una pregunta\n\t con saltos\r\n ').repeat(22).slice(0, 500).padEnd(500, 'x');
  expect(larga).toHaveLength(500);
  const { conversacionId } = await consultar(admin, { pregunta: larga });
  const chat = (await pedir('GET', detalle(conversacionId), admin)).json();
  expect(chat.titulo).toBe(larga.trim().replace(/\s+/g, ' ').slice(0, 80));
  expect(chat.titulo).toHaveLength(80);
  expect(chat.mensajes[0].texto).toBe(larga.trim());
});

it('no guarda nada ante 502, 429, 403 ni 400', async () => {
  const admin = await f.token();
  const tesorero = await f.token('demo.tesorero');
  const sinHistorial = async () => {
    expect((await f.db.query('SELECT count(*)::int AS total FROM ia_conversaciones')).rows).toEqual([{ total: 0 }]);
    expect((await f.db.query('SELECT count(*)::int AS total FROM ia_mensajes')).rows).toEqual([{ total: 0 }]);
  };
  await consultar(tesorero, undefined, 403);
  for (const conversacionId of ['0', '01', '12345678901234567890', 123]) {
    await consultar(admin, { pregunta, conversacionId }, 400);
    await sinHistorial();
  }
  expect(enviar).not.toHaveBeenCalled();
  // Las validaciones fallidas no consumen el límite y los fallos del proveedor sí.
  enviar.mockImplementation(async () => new Response('Error simulado', { status: 500 }));
  for (let i = 0; i < 20; i++) await consultar(admin, undefined, 502);
  await sinHistorial();
  await consultar(admin, undefined, 429);
  expect(enviar).toHaveBeenCalledTimes(20);
  await sinHistorial();
});

it('guarda los rechazos de negocio', async () => {
  const tesorero = await concederIaTesorero();
  enviar.mockResolvedValueOnce(delModelo('fuera_de_alcance'));
  const primero = await consultar(tesorero);
  const segundo = await consultar(tesorero, { pregunta, conversacionId: primero.conversacionId });
  expect(primero.respuesta).toMatchObject({ tipo: 'rechazo', motivo: 'fuera_de_alcance' });
  expect(segundo.respuesta).toMatchObject({ tipo: 'rechazo', motivo: 'sin_permiso' });
  const chat = (await pedir('GET', detalle(primero.conversacionId), tesorero)).json();
  expect(chat.mensajes.map((m: { respuesta: unknown }) => m.respuesta)).toEqual([
    null, primero.respuesta, null, segundo.respuesta,
  ]);
});

it('privacidad', async () => {
  const admin = await f.token();
  const sinPermiso = await f.token('demo.tesorero');
  await pedir('GET', lista, sinPermiso, 403);
  const tesorero = await concederIaTesorero();
  const otroAdmin = await f.token('demo.admin_b');
  const root = await f.token('demo.root');
  const propio = (await consultar(admin)).conversacionId;
  const ajeno = (await consultar(tesorero)).conversacionId;
  const otraJunta = (await consultar(otroAdmin, undefined, 200, 2)).conversacionId;
  enviar.mockClear();

  for (const [access, id] of [[admin, ajeno], [tesorero, propio], [admin, otraJunta], [admin, '9999999999999999999']] as const) {
    const error = { code: 'NOT_FOUND', message: 'Conversación no encontrada' };
    for (const method of ['GET', 'DELETE'] as const) {
      expect((await pedir(method, detalle(id), access, 404)).json().error).toEqual(error);
    }
    expect((await consultar(access, { pregunta, conversacionId: id }, 404)).error).toEqual(error);
  }
  for (const [access, id] of [[admin, propio], [tesorero, ajeno]] as const) {
    expect((await pedir('GET', lista, access)).json()).toMatchObject({ total: 1, items: [{ conversacionId: id }] });
  }
  await pedir('GET', lista, root, 403);
  await pedir('GET', detalle(propio), root, 403);
  await pedir('DELETE', detalle(propio), root, 403);
  await consultar(root, { pregunta, conversacionId: propio }, 403);
  expect(enviar).not.toHaveBeenCalled();
});

it('permiso vigente al leer', async () => {
  const admin = await f.token();
  const { conversacionId } = await consultar(admin);
  enviar.mockResolvedValueOnce(delModelo('ia02_estado_cuentas'))
    .mockResolvedValueOnce(delModelo('ia03_recaudacion', '{"desde":"2026-01-10","hasta":"2026-01-20"}'));
  const cuentas = await consultar(admin, { pregunta: '¿Cómo están las cuentas?', conversacionId });
  const recaudacion = await consultar(admin, { pregunta: '¿Cuánto se recaudó?', conversacionId });
  expect(recaudacion.respuesta.tipo).toBe('recaudacion');
  await f.db.exec(`DELETE FROM roles_permisos rp USING roles r, permisos p
    WHERE rp.rol_id=r.rol_id AND rp.permiso_id=p.permiso_id AND r.codigo='admin_j1' AND p.codigo='cobros.ver'`);
  // Cambiar el rol invalida las sesiones anteriores. La sesión nueva conserva ia.consultar.
  const r = await pedir('GET', detalle(conversacionId), await f.token());
  const chat = r.json();
  const mensaje = 'Ya no tienes permiso para ver este dato.';
  expect(chat.mensajes[1].respuesta.tipo).toBe('abonados');
  for (const i of [3, 5]) {
    expect(chat.mensajes[i]).toMatchObject({ texto: mensaje, respuesta: { tipo: 'rechazo', motivo: 'sin_permiso', mensaje } });
  }
  expect(r.body).not.toContain(cuentas.texto);
  expect(r.body).not.toContain(recaudacion.texto);
  expect(r.body).not.toMatch(/"monto"|"pagosValidos"|"poblacion"|0\.00/);
});

it('DELETE borra conversación y mensajes; segundo DELETE → 404', async () => {
  const admin = await f.token();
  const { conversacionId } = await consultar(admin);
  const auditoria = () => f.db.query('SELECT count(*)::int AS total FROM bitacora');
  const antes = (await auditoria()).rows;
  expect((await pedir('DELETE', detalle(conversacionId), admin, 204)).body).toBe('');
  expect((await pedir('GET', lista, admin)).json()).toEqual({ items: [], total: 0 });
  expect((await f.db.query('SELECT mensaje_id FROM ia_mensajes')).rows).toEqual([]);
  await pedir('DELETE', detalle(conversacionId), admin, 404);
  expect((await auditoria()).rows).toEqual(antes);
});

it('purga', async () => {
  const admin = await f.token();
  const viejo = (await consultar(admin)).conversacionId;
  const reciente = (await consultar(admin)).conversacionId;
  await f.db.query(`UPDATE ia_conversaciones SET creada_en=now()-interval '100 days',
    actualizada_en=now()-interval '91 days' WHERE conversacion_id=$1`, [viejo]);
  await f.db.query(`UPDATE ia_conversaciones SET creada_en=now()-interval '100 days',
    actualizada_en=now()-interval '89 days' WHERE conversacion_id=$1`, [reciente]);
  expect(await purgeConversacionesIa(f.db)).toBe(1);
  expect((await f.db.query('SELECT conversacion_id::text AS id FROM ia_conversaciones')).rows).toEqual([{ id: reciente }]);
  expect((await f.db.query('SELECT conversacion_id::text AS id FROM ia_mensajes ORDER BY mensaje_id')).rows)
    .toEqual([{ id: reciente }, { id: reciente }]);
});

it('al proveedor solo va la pregunta actual', async () => {
  const admin = await f.token();
  const { conversacionId } = await consultar(admin);
  const actual = '¿Cuántos abonados activos existen?';
  await consultar(admin, { pregunta: actual, conversacionId });
  const cuerpo = String(enviar.mock.calls[1]?.[1]?.body);
  expect(JSON.parse(cuerpo).messages).toEqual([
    { role: 'system', content: expect.any(String) }, { role: 'user', content: actual },
  ]);
  expect(cuerpo).not.toContain(pregunta);
  expect(cuerpo).not.toContain('conversacionId');
});

it('devuelve 404 si otra pestaña borra el chat durante la llamada al proveedor', async () => {
  const admin = await f.token();
  const { conversacionId } = await consultar(admin);
  enviar.mockImplementationOnce(async () => {
    await pedir('DELETE', detalle(conversacionId), admin, 204);
    return delModelo('fuera_de_alcance');
  });
  expect((await consultar(admin, { pregunta, conversacionId }, 404)).error.message).toBe('Conversación no encontrada');
  expect((await pedir('GET', lista, admin)).json()).toEqual({ items: [], total: 0 });
  expect((await f.db.query('SELECT mensaje_id FROM ia_mensajes')).rows).toEqual([]);
});

it('valida la respuesta jsonb guardada antes de devolverla', async () => {
  const admin = await f.token();
  const { conversacionId } = await consultar(admin);
  await f.db.query(`UPDATE ia_mensajes SET respuesta='{"tipo":"recaudacion","monto":"987654.32"}'
    WHERE conversacion_id=$1 AND rol='asistente'`, [conversacionId]);
  const r = await pedir('GET', detalle(conversacionId), admin, 500);
  expect(r.body).not.toContain('987654.32');
});

it('no guarda un rechazo si se revoca ia.consultar durante la llamada al proveedor', async () => {
  const tesorero = await concederIaTesorero();
  enviar.mockImplementationOnce(async () => {
    await f.db.exec(`DELETE FROM roles_permisos rp USING roles r, permisos p
      WHERE rp.rol_id=r.rol_id AND rp.permiso_id=p.permiso_id AND r.codigo='tesorero_j1' AND p.codigo='ia.consultar'`);
    return delModelo('fuera_de_alcance');
  });
  await consultar(tesorero, undefined, 401);
  expect((await f.db.query('SELECT conversacion_id FROM ia_conversaciones')).rows).toEqual([]);
  expect((await f.db.query('SELECT mensaje_id FROM ia_mensajes')).rows).toEqual([]);
});

it('revierte la creación de la conversación cuando falla el guardado del turno', async () => {
  const admin = await f.token();
  await f.db.exec("ALTER TABLE ia_mensajes ADD CONSTRAINT prueba_guardado CHECK (rol <> 'asistente')");
  const error = await consultar(admin, undefined, 500);
  expect(error).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'No se pudo guardar el turno del asistente de IA' } });
  expect((await pedir('GET', lista, admin)).json()).toEqual({ items: [], total: 0 });
  expect((await f.db.query('SELECT mensaje_id FROM ia_mensajes')).rows).toEqual([]);
});
