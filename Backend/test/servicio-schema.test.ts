import { expect, it } from 'vitest';
import { tipoPorFirma } from '../src/modules/servicio/foto.js';
import { JPEG, PNG, WEBP } from './servicio-fixture.js';
import {
  crearInterrupcionBody, crearMantenimientoBody, editarInterrupcionBody, editarMantenimientoBody, interrupcionesQuery,
  mantenimientosQuery, montoNoNegativo,
} from '../src/modules/servicio/servicio.schema.js';


it('tipoPorFirma reconoce jpeg, png y webp; rechaza lo demás', () => {
  expect(tipoPorFirma(PNG)).toBe('image/png');
  expect(tipoPorFirma(JPEG)).toBe('image/jpeg');
  expect(tipoPorFirma(WEBP)).toBe('image/webp');
  for (const b of [Buffer.alloc(0), Buffer.from('hola mundo'), Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE')]), Buffer.from([0xff, 0xd8])]) {
    expect(tipoPorFirma(b)).toBeNull();
  }
});

it('crearInterrupcionBody: instantes con zona y valores por defecto', () => {
  const base = { calleId: 1, motivo: 'Reparación', fechaInicio: '2026-11-12T10:00:00-06:00' };
  expect(crearInterrupcionBody.parse(base)).toMatchObject({ programada: true, notificada: false });
  expect(crearInterrupcionBody.safeParse({ ...base, fechaInicio: '2026-11-12T16:00:00Z' }).success).toBe(true);
  expect(crearInterrupcionBody.safeParse({ ...base, fechaInicio: '2026-11-12T10:00:00' }).success).toBe(false);
  expect(crearInterrupcionBody.safeParse({ ...base, motivo: '  ' }).success).toBe(false);
  expect(crearInterrupcionBody.safeParse({ ...base, medioNotificacion: 'x'.repeat(81) }).success).toBe(false);
  expect(crearInterrupcionBody.safeParse({ ...base, extra: 1 }).success).toBe(false);
});

it('editar sin valores por defecto: {} sigue siendo {}', () => {
  expect(editarInterrupcionBody.parse({})).toEqual({});
  expect(editarMantenimientoBody.parse({})).toEqual({});
  expect(editarInterrupcionBody.parse({ fechaFin: null })).toEqual({ fechaFin: null });
  expect(editarMantenimientoBody.safeParse({ estado: 'otro' }).success).toBe(false);
});

it('montoNoNegativo y crearMantenimientoBody', () => {
  for (const v of ['0', '10', '10.5', '9999999999.99']) expect(montoNoNegativo.safeParse(v).success, v).toBe(true);
  for (const v of ['-1', '1.234', 'abc', '', '1e3']) expect(montoNoNegativo.safeParse(v).success, v).toBe(false);
  expect(montoNoNegativo.parse('10.5')).toBe('10.50');
  expect(crearMantenimientoBody.safeParse({ titulo: 'Fuga', tipo: 'correctivo' }).success).toBe(true);
  expect(crearMantenimientoBody.safeParse({ titulo: 'Fuga', tipo: 'otro' }).success).toBe(false);
  expect(crearMantenimientoBody.safeParse({ titulo: 'x'.repeat(151), tipo: 'correctivo' }).success).toBe(false);
});

it('queries: idempotentes, booleano textual, rango de fechas y límite por defecto 25', () => {
  const q = interrupcionesQuery.parse({ programada: 'false', estado: 'abierta', sectorId: '3' });
  expect(q).toMatchObject({ programada: false, estado: 'abierta', sectorId: 3, limit: 25, offset: 0 });
  expect(interrupcionesQuery.parse(q)).toEqual(q);
  expect(interrupcionesQuery.safeParse({ estado: 'otra' }).success).toBe(false);
  expect(interrupcionesQuery.safeParse({ desde: '2026-11-12', hasta: '2026-11-11' }).success).toBe(false);
  expect(interrupcionesQuery.safeParse({ desde: '2026-11-12', hasta: '2026-11-12' }).success).toBe(true);
  expect(interrupcionesQuery.safeParse({ limit: '101' }).success).toBe(false);
  expect(mantenimientosQuery.safeParse({ otro: 1 }).success).toBe(false);
  expect(mantenimientosQuery.parse(mantenimientosQuery.parse({ tipo: 'preventivo', limit: '5' }))).toMatchObject({ tipo: 'preventivo', limit: 5 });
});
