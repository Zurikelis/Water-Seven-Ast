import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedDevelopmentFixture } from '../scripts/development-fixture.js';
import { AppError } from '../src/errors/app-error.js';
import { SecurityTx } from '../src/security/repository.js';
import {
  cabeceraConciliacionSchema, itemHistorialSchema, lineaDetalleSchema, resumenHistorialSchema,
} from '../src/modules/conciliaciones/conciliaciones.schema.js';
import {
  listarDetalle, listarHistorial, obtenerCabecera, obtenerResumenHistorial,
} from '../src/modules/conciliaciones/conciliaciones.lecturas.repository.js';
import {
  crearConciliacion, crearCuentaBanco, crearMovimiento, USUARIO_JUNTA_2, USUARIO_JUNTA_3,
} from './conciliaciones-fixture.js';
import { seedCategorias } from './finanzas-fixture.js';
import { createIntegrationDatabase, type DatabaseFixture } from './integration-database.js';

let fx: DatabaseFixture;
let tx: SecurityTx;

beforeAll(async () => {
  fx = await createIntegrationDatabase();
  await seedDevelopmentFixture(fx.db, 'hash-no-usado-en-estas-pruebas');
  await seedCategorias(fx.db as unknown as PGlite);
  // Mismo pool que usa la API: bigint y numeric llegan como texto (V67).
  tx = new SecurityTx(fx.pool);
}, 60000);
afterAll(async () => { await fx?.db.close(); });

const noEncontrada = expect.objectContaining({ code: 'NOT_FOUND' }) as unknown as AppError;

describe('obtenerCabecera', () => {
  const conMovimientos = async () => {
    const cuentaId = await crearCuentaBanco(fx.db, { juntaId: 1, banco: 'BAC', alias: 'Operativa', saldoInicial: '1000.00' });
    const id = await crearConciliacion(fx.db, {
      juntaId: 1, cuentaId, desde: '2026-09-01', hasta: '2026-09-30', saldoInicial: '1000.00',
      movimientos: [
        { fecha: '2026-09-05', categoria: 'Mensualidades', monto: '500.00' },
        { fecha: '2026-09-10', categoria: 'Mantenimiento', monto: '120.25' },
      ],
      saldoReal: '1379.70', nota: 'Comisión pendiente',
    });
    return { cuentaId, id };
  };

  it('devuelve totales por cuenta y origen con dinero e ids como texto', async () => {
    const { cuentaId, id } = await conMovimientos();

    const c = cabeceraConciliacionSchema.parse(await obtenerCabecera(tx, 1, id));
    expect(c).toMatchObject({
      conciliacionId: id, desde: '2026-09-01', hasta: '2026-09-30',
      origen: { tipo: 'cuenta', cuentaId },
      totalDebe: '1500.00', totalHaber: '120.25', saldoFinal: '1379.75',
      generadoPor: { primerNombre: 'demo.admin_a', primerApellido: 'Demo', rol: null },
      estado: 'vigente', cambiosPosteriores: null, reemplazadaPor: null,
    });
    expect(c.cuentas).toEqual([expect.objectContaining({
      cuentaId, banco: 'BAC', cuenta: 'Operativa', saldoInicial: '1000.00', totalDebe: '1500.00', totalHaber: '120.25',
      saldoFinal: '1379.75', saldoReal: '1379.70', nota: 'Comisión pendiente',
    })]);
    expect(c.generadoEn).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  });

  it('calcula la diferencia por cuenta y total con la columna generada de la referencia', async () => {
    const { id } = await conMovimientos();

    const c = await obtenerCabecera(tx, 1, id);
    expect(c.diferencia).toBe('-0.05');
    expect(c.cuentas[0]!.diferencia).toBe('-0.05');
  });

  it('sin saldo real deja saldoReal, diferencia y nota en null, nunca en cero', async () => {
    const cuentaId = await crearCuentaBanco(fx.db, { juntaId: 1 });
    const id = await crearConciliacion(fx.db, { juntaId: 1, cuentaId, desde: '2026-09-01', hasta: '2026-09-30', saldoInicial: '50.00' });

    const c = cabeceraConciliacionSchema.parse(await obtenerCabecera(tx, 1, id));
    expect(c.diferencia).toBeNull();
    expect(c.cuentas[0]).toMatchObject({ saldoReal: null, diferencia: null, nota: null, saldoFinal: '50.00' });
  });

  it('marca reemplazada la versión anterior del mismo origen y periodo', async () => {
    const cuentaId = await crearCuentaBanco(fx.db, { juntaId: 1 });
    const vieja = await crearConciliacion(fx.db, { juntaId: 1, cuentaId, desde: '2026-08-01', hasta: '2026-08-31' });
    const nueva = await crearConciliacion(fx.db, { juntaId: 1, cuentaId, desde: '2026-08-01', hasta: '2026-08-31' });

    expect(await obtenerCabecera(tx, 1, vieja)).toMatchObject({ estado: 'reemplazada', reemplazadaPor: nueva });
    expect(await obtenerCabecera(tx, 1, nueva)).toMatchObject({ estado: 'vigente', reemplazadaPor: null });
  });

  it('marca desactualizada con cambiosPosteriores cuando aparece un movimiento del periodo', async () => {
    const cuentaId = await crearCuentaBanco(fx.db, { juntaId: 1 });
    const id = await crearConciliacion(fx.db, { juntaId: 1, cuentaId, desde: '2026-07-01', hasta: '2026-07-31' });
    await crearMovimiento(fx.db, { cuentaId, categoria: 'Otros ingresos', fecha: '2026-07-15', monto: '10.00' });

    const c = await obtenerCabecera(tx, 1, id);
    expect(c.estado).toBe('desactualizada');
    expect(c.cambiosPosteriores).toMatchObject({ cantidad: 1 });
    expect(c.cambiosPosteriores?.ultimoEn).toMatch(/Z$/);
  });

  it('otra junta, id inexistente o mayor que MAX_SAFE_INTEGER → NOT_FOUND', async () => {
    const cuentaId = await crearCuentaBanco(fx.db, { juntaId: 1 });
    const id = await crearConciliacion(fx.db, { juntaId: 1, cuentaId, desde: '2026-06-01', hasta: '2026-06-30' });

    await expect(obtenerCabecera(tx, 2, id)).rejects.toEqual(noEncontrada);
    await expect(obtenerCabecera(tx, 1, '9223372036854775807')).rejects.toEqual(noEncontrada);
    await expect(obtenerCabecera(tx, 1, '9007199254740993')).rejects.toEqual(noEncontrada);
  });
});

describe('listarHistorial', () => {
  it('ordena por hasta DESC, filtra por cuenta y estado y conserva el total en página vacía', async () => {
    const cuentaId = await crearCuentaBanco(fx.db, { juntaId: 1 });
    const enero = await crearConciliacion(fx.db, { juntaId: 1, cuentaId, desde: '2026-01-01', hasta: '2026-01-31' });
    const febrero = await crearConciliacion(fx.db, { juntaId: 1, cuentaId, desde: '2026-02-01', hasta: '2026-02-28' });
    const febreroV2 = await crearConciliacion(fx.db, { juntaId: 1, cuentaId, desde: '2026-02-01', hasta: '2026-02-28' });

    const todo = await listarHistorial(tx, 1, { cuentaId, limit: 20, offset: 0 });
    expect(todo.total).toBe(3);
    expect(todo.items.map(i => i.conciliacionId)).toEqual([febreroV2, febrero, enero]);
    todo.items.forEach(i => itemHistorialSchema.parse(i));

    const vigentes = await listarHistorial(tx, 1, { cuentaId, estado: 'vigente', limit: 20, offset: 0 });
    expect(vigentes.items.map(i => i.conciliacionId)).toEqual([febreroV2, enero]);

    const rango = await listarHistorial(tx, 1, { cuentaId, desde: '2026-02-10', hasta: '2026-03-31', limit: 20, offset: 0 });
    expect(rango.items.map(i => i.conciliacionId)).toEqual([febreroV2, febrero]);

    const vacia = await listarHistorial(tx, 1, { cuentaId, limit: 20, offset: 50 });
    expect(vacia).toEqual({ items: [], total: 3 });
  });

  it('no devuelve conciliaciones de otra junta', async () => {
    const cuentaJ2 = await crearCuentaBanco(fx.db, { juntaId: 2 });
    await crearConciliacion(fx.db, { juntaId: 2, cuentaId: cuentaJ2, desde: '2026-05-01', hasta: '2026-05-31', generadoPor: USUARIO_JUNTA_2 });

    expect(await listarHistorial(tx, 1, { cuentaId: cuentaJ2, limit: 20, offset: 0 })).toEqual({ items: [], total: 0 });
    expect((await listarHistorial(tx, 2, { cuentaId: cuentaJ2, limit: 20, offset: 0 })).total).toBe(1);
  });
});

// La junta 3 solo la usa este bloque: el resumen es de toda la junta.
describe('obtenerResumenHistorial', () => {
  it('resume solo versiones no reemplazadas, sin repetir meses, con huecos y conciliaciones por revisar', async () => {
    expect(resumenHistorialSchema.parse(await obtenerResumenHistorial(tx, 3))).toEqual({
      ultimoCierre: null, mesesConciliados: 0, mesesConHuecos: [], diferenciaAcumulada: '0.00', porRevisar: 0,
    });

    const base = { juntaId: 3, generadoPor: USUARIO_JUNTA_3 };
    const cuentaId = await crearCuentaBanco(fx.db, { juntaId: 3, banco: 'Banco Resumen' });
    await crearConciliacion(fx.db, { ...base, cuentaId, desde: '2026-01-01', hasta: '2026-01-31' });
    await crearConciliacion(fx.db, { ...base, cuentaId, desde: '2026-02-01', hasta: '2026-02-28' });
    await crearConciliacion(fx.db, { ...base, cuentaId, desde: '2026-02-01', hasta: '2026-02-28' });
    await crearConciliacion(fx.db, { ...base, cuentaId, desde: '2026-04-01', hasta: '2026-04-30' });
    await crearConciliacion(fx.db, { ...base, cuentaId, desde: '2026-05-01', hasta: '2026-06-10' });
    await crearMovimiento(fx.db, { cuentaId, categoria: 'Otros ingresos', fecha: '2026-04-15', monto: '5.00', usuarioId: USUARIO_JUNTA_3 });

    const esperado = {
      ultimoCierre: '2026-06-10', mesesConciliados: 5, mesesConHuecos: ['2026-03'], diferenciaAcumulada: '0.00', porRevisar: 1,
    };
    expect(resumenHistorialSchema.parse(await obtenerResumenHistorial(tx, 3))).toEqual(esperado);

    // fn_generar_conciliacion impide conciliar una cuenta en otro origen (CO002); el fixture escribe en las tablas
    // directamente, así que aquí sí conviven. Aun así el mes no se cuenta dos veces.
    const porBanco = await crearConciliacion(fx.db, { ...base, cuentaId, origen: 'banco', desde: '2026-01-01', hasta: '2026-01-31' });
    expect(await obtenerCabecera(tx, 3, porBanco)).toMatchObject({ origen: { tipo: 'banco', banco: 'Banco Resumen' }, estado: 'vigente' });
    expect(await obtenerResumenHistorial(tx, 3)).toEqual(esperado);
  });
});

describe('listarDetalle', () => {
  it('lista líneas en orden con saldo acumulado, categoría y movimientoId como texto', async () => {
    const cuentaId = await crearCuentaBanco(fx.db, { juntaId: 1 });
    const id = await crearConciliacion(fx.db, {
      juntaId: 1, cuentaId, desde: '2026-04-01', hasta: '2026-04-30', saldoInicial: '200.00',
      movimientos: [
        { fecha: '2026-04-02', categoria: 'Mensualidades', monto: '75.50' },
        { fecha: '2026-04-03', categoria: 'Mantenimiento', monto: '25.50' },
      ],
    });

    const { items, total } = await listarDetalle(tx, 1, id, { limit: 100, offset: 0 });
    expect(total).toBe(3);
    items.forEach(l => lineaDetalleSchema.parse(l));
    expect(items.map(l => [l.linea, l.tipoLinea, l.debe, l.haber, l.saldo, l.categoria])).toEqual([
      [1, 'saldo_inicial', '200.00', '0.00', '200.00', null],
      [2, 'movimiento', '75.50', '0.00', '275.50', 'Mensualidades'],
      [3, 'movimiento', '0.00', '25.50', '250.00', 'Mantenimiento'],
    ]);
    expect(items[0]!.movimientoId).toBeNull();
    expect(items[1]!.movimientoId).toMatch(/^\d+$/);

    const pagina = await listarDetalle(tx, 1, id, { limit: 1, offset: 1 });
    expect(pagina.total).toBe(3);
    expect(pagina.items.map(l => l.linea)).toEqual([2]);
    expect(await listarDetalle(tx, 1, id, { limit: 100, offset: 10 })).toEqual({ items: [], total: 3 });

    expect(await listarDetalle(tx, 1, id, { cuentaId: cuentaId + 1000, limit: 100, offset: 0 })).toEqual({ items: [], total: 0 });
  });

  it('conciliación de otra junta → NOT_FOUND, sin líneas ajenas', async () => {
    const cuentaId = await crearCuentaBanco(fx.db, { juntaId: 1 });
    const id = await crearConciliacion(fx.db, { juntaId: 1, cuentaId, desde: '2026-03-01', hasta: '2026-03-31' });

    await expect(listarDetalle(tx, 2, id, { limit: 100, offset: 0 })).rejects.toEqual(noEncontrada);
  });
});
