import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedDevelopmentFixture } from '../scripts/development-fixture.js';
import { SecurityTx } from '../src/security/repository.js';
import { categoriaReporteSchema } from '../src/modules/conciliaciones/conciliaciones.schema.js';
import {
  calcularIndicadores, listarCategoriasDelAnio, listarCuentasAlCierre, listarMesesConciliados, resolverAnio,
} from '../src/modules/conciliaciones/conciliaciones.reportes.repository.js';
import { crearConciliacion, crearCuentaBanco, USUARIO_JUNTA_2 } from './conciliaciones-fixture.js';
import { hoyMas, seedCategorias } from './finanzas-fixture.js';
import { createIntegrationDatabase, type DatabaseFixture } from './integration-database.js';

// Parte del reporte anual que sale de las tablas 026. Recaudación, cobertura y existencia de cuentas (028)
// se prueban aquí cuando la referencia 028 esté sincronizada (guía §7 Paso 3).

let fx: DatabaseFixture;
let tx: SecurityTx;
let cuentaId: number;
const ANIO = 2025;

beforeAll(async () => {
  fx = await createIntegrationDatabase();
  await seedDevelopmentFixture(fx.db, 'hash-no-usado-en-estas-pruebas');
  await seedCategorias(fx.db as unknown as PGlite);
  tx = new SecurityTx(fx.pool);

  cuentaId = await crearCuentaBanco(fx.db, { juntaId: 1, banco: 'BAC', alias: 'Operativa', saldoInicial: '1000.00' });
  // Marzo: una versión reemplazada y su reemplazo; solo cuenta la vigente.
  await crearConciliacion(fx.db, {
    juntaId: 1, cuentaId, desde: '2025-03-01', hasta: '2025-03-31', saldoInicial: '1000.00',
    movimientos: [{ fecha: '2025-03-02', categoria: 'Otros ingresos', monto: '999.00' }],
  });
  await crearConciliacion(fx.db, {
    juntaId: 1, cuentaId, desde: '2025-03-01', hasta: '2025-03-31', saldoInicial: '1000.00',
    movimientos: [
      { fecha: '2025-03-05', categoria: 'Mensualidades', monto: '200.00' },
      { fecha: '2025-03-10', categoria: 'Mantenimiento', monto: '50.00' },
    ],
  });
  // Abril: sigue el saldo de marzo. Junio queda cubierto a medias por un periodo de mayo a junio.
  await crearConciliacion(fx.db, {
    juntaId: 1, cuentaId, desde: '2025-04-01', hasta: '2025-04-30', saldoInicial: '1150.00',
    movimientos: [{ fecha: '2025-04-02', categoria: 'Otros ingresos', monto: '100.00' }],
    saldoReal: '1250.00',
  });
  await crearConciliacion(fx.db, {
    juntaId: 1, cuentaId, desde: '2025-05-01', hasta: '2025-06-10', saldoInicial: '1250.00',
    movimientos: [{ fecha: '2025-05-20', categoria: 'Mantenimiento', monto: '10.00' }],
  });

  // Otra junta con importes propios que no deben aparecer.
  const ajena = await crearCuentaBanco(fx.db, { juntaId: 2 });
  await crearConciliacion(fx.db, {
    juntaId: 2, cuentaId: ajena, desde: '2025-03-01', hasta: '2025-03-31', generadoPor: USUARIO_JUNTA_2,
    movimientos: [{ fecha: '2025-03-03', categoria: 'Mensualidades', monto: '7777.00' }],
  });
}, 60000);
afterAll(async () => { await fx?.db.close(); });

describe('resolverAnio', () => {
  it('usa el año de fn_hoy() por defecto y rechaza un año futuro', async () => {
    const actual = Number((await hoyMas(fx.db as unknown as PGlite)).slice(0, 4));
    expect(await resolverAnio(tx)).toBe(actual);
    expect(await resolverAnio(tx, ANIO)).toBe(ANIO);
    await expect(resolverAnio(tx, actual + 1)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });
});

describe('listarMesesConciliados', () => {
  it('devuelve los doce meses con importes solo donde hay conciliación vigente, sin versiones reemplazadas', async () => {
    const meses = await listarMesesConciliados(tx, 1, ANIO);
    expect(meses.map(m => m.mes)).toEqual(Array.from({ length: 12 }, (_, i) => `2025-${String(i + 1).padStart(2, '0')}`));
    expect(meses.every(m => m.estadoMes === 'terminado')).toBe(true);

    const vacio = { saldoInicial: null, ingresos: null, egresos: null, resultado: null, saldoFinal: null };
    const porMes = Object.fromEntries(meses.map(({ mes, estadoMes: _e, ...importes }) => [mes, importes]));
    expect(porMes['2025-02']).toEqual(vacio);
    expect(porMes['2025-03']).toEqual({ saldoInicial: '1000.00', ingresos: '200.00', egresos: '50.00', resultado: '150.00', saldoFinal: '1150.00' });
    expect(porMes['2025-04']).toEqual({ saldoInicial: '1150.00', ingresos: '100.00', egresos: '0.00', resultado: '100.00', saldoFinal: '1250.00' });
    expect(porMes['2025-05']).toEqual({ saldoInicial: '1250.00', ingresos: '0.00', egresos: '10.00', resultado: '-10.00', saldoFinal: '1240.00' });
    // Junio sin movimientos pero cubierto hasta el 10: arrastra el saldo, la cobertura parcial la marcará el 028.
    expect(porMes['2025-06']).toEqual({ saldoInicial: '1240.00', ingresos: '0.00', egresos: '0.00', resultado: '0.00', saldoFinal: '1240.00' });
    expect(porMes['2025-07']).toEqual(vacio);
  });

  it('marca en curso el mes de fn_hoy() y futuros los siguientes', async () => {
    const hoy = await hoyMas(fx.db as unknown as PGlite);
    const meses = await listarMesesConciliados(tx, 1, Number(hoy.slice(0, 4)));
    const actual = hoy.slice(0, 7);
    for (const m of meses) {
      expect(m.estadoMes).toBe(m.mes < actual ? 'terminado' : m.mes === actual ? 'en_curso' : 'futuro');
    }
  });
});

describe('listarCategoriasDelAnio', () => {
  it('suma por categoría solo versiones vigentes de la junta, con porcentaje dentro de su tipo', async () => {
    const categorias = await listarCategoriasDelAnio(tx, 1, ANIO);
    categorias.forEach(c => categoriaReporteSchema.parse(c));
    expect(categorias).toEqual([
      { categoria: 'Mantenimiento', tipo: 'egreso', monto: '60.00', porcentaje: '100.00' },
      { categoria: 'Mensualidades', tipo: 'ingreso', monto: '200.00', porcentaje: '66.67' },
      { categoria: 'Otros ingresos', tipo: 'ingreso', monto: '100.00', porcentaje: '33.33' },
    ]);
    expect(await listarCategoriasDelAnio(tx, 1, 2024)).toEqual([]);
  });
});

describe('listarCuentasAlCierre', () => {
  it('toma por cuenta la última conciliación vigente que cierra en el año', async () => {
    expect(await listarCuentasAlCierre(tx, 1, ANIO)).toEqual([expect.objectContaining({
      cuentaId, banco: 'BAC', cuenta: 'Operativa', saldoLibro: '1240.00', saldoReal: null,
    })]);
    expect(await listarCuentasAlCierre(tx, 1, 2024)).toEqual([]);
  });
});

describe('calcularIndicadores', () => {
  it.each(['emitido', 'cobrado'] as const)('no presenta un anual completo si falta %s de un mes elegible', async campo => {
    const base = { estadoMes: 'terminado' as const, ingresos: '100.00', egresos: '20.00', saldoFinal: '80.00',
      cobertura: { estado: 'completa' as const, causa: null }, emitido: '100.00', cobrado: '100.00' };
    const r = await calcularIndicadores(tx, 1, [
      { ...base, mes: '2025-01', [campo]: null },
      { ...base, mes: '2025-02' },
    ]);
    expect(r.recaudacionAnual).toEqual({ valor: null, causa: 'recaudacion_incompleta' });
    expect(r.margenAnual.valor).not.toBeNull();
  });

  // Cobertura y recaudación vienen del 028: aquí se simulan para probar solo las fórmulas.
  async function serie(elegibles: Record<string, { emitido: string; cobrado: string }>) {
    return (await listarMesesConciliados(tx, 1, ANIO)).map(m => ({
      ...m,
      emitido: elegibles[m.mes]?.emitido ?? null,
      cobrado: elegibles[m.mes]?.cobrado ?? null,
      cobertura: elegibles[m.mes]
        ? { estado: 'completa' as const, causa: null }
        : { estado: 'incompleta' as const, causa: 'dias_sin_conciliar' },
    }));
  }

  it('calcula en SQL solo con meses terminados y de cobertura completa', async () => {
    const indicadores = await calcularIndicadores(tx, 1, await serie({
      '2025-03': { emitido: '100.00', cobrado: '90.00' },
      '2025-04': { emitido: '100.00', cobrado: '60.00' },
    }));
    expect(indicadores).toEqual({
      margenAnual: { valor: '83.33', causa: null },
      recaudacionAnual: { valor: '75.00', causa: null },
      mesesDeGastoCubiertos: { valor: '50.00', causa: null },
      // Mayo (10.00 de Mantenimiento) no es elegible y no suma.
      mayorGasto: { categoria: 'Mantenimiento', monto: '50.00' },
    });
  });

  it('devuelve null con causa sin meses elegibles o con denominador en cero', async () => {
    const sinMeses = { valor: null, causa: 'sin_meses_con_cobertura_completa' };
    expect(await calcularIndicadores(tx, 1, await serie({}))).toEqual({
      margenAnual: sinMeses, recaudacionAnual: sinMeses, mesesDeGastoCubiertos: sinMeses, mayorGasto: null,
    });

    // Abril no tiene egresos ni emisión: los cocientes con esos denominadores quedan en null.
    const abril = await calcularIndicadores(tx, 1, await serie({ '2025-04': { emitido: '0.00', cobrado: '0.00' } }));
    expect(abril.recaudacionAnual).toEqual({ valor: null, causa: 'emitido_en_cero_o_sin_dato' });
    expect(abril.mesesDeGastoCubiertos).toEqual({ valor: null, causa: 'egresos_en_cero' });
    expect(abril.margenAnual).toEqual({ valor: '100.00', causa: null });
    expect(abril.mayorGasto).toBeNull();
  });
});
