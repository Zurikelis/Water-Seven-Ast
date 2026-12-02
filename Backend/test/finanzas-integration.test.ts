import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  startFixture, seedOperacion, abonadoBody, conexionBody,
  type Fixture, type SeedIds,
} from './helpers-integration.js';

const contractUrl = new URL('../../Frontend/src/lib/modulos/contratos.ts', import.meta.url).href;
const schemas: Record<string, { parse: (value: unknown) => unknown }> = await import(contractUrl);

describe('Finanzas Integration Tests (Routes, Contracts, Rules & Isolation)', () => {
  let f: Fixture;

  beforeAll(async () => {
    f = await startFixture();
  }, 60000);

  beforeEach(async () => {
    await f.reset();
  });

  afterAll(async () => {
    await f?.close();
  });

  function validate(schema: string, value: unknown) {
    expect(() => schemas[schema]!.parse(value), `Error validando esquema ${schema}`).not.toThrow();
  }

  it('1. Cumple contratos Zod del Frontend para todos los endpoints de Finanzas', async () => {
    const rootToken = await f.token('demo.root');
    const adminToken = await f.token('demo.admin_a');

    // 1.1 Categorías y mapeo iniciales
    const catList = (await f.req('GET', '/juntas/1/categorias-financieras', adminToken)).json();
    validate('categoriasRespuestaSchema', catList);

    const mapeoList = (await f.req('GET', '/juntas/1/mapeo-cargo-categoria', adminToken)).json();
    validate('mapeoRespuestaSchema', mapeoList);

    // 1.2 Crear categoría con superadmin
    const nuevaCat = (
      await f.req(
        'POST',
        '/juntas/1/categorias-financieras',
        rootToken,
        { nombre: 'Materiales Fontaneria', tipo: 'egreso' },
        201
      )
    ).json();
    validate('categoriaSchema', nuevaCat);

    // 1.3 Editar categoría
    const catEditada = (
      await f.req('PATCH', `/juntas/1/categorias-financieras/${nuevaCat.categoriaId}`, rootToken, {
        nombre: 'Materiales y Accesorios',
      })
    ).json();
    validate('categoriaSchema', catEditada);

    // 1.4 Crear cuenta bancaria y caja
    const cuentaBancaria = (
      await f.req(
        'POST',
        '/juntas/1/cuentas-bancarias',
        adminToken,
        {
          alias: 'BAC Operativa',
          tipo: 'corriente',
          banco: 'Banco BAC Credomatic',
          numeroCuenta: '987654321',
          saldoInicial: '5000.00',
        },
        201
      )
    ).json();
    validate('cuentaSchema', cuentaBancaria);

    const caja = (
      await f.req(
        'POST',
        '/juntas/1/cuentas-bancarias',
        adminToken,
        {
          alias: 'Caja Recaudadora',
          tipo: 'caja',
          saldoInicial: '500.00',
        },
        201
      )
    ).json();
    validate('cuentaSchema', caja);

    // 1.5 Listar cuentas
    const listaCuentas = (await f.req('GET', '/juntas/1/cuentas-bancarias', adminToken)).json();
    validate('cuentasRespuestaSchema', listaCuentas);
    expect(listaCuentas).toHaveLength(2);

    // 1.6 Editar cuenta
    const cuentaEditada = (
      await f.req('PATCH', `/juntas/1/cuentas-bancarias/${cuentaBancaria.cuentaId}`, adminToken, {
        alias: 'BAC Principal Modificada',
      })
    ).json();
    validate('cuentaSchema', cuentaEditada);

    // 1.7 Registrar gasto manual
    const gasto = (
      await f.req(
        'POST',
        '/juntas/1/movimientos',
        adminToken,
        {
          categoriaId: nuevaCat.categoriaId,
          cuentaId: cuentaBancaria.cuentaId,
          monto: '1200.00',
          descripcion: 'Compra tuberia PVC 2 pulg',
          comprobanteRef: 'FACT-9921',
        },
        201
      )
    ).json();
    validate('movimientoSchema', gasto);

    // 1.8 Listar movimientos y detalle
    const movs = (await f.req('GET', '/juntas/1/movimientos', adminToken)).json();
    validate('movimientosRespuestaSchema', movs);
    expect(movs.total).toBe(1);
    expect(movs.resumen.egresos).toBe('1200.00');
    expect(movs.resumen.neto).toBe('-1200.00');

    const detalle = (await f.req('GET', `/juntas/1/movimientos/${gasto.movimientoId}`, adminToken)).json();
    validate('movimientoSchema', detalle);

    // 1.9 Registrar saldo de corte
    const saldo = (
      await f.req(
        'POST',
        '/juntas/1/saldos-bancarios',
        adminToken,
        {
          cuentaId: cuentaBancaria.cuentaId,
          fechaCorte: '2026-10-31',
          saldo: '3800.00',
        },
        201
      )
    ).json();
    validate('saldoBancarioSchema', saldo);

    const saldosLista = (await f.req('GET', '/juntas/1/saldos-bancarios', adminToken)).json();
    // Frontend no exporta saldosRespuestaSchema; validamos como array de saldoBancarioSchema
    expect(Array.isArray(saldosLista)).toBe(true);
    for (const item of saldosLista) validate('saldoBancarioSchema', item);

    // 1.10 Conciliación
    const conciliacion = (
      await f.req('GET', '/juntas/1/saldos-bancarios/conciliacion?fechaCorte=2026-10-31', adminToken)
    ).json();
    validate('conciliacionRespuestaSchema', conciliacion);

    // 1.11 Informes
    const mensual = (await f.req('GET', '/juntas/1/informes/resumen-mensual', adminToken)).json();
    validate('resumenesMensualesSchema', mensual);

    const trimestral = (await f.req('GET', '/juntas/1/informes/resumen-trimestral?anio=2026', adminToken)).json();
    validate('resumenesTrimestralesSchema', trimestral);

    const gastosCat = (await f.req('GET', '/juntas/1/informes/gastos-por-categoria', adminToken)).json();
    validate('gastosCategoriaRespuestaSchema', gastosCat);

    const recaudacion = (await f.req('GET', '/juntas/1/informes/recaudacion-por-concepto', adminToken)).json();
    validate('recaudacionRespuestaSchema', recaudacion);
  });

  it('2. Calcula saldoCalculado correctamente con saldoInicial y movimientos registrados', async () => {
    const adminToken = await f.token('demo.admin_a');
    const rootToken = await f.token('demo.root');

    const catGasto = (
      await f.req(
        'POST',
        '/juntas/1/categorias-financieras',
        rootToken,
        { nombre: 'Combustible Bomba', tipo: 'egreso' },
        201
      )
    ).json();

    const cuenta = (
      await f.req(
        'POST',
        '/juntas/1/cuentas-bancarias',
        adminToken,
        {
          alias: 'Fondo Operativo',
          tipo: 'caja',
          saldoInicial: '1000.00',
        },
        201
      )
    ).json();

    // Saldo inicial es 1000.00
    expect(cuenta.saldoCalculado).toBe('1000.00');

    // Registrar un gasto de 300.00
    const gasto1 = (
      await f.req(
        'POST',
        '/juntas/1/movimientos',
        adminToken,
        {
          categoriaId: catGasto.categoriaId,
          cuentaId: cuenta.cuentaId,
          monto: '300.00',
          descripcion: 'Diesel generador',
        },
        201
      )
    ).json();

    // Consultar cuenta: saldoCalculado debe ser 700.00
    const cuentas1 = (await f.req('GET', '/juntas/1/cuentas-bancarias', adminToken)).json();
    expect(cuentas1[0].saldoCalculado).toBe('700.00');

    // Registrar un segundo gasto de 200.00
    await f.req(
      'POST',
      '/juntas/1/movimientos',
      adminToken,
      {
        categoriaId: catGasto.categoriaId,
        cuentaId: cuenta.cuentaId,
        monto: '200.00',
        descripcion: 'Aceite motor',
      },
      201
    );

    const cuentas2 = (await f.req('GET', '/juntas/1/cuentas-bancarias', adminToken)).json();
    expect(cuentas2[0].saldoCalculado).toBe('500.00');

    // Anular el primer gasto (300.00) -> el saldo calculado debe volver a 800.00
    await f.req('POST', `/juntas/1/movimientos/${gasto1.movimientoId}/anulacion`, adminToken, {
      motivo: 'Gasto cargado por error',
    });

    const cuentas3 = (await f.req('GET', '/juntas/1/cuentas-bancarias', adminToken)).json();
    expect(cuentas3[0].saldoCalculado).toBe('800.00');
  });

  it('3. Protege ingresos automáticos de pagos impidiendo su anulación manual en finanzas', async () => {
    const adminToken = await f.token('demo.admin_a');
    const rootToken = await f.token('demo.root');

    // Preparar el flujo completo de operación para generar un pago real
    const ids = await seedOperacion(f.db);
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Tegucigalpa' }).format(new Date());
    const period = `${today.slice(0, 7)}-01`;

    // Crear abonado y conexión activa
    const abonado = (await f.req('POST', '/juntas/1/abonados', adminToken, abonadoBody(ids), 201)).json();
    const conexion = (await f.req('POST', '/juntas/1/conexiones', adminToken,
      conexionBody(abonado.abonadoId, ids), 201)).json();
    await f.req('POST', `/juntas/1/conexiones/${conexion.conexionId}/activar`, adminToken, {});

    // Generar mensualidad y registrar pago
    await f.req('POST', '/juntas/1/mensualidades/generar', adminToken, { periodo: period });
    await f.req('POST', '/juntas/1/pagos', adminToken, {
      conexionId: conexion.conexionId,
      monto: '150.00',
      metodo: 'efectivo',
      fecha: today,
    }, 201);

    // Buscar el movimiento generado por el pago (tiene pago_id != null)
    const movResult = await f.db.query<{ id: number }>(
      `SELECT movimiento_id AS id FROM public.movimientos WHERE pago_id IS NOT NULL ORDER BY movimiento_id DESC LIMIT 1`
    );
    expect(movResult.rows.length).toBeGreaterThan(0);
    const movPagoId = movResult.rows[0]!.id;

    // Intentar anular el movimiento desde finanzas debe ser rechazado con 409 CONFLICT
    const res = await f.req(
      'POST',
      `/juntas/1/movimientos/${movPagoId}/anulacion`,
      adminToken,
      { motivo: 'Intento de anulación directa' },
      409
    );
    expect(res.body).toContain('pago');
  });

  it('4. Valida conciliación de saldos por fecha de corte y detección de diferencias', async () => {
    const adminToken = await f.token('demo.admin_a');
    const rootToken = await f.token('demo.root');

    const catGasto = (
      await f.req(
        'POST',
        '/juntas/1/categorias-financieras',
        rootToken,
        { nombre: 'Reparaciones', tipo: 'egreso' },
        201
      )
    ).json();

    const cuenta = (
      await f.req(
        'POST',
        '/juntas/1/cuentas-bancarias',
        adminToken,
        {
          alias: 'Banco Conciliacion',
          tipo: 'corriente',
          banco: 'Ficohsa',
          numeroCuenta: '112233',
          saldoInicial: '10000.00',
        },
        201
      )
    ).json();

    // Gasto de 2500.00 con fecha 2026-10-15
    await f.req(
      'POST',
      '/juntas/1/movimientos',
      adminToken,
      {
        categoriaId: catGasto.categoriaId,
        cuentaId: cuenta.cuentaId,
        fecha: '2026-10-15',
        monto: '2500.00',
        descripcion: 'Reparacion bomba principal',
      },
      201
    );

    // Saldo calculado al 2026-10-31 es 7500.00
    // Registrar saldo real en banco de 7400.00 (diferencia de -100.00 por comisiones bancarias)
    await f.req(
      'POST',
      '/juntas/1/saldos-bancarios',
      adminToken,
      {
        cuentaId: cuenta.cuentaId,
        fechaCorte: '2026-10-31',
        saldo: '7400.00',
      },
      201
    );

    const conciliacion = (
      await f.req('GET', '/juntas/1/saldos-bancarios/conciliacion?fechaCorte=2026-10-31', adminToken)
    ).json();

    const item = conciliacion.find((c: any) => c.cuentaId === cuenta.cuentaId);
    expect(item).toBeDefined();
    expect(item.saldoCalculado).toBe('7500.00');
    expect(item.saldoRegistrado).toBe('7400.00');
    expect(item.diferencia).toBe('-100.00');
  });

  it('5. Aplica control de acceso RBAC estricto y aislamiento entre juntas', async () => {
    const admin1Token = await f.token('demo.admin_a'); // Junta 1
    const admin2Token = await f.token('demo.admin_b'); // Junta 2
    const rootToken = await f.token('demo.root');

    // 5.1 Crear cuenta en Junta 1
    const cuentaJ1 = (
      await f.req(
        'POST',
        '/juntas/1/cuentas-bancarias',
        admin1Token,
        {
          alias: 'Caja Secreta Junta 1',
          tipo: 'caja',
          saldoInicial: '1000.00',
        },
        201
      )
    ).json();

    // 5.2 Admin de Junta 2 intenta consultar cuentas de Junta 1 -> 403 FORBIDDEN
    await f.req('GET', '/juntas/1/cuentas-bancarias', admin2Token, undefined, 403);

    // 5.3 Admin de Junta 2 consulta sus propias cuentas de Junta 2 -> vacío, no ve las de Junta 1
    const cuentasJ2 = (await f.req('GET', '/juntas/2/cuentas-bancarias', admin2Token)).json();
    expect(cuentasJ2).toHaveLength(0);

    // 5.4 Admin de Junta 1 (no superadmin) intenta crear categoría global -> 403 FORBIDDEN
    await f.req(
      'POST',
      '/juntas/1/categorias-financieras',
      admin1Token,
      { nombre: 'Intento de categoria', tipo: 'egreso' },
      403
    );

    // 5.5 Solo superadmin puede modificar categorías globales
    await f.req(
      'POST',
      '/juntas/1/categorias-financieras',
      rootToken,
      { nombre: 'Categoria Superadmin', tipo: 'egreso' },
      201
    );
  });
});
