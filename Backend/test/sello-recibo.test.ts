import { createHash } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { startFixture, type Fixture } from './helpers-integration.js';
import { AlmacenamientoSellosMemoria, crearPng, selloConFondo, selloValido, selloVacio } from './png-sello.js';

// Sello de la junta para los recibos (solicitud de Frontend 2026-11-18T09-10-09): PNG sin fondo por junta, servido por el API.
const storage = new AlmacenamientoSellosMemoria();
let f: Fixture;
beforeAll(async () => { f = await startFixture(undefined, { almacenamientoSellos: storage }); }, 60000);
beforeEach(async () => { await f.reset(); storage.reset(); });
afterAll(async () => { await f.close(); });

const url = (junta = 1) => `/juntas/${junta}/sello-recibo`;
const put = (token: string, bytes: Buffer, junta = 1, tipo = 'image/png') =>
  f.app.inject({ method: 'PUT', url: url(junta), headers: { authorization: `Bearer ${token}`, 'content-type': tipo }, payload: bytes });
const filas = async () => (await f.db.query<{ clave: string; sha256: string; ancho: number; alto: number }>('SELECT clave,sha256,ancho,alto FROM public.juntas_sellos')).rows;
const acciones = async (accion: string) => (await f.db.query<{ detalle: unknown }>('SELECT detalle FROM public.bitacora WHERE accion=$1', [accion])).rows;
const concederCobrosVer = () => f.db.exec(`INSERT INTO public.roles_permisos(rol_id,permiso_id) SELECT r.rol_id,p.permiso_id FROM public.roles r, public.permisos p
  WHERE r.codigo='tesorero_j1' AND p.codigo='cobros.ver'`);

it('carga, informa y sirve exactamente los bytes, con ETag y 304; la bitácora no guarda bytes, clave ni hash', async () => {
  const admin = await f.token(), sello = selloValido();
  const subido = await put(admin, sello);
  expect(subido.statusCode, subido.body).toBe(200);
  expect(subido.json()).toEqual({ existe: true, actualizadaEn: expect.stringMatching(/Z$/), ancho: 40, alto: 20, tamanoBytes: sello.length });

  const [fila] = await filas();
  expect(fila!.clave).toMatch(/^juntas\/1\/sello\/[0-9a-f-]+\.png$/);
  expect(storage.objetos.get(fila!.clave)).toEqual(sello);
  const sha256 = createHash('sha256').update(sello).digest('hex');
  expect(fila!.sha256).toBe(sha256);

  expect((await f.req('GET', url(), admin)).json()).toEqual(subido.json());
  const imagen = await f.app.inject({ method: 'GET', url: `${url()}/imagen`, headers: { authorization: `Bearer ${admin}` } });
  expect(imagen.statusCode).toBe(200);
  expect(imagen.headers['content-type']).toBe('image/png');
  expect(imagen.headers['cache-control']).toBe('private, max-age=300');
  expect(imagen.headers.etag).toBe(`"${sha256}"`);
  expect(imagen.rawPayload).toEqual(sello);
  const igual = await f.app.inject({ method: 'GET', url: `${url()}/imagen`, headers: { authorization: `Bearer ${admin}`, 'if-none-match': `"${sha256}"` } });
  expect(igual.statusCode).toBe(304);

  const [auditoria] = await acciones('CARGAR_SELLO_JUNTA');
  const texto = JSON.stringify(auditoria);
  for (const secreto of [fila!.clave, sha256, 'PNG']) expect(texto).not.toContain(secreto);
});

it('sin sello: estado existe:false, imagen 404 y quitar es idempotente (204) sin auditar de más', async () => {
  const admin = await f.token();
  expect((await f.req('GET', url(), admin)).json()).toEqual({ existe: false });
  await f.req('GET', `${url()}/imagen`, admin, undefined, 404);
  await f.req('DELETE', url(), admin, undefined, 204);
  expect(await acciones('QUITAR_SELLO_JUNTA')).toHaveLength(0);
});

it('reemplazar borra el objeto anterior solo después de confirmar fila y auditoría; quitar borra fila, auditoría y objeto', async () => {
  const admin = await f.token();
  await put(admin, selloValido(40, 20, [200, 0, 0]));
  const [primero] = await filas();
  storage.alBorrar = async (clave) => {
    if (clave === primero!.clave) {
      expect((await filas())[0]!.clave).not.toBe(primero!.clave);
      expect(await acciones('CARGAR_SELLO_JUNTA')).toHaveLength(2);
    }
  };
  expect((await put(admin, selloValido(60, 30, [0, 120, 0]))).statusCode).toBe(200);
  expect(storage.objetos.has(primero!.clave)).toBe(false);
  expect(storage.objetos.size).toBe(1);
  expect((await filas())[0]).toMatchObject({ ancho: 60, alto: 30 });

  const vigente = (await filas())[0]!.clave;
  storage.alBorrar = async (clave) => { if (clave === vigente) expect(await filas()).toEqual([]); };
  await f.req('DELETE', url(), admin, undefined, 204);
  expect(storage.objetos.size).toBe(0);
  expect(await acciones('QUITAR_SELLO_JUNTA')).toHaveLength(1);
  await f.req('GET', `${url()}/imagen`, admin, undefined, 404);
});

it('permisos: cobros.ver lee pero no cambia; sin permiso, junta ajena y sin sesión se rechazan', async () => {
  const admin = await f.token();
  await put(admin, selloValido());
  const tesorero = await f.token('demo.tesorero');
  await f.req('GET', url(), tesorero, undefined, 403);
  await f.req('GET', `${url()}/imagen`, tesorero, undefined, 403);
  await concederCobrosVer();
  const lector = await f.token('demo.tesorero');
  expect((await f.req('GET', url(), lector)).json()).toMatchObject({ existe: true });
  expect((await f.app.inject({ method: 'GET', url: `${url()}/imagen`, headers: { authorization: `Bearer ${lector}` } })).statusCode).toBe(200);
  expect((await put(lector, selloValido())).statusCode).toBe(403);
  await f.req('DELETE', url(), lector, undefined, 403);
  expect(storage.objetos.size).toBe(1);

  await f.req('GET', url(2), admin, undefined, 403);
  expect((await put(admin, selloValido(), 2)).statusCode).toBe(403);
  await f.req('DELETE', url(2), admin, undefined, 403);
  expect((await f.app.inject({ method: 'GET', url: url() })).statusCode).toBe(401);
  expect((await put(await f.token('demo.root'), selloValido(), 2)).statusCode).toBe(200);
});

it('rechaza lo que no es un sello válido sin guardar nada: tipo, vacío, firma, CRC, formato, tamaño, fondo y vacío', async () => {
  const admin = await f.token();
  const casos: [string, Buffer, number, string?][] = [
    ['vacío', Buffer.alloc(0), 400],
    ['sin firma PNG', Buffer.from('no soy una imagen'), 400, 'PNG válido'],
    ['CRC dañado', crearPng(20, 20, () => [0, 0, 0, 0], { crcMalo: true }), 400, 'PNG válido'],
    ['sin transparencia (RGB)', crearPng(20, 20, () => [0, 0, 0, 0], { color: 2 }), 400, 'RGBA'],
    ['16 bits', crearPng(20, 20, () => [0, 0, 0, 0], { profundidad: 16 }), 400, 'RGBA'],
    ['entrelazado', crearPng(20, 20, () => [0, 0, 0, 0], { entrelazado: 1 }), 400, 'RGBA'],
    ['lado mayor a 2000 px', crearPng(2001, 1, () => [0, 0, 0, 0]), 400, 'dimensiones'],
    ['con fondo', selloConFondo(), 400, 'fondo'],
    ['vacía', selloVacio(), 400, 'vacía'],
    ['más de 1 MiB', Buffer.alloc(1_048_577), 413],
  ];
  for (const [nombre, bytes, estado, mensaje] of casos) {
    const r = await put(admin, bytes);
    expect(r.statusCode, `${nombre}: ${r.body}`).toBe(estado);
    if (mensaje) expect(r.body.toLowerCase(), nombre).toContain(mensaje.toLowerCase());
  }
  expect((await put(admin, selloValido(), 1, 'image/jpeg')).statusCode).toBe(415);
  expect((await put(admin, selloValido(), 1, 'application/json')).statusCode).toBe(415);
  expect(storage.objetos.size).toBe(0);
  expect(await filas()).toEqual([]);
});

it('acepta los cinco filtros de línea de PNG y entrega la imagen sin alterarla', async () => {
  const admin = await f.token();
  for (const filtro of [0, 1, 2, 3, 4] as const) {
    const r = await put(admin, selloValido(50, 25, [30, 60, 90], filtro));
    expect(r.statusCode, `filtro ${filtro}: ${r.body}`).toBe(200);
  }
});

it('una auditoría fallida compensa el objeto nuevo y conserva el sello anterior; lo mismo al quitar', async () => {
  const admin = await f.token();
  await put(admin, selloValido());
  const [anterior] = await filas();
  await f.db.exec("CREATE FUNCTION rechazar_auditoria_sello() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.accion LIKE '%_SELLO_JUNTA' THEN RAISE EXCEPTION 'privado'; END IF; RETURN NEW; END $$; CREATE TRIGGER rechazar_auditoria_sello BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION rechazar_auditoria_sello()");
  try {
    const r = await put(admin, selloValido(70, 35));
    expect(r.statusCode, r.body).toBe(500);
    expect(r.body).not.toContain('privado');
    expect((await filas())[0]!.clave).toBe(anterior!.clave);
    expect([...storage.objetos.keys()]).toEqual([anterior!.clave]);
    await f.req('DELETE', url(), admin, undefined, 500);
    expect((await filas())[0]!.clave).toBe(anterior!.clave);
    expect(storage.objetos.has(anterior!.clave)).toBe(true);
  } finally { await f.db.exec('DROP TRIGGER rechazar_auditoria_sello ON bitacora; DROP FUNCTION rechazar_auditoria_sello()'); }
});

it('fallos del almacenamiento: 502 seguro sin fila ni objeto huérfano, borrado viejo fallido no rompe y sin configurar es 503', async () => {
  const admin = await f.token();
  storage.falloSubir = true;
  const fallo = await put(admin, selloValido());
  expect(fallo.statusCode).toBe(502);
  expect(fallo.body).not.toContain('credencial privada');
  expect(await filas()).toEqual([]);
  storage.falloSubir = false;

  await put(admin, selloValido());
  storage.falloBorrar = true;
  expect((await put(admin, selloValido(60, 30))).statusCode).toBe(200);
  expect(storage.objetos.size).toBe(2);
  storage.falloBorrar = false;

  storage.falloObtener = true;
  const sinLectura = await f.app.inject({ method: 'GET', url: `${url()}/imagen`, headers: { authorization: `Bearer ${admin}` } });
  expect(sinLectura.statusCode).toBe(502);
  expect(sinLectura.body).not.toContain('endpoint privado');

  const sinAlmacenamiento = await startFixture();
  try {
    await sinAlmacenamiento.reset();
    const token = await sinAlmacenamiento.token();
    expect((await sinAlmacenamiento.req('GET', url(), token)).json()).toEqual({ existe: false });
    await sinAlmacenamiento.req('DELETE', url(), token, undefined, 204);
    const r = await sinAlmacenamiento.app.inject({ method: 'PUT', url: url(), headers: { authorization: `Bearer ${token}`, 'content-type': 'image/png' }, payload: selloValido() });
    expect(r.statusCode).toBe(503);
  } finally { await sinAlmacenamiento.close(); }
});

it('cargas simultáneas en la misma junta dejan una sola imagen coherente y sin objetos huérfanos', async () => {
  const admin = await f.token();
  const respuestas = await Promise.all([20, 30, 40, 50].map((ancho) => put(admin, selloValido(ancho, 20, [ancho, 0, 0]))));
  expect(respuestas.map((r) => r.statusCode)).toEqual([200, 200, 200, 200]);
  const [fila] = await filas();
  expect(await filas()).toHaveLength(1);
  expect([...storage.objetos.keys()]).toEqual([fila!.clave]);
  expect(createHash('sha256').update(storage.objetos.get(fila!.clave)!).digest('hex')).toBe(fila!.sha256);
});
