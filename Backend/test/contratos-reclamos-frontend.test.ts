import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { startFixture, type Fixture } from './helpers-integration.js';
import { PNG } from './servicio-fixture.js';
const schemas = await import(new URL('../../Frontend/src/lib/modulos/contratos-reclamos.ts', import.meta.url).href);
let f: Fixture;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); });
afterAll(async () => { await f?.close(); });
it('Reclamos HTTP: alta, edición, lista y respuestas cumplen los esquemas originales Frontend', async () => {
  const access = await f.token();
  const base = '/juntas/1/reclamos';
  const nuevo = (await f.req('POST', base, access, { categoria: 'consulta', tipo: 'otro', descripcion: 'Consulta contrato' }, 201)).json();
  expect(schemas.reclamoSchema.parse(nuevo)).toMatchObject({ conexionId: null, respuesta: null, tieneFoto: false });
  const editado = (await f.req('PATCH', `${base}/${nuevo.reclamoId}`, access, { categoria: 'solicitud', tipo: 'cobro', datosFormulario: { urgente: true } })).json();
  expect(schemas.reclamoSchema.parse(editado)).toMatchObject({ datosFormulario: { urgente: true } });
  const lista = (await f.req('GET', `${base}?q=contrato&limit=1`, access)).json();
  expect(schemas.reclamosRespuestaSchema.parse(lista)).toMatchObject({ total: 1, resumen: { abiertos: 1 } });
  const vacia = (await f.req('GET', `${base}?offset=100`, access)).json();
  expect(schemas.reclamosRespuestaSchema.parse(vacia)).toMatchObject({ items: [], total: 1 });
  for (const estado of ['en_proceso', 'rechazado']) {
    const result = (await f.req('POST', `${base}/${nuevo.reclamoId}/respuesta`, access, { estado, respuesta: 'Respuesta contrato' })).json();
    expect(schemas.reclamoSchema.parse(result)).toMatchObject({ estado });
  }
});
// B49: conservar el valor completo del contrato en alta y edición sobre la referencia DBA.
it('V62 distribución: el tipo documentado se debe persistir sin truncar en alta y edición', async () => {
  const access = await f.token();
  const nuevo = (await f.req('POST', '/juntas/1/reclamos', access, { categoria: 'reclamo', tipo: 'fuga', descripcion: 'Distribución contrato' }, 201)).json();
  const editado = (await f.req('PATCH', `/juntas/1/reclamos/${nuevo.reclamoId}`, access, { tipo: 'distribucion' })).json();
  expect(schemas.reclamoSchema.parse(editado)).toMatchObject({ tipo: 'distribucion' });
  const alta = (await f.req('POST', '/juntas/1/reclamos', access, { categoria: 'reclamo', tipo: 'distribucion', descripcion: 'Distribución alta' }, 201)).json();
  expect(schemas.reclamoSchema.parse(alta)).toMatchObject({ tipo: 'distribucion' });
});
it('Foto HTTP: PUT conserva contrato JSON y GET devuelve bytes independientes', async () => {
  const access = await f.token();
  const nuevo = (await f.req('POST', '/juntas/1/reclamos', access, { categoria: 'reclamo', tipo: 'fuga', descripcion: 'Foto contrato' }, 201)).json();
  const path = `/juntas/1/reclamos/${nuevo.reclamoId}/foto`;
  const put = await f.app.inject({ method: 'PUT', url: path, headers: { authorization: `Bearer ${access}`, 'content-type': 'image/png' }, payload: PNG });
  expect(put.statusCode).toBe(200);
  expect(schemas.reclamoSchema.parse(put.json())).toMatchObject({ tieneFoto: true });
  const get = await f.app.inject({ url: path, headers: { authorization: `Bearer ${access}` } });
  expect(get.headers['content-type']).toBe('image/png');
  expect(get.rawPayload).toEqual(PNG);
  expect(get.headers['cache-control']).toBe('no-store');
});
