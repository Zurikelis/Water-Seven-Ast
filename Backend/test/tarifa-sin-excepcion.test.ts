import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

let f: Fixture, ids: SeedIds, cisternaId: number;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => {
  await f.reset(); ids = await seedOperacion(f.db);
  cisternaId = (await f.db.query<{ id: number }>(`INSERT INTO tipos_tarifa(junta_id,codigo,nombre,requiere_tercera_edad,requiere_cisterna)
    VALUES(1,'CIS','Cisterna',false,true) RETURNING tipo_tarifa_id AS id`)).rows[0]!.id;
  await f.db.query("INSERT INTO tarifas(tipo_tarifa_id,monto_mensual,vigente_desde) VALUES($1,200.00,DATE '2026-01-01')", [cisternaId]);
});
afterAll(async () => { await f.close(); });

const detalle = async (access: string, conexionId: number) => (await f.req('GET', `/juntas/1/conexiones-tarifa/${conexionId}`, access)).json();

it('TAR-03: con excepción General y cisterna, «sin excepción» anticipa Cisterna L 200.00', async () => {
  const access = await f.token(), { conexionId } = await conexionActiva(f, access, ids);
  await f.db.query('UPDATE conexiones SET tiene_cisterna=true WHERE conexion_id=$1', [conexionId]);
  await f.req('PATCH', `/juntas/1/conexiones/${conexionId}/excepcion-tarifa`, access, { tipoTarifaId: ids.generalId });
  const antes = await detalle(access, conexionId);
  expect(antes).toMatchObject({ origen: 'excepcion', tarifa: 'GEN', montoVigente: '150.00' });
  expect(antes.tarifaSinExcepcion).toEqual({ tipoTarifaId: cisternaId, tarifa: 'CIS', tipoTarifaNombre: 'Cisterna', montoVigente: '200.00' });
  // Lo anticipado coincide con lo que realmente queda al quitar la excepción.
  const despues = (await f.req('PATCH', `/juntas/1/conexiones/${conexionId}/excepcion-tarifa`, access, { tipoTarifaId: null })).json();
  expect(despues).toMatchObject({ origen: 'abonado', tipoTarifaId: cisternaId, tarifa: 'CIS', montoVigente: '200.00' });
  expect(despues.tarifaSinExcepcion).toEqual(antes.tarifaSinExcepcion);
});

it('sin excepción, coincide con la tarifa actual; tercera edad usa su tipo', async () => {
  const access = await f.token();
  const general = await conexionActiva(f, access, ids);
  expect((await detalle(access, general.conexionId)).tarifaSinExcepcion).toMatchObject({ tipoTarifaId: ids.generalId, tarifa: 'GEN', montoVigente: '150.00' });
  const mayor = await conexionActiva(f, access, ids, { abonado: { fechaNacimiento: '1950-01-01' }, conexion: { codigo: 'C-002' } });
  expect((await detalle(access, mayor.conexionId)).tarifaSinExcepcion).toMatchObject({ tipoTarifaId: ids.terceraEdadId, tarifa: 'TER', montoVigente: '75.00' });
});

it('montoVigente es null si el tipo no tiene tarifa vigente hoy', async () => {
  const access = await f.token(), { conexionId } = await conexionActiva(f, access, ids);
  await f.req('PATCH', `/juntas/1/conexiones/${conexionId}/excepcion-tarifa`, access, { tipoTarifaId: ids.terceraEdadId });
  await f.db.query("UPDATE tarifas SET vigente_desde=DATE '2099-01-01' WHERE tipo_tarifa_id=$1", [ids.generalId]);
  expect((await detalle(access, conexionId)).tarifaSinExcepcion).toEqual({ tipoTarifaId: ids.generalId, tarifa: 'GEN', tipoTarifaNombre: 'General', montoVigente: null });
});

it('es null si ningún tipo activo corresponde al perfil', async () => {
  const access = await f.token(), { conexionId } = await conexionActiva(f, access, ids);
  await f.req('PATCH', `/juntas/1/conexiones/${conexionId}/excepcion-tarifa`, access, { tipoTarifaId: ids.terceraEdadId });
  await f.db.query("UPDATE tipos_tarifa SET estado='inactivo' WHERE tipo_tarifa_id=$1", [ids.generalId]);
  expect((await detalle(access, conexionId)).tarifaSinExcepcion).toBeNull();
});
