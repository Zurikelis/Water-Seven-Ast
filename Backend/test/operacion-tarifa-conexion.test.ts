import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';
let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f?.close(); });

it('B1: lista tarifa con filtros y resumen de activas independiente del filtro y la página', async () => {
  const access = await f.token();
  await conexionActiva(f, access, ids);
  await conexionActiva(f, access, ids, { abonado: { fechaNacimiento: '1950-01-01' }, conexion: { codigo: 'C-002' } });
  const response = (await f.req('GET', '/juntas/1/conexiones-tarifa?terceraEdad=true', access)).json();
  expect(response.total).toBe(1);
  expect(response.items[0]).toMatchObject({ tarifa: 'TER', montoVigente: '75.00', esTerceraEdad: true, tieneExcepcion: false });
  expect(response.resumen).toMatchObject({ conexiones: 2, conExcepcion: 0, terceraEdad: 1, conCisterna: 0, proyeccionMensual: '225.00' });
  expect(response.resumen.porTarifa).toEqual([{ tarifa: 'GEN', conexiones: 1, montoMensual: '150.00', montoTotal: '150.00' }, { tarifa: 'TER', conexiones: 1, montoMensual: '75.00', montoTotal: '75.00' }]);
  expect((await f.req('GET', '/juntas/1/conexiones-tarifa?q=ausente&offset=99', access)).json()).toEqual({ items: [], total: 0, resumen: response.resumen });
});

it('B2: detalle incluye origen, vigencia, requisitos y umbral, sin revelar conexiones ajenas', async () => {
  const access = await f.token();
  const { conexionId } = await conexionActiva(f, access, ids);
  const result = (await f.req('GET', `/juntas/1/conexiones-tarifa/${conexionId}`, access)).json();
  expect(result).toMatchObject({ conexionId, tipoTarifaNombre: 'General', requiereTerceraEdad: false, requiereCisterna: false, vigenteDesde: '2026-01-01', vigenteHasta: null, origen: 'abonado', edadTerceraEdadJunta: 60 });
  await f.req('GET', `/juntas/2/conexiones-tarifa/${conexionId}`, await f.token('demo.root'), undefined, 404);
});

it('B3: excepción atómica valida tipos, canceladas y el rechazo del trigger al volver al perfil', async () => {
  const access = await f.token();
  const { conexionId } = await conexionActiva(f, access, ids);
  const url = `/juntas/1/conexiones/${conexionId}/excepcion-tarifa`;
  expect((await f.req('PATCH', url, access, { tipoTarifaId: ids.terceraEdadId })).json()).toMatchObject({ origen: 'excepcion', tarifa: 'TER', montoVigente: '75.00' });
  await f.db.query("UPDATE tipos_tarifa SET estado='inactivo' WHERE tipo_tarifa_id=$1",[ids.generalId]);
  const rejected = await f.req('PATCH', url, access, { tipoTarifaId: null }, 409);
  expect(rejected.json().error.message).toContain('tarifa activa');
  await f.req('PATCH', url, access, { tipoTarifaId: ids.generalId }, 409);
  await f.req('PATCH', url, access, { tipoTarifaId: 999999 }, 404);
  const foreign = (await f.db.query<{ id: number }>("INSERT INTO tipos_tarifa(junta_id,codigo,nombre) VALUES(2,'AJENA','Ajena') RETURNING tipo_tarifa_id AS id")).rows[0]!.id;
  await f.req('PATCH', url, access, { tipoTarifaId: foreign }, 404);
  await f.db.query("UPDATE tipos_tarifa SET estado='activo' WHERE tipo_tarifa_id=$1",[ids.generalId]);
  expect((await f.req('PATCH', url, access, { tipoTarifaId: null })).json()).toMatchObject({ origen: 'abonado', tarifa: 'GEN' });
  const audit = (await f.db.query<{ detalle: object }>("SELECT detalle FROM bitacora WHERE accion='EDITAR_EXCEPCION_TARIFA' ORDER BY bitacora_id")).rows;
  expect(audit).toEqual([
    { detalle: { module: 'catalogos', tipoTarifaAnterior: null, tipoTarifaNueva: ids.terceraEdadId, cambios: [{ campo: 'excepcionTarifaId', antes: null, despues: ids.terceraEdadId }] } },
    { detalle: { module: 'catalogos', tipoTarifaAnterior: ids.terceraEdadId, tipoTarifaNueva: null, cambios: [{ campo: 'excepcionTarifaId', antes: ids.terceraEdadId, despues: null }] } },
  ]);
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/cancelar`, access, {});
  await f.req('PATCH', url, access, { tipoTarifaId: ids.terceraEdadId }, 409);
});

it('B4: auditoría fallida revierte excepción y resumen suma solo activas, incluso sin tarifa', async () => {
  const access = await f.token();
  const cancelled = await conexionActiva(f, access, ids);
  await f.req('POST', `/juntas/1/conexiones/${cancelled.conexionId}/cancelar`, access, {});
  await f.db.exec("INSERT INTO tipos_tarifa(junta_id,codigo,nombre,requiere_cisterna) VALUES(1,'CIS','Cisterna',true)");
  const { conexionId } = await conexionActiva(f, access, ids, { abonado: {}, conexion: { codigo: 'CIS', tieneCisterna: true } });
  await f.db.exec(`CREATE FUNCTION reject_exception_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.accion='EDITAR_EXCEPCION_TARIFA' THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_exception_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_exception_audit();`);
  try { await f.req('PATCH', `/juntas/1/conexiones/${conexionId}/excepcion-tarifa`, access, { tipoTarifaId: ids.terceraEdadId }, 500); }
  finally { await f.db.exec('DROP TRIGGER reject_exception_audit ON bitacora; DROP FUNCTION reject_exception_audit();'); }
  expect((await f.db.query('SELECT tipo_tarifa_id FROM conexiones WHERE conexion_id=$1',[conexionId])).rows).toEqual([{ tipo_tarifa_id: null }]);
  expect((await f.db.query("SELECT 1 FROM bitacora WHERE accion='EDITAR_EXCEPCION_TARIFA'")).rows).toEqual([]);
  const result = (await f.req('GET', '/juntas/1/conexiones-tarifa', access)).json();
  expect(result.total).toBe(2);
  expect(result.resumen).toMatchObject({ conexiones: 1, conCisterna: 1, proyeccionMensual: '0.00', porTarifa: [{ tarifa: 'CIS', montoMensual: null, montoTotal: '0.00' }] });
  const sum = (await f.db.query<{ total: string }>("SELECT coalesce(sum((item->>'montoTotal')::numeric),0)::numeric(14,2)::text AS total FROM jsonb_array_elements($1::jsonb) item",[JSON.stringify(result.resumen.porTarifa)])).rows[0]!.total;
  expect(sum).toBe(result.resumen.proyeccionMensual);
  expect((await f.req('GET', '/juntas/2/conexiones-tarifa', await f.token('demo.root'))).json()).toMatchObject({ items: [], total: 0, resumen: { conexiones: 0, proyeccionMensual: '0.00', porTarifa: [] } });
  await f.req('GET', '/juntas/1/conexiones-tarifa?excepcion=1', access, undefined, 400);
  await f.req('PATCH', `/juntas/1/conexiones/${conexionId}/excepcion-tarifa`, access, { tipoTarifaId: '1' }, 400);
  await f.req('PATCH', `/juntas/2/conexiones/${conexionId}/excepcion-tarifa`, await f.token('demo.root'), { tipoTarifaId: null }, 404);
});
