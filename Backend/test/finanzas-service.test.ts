import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FinanzasService, type FinanzasRepository } from '../src/modules/finanzas/finanzas.service.js';
import {
  cuentaSchema,
  cuentasRespuestaSchema,
  movimientoSchema,
  movimientosRespuestaSchema,
  saldoBancarioSchema,
  saldosRespuestaSchema,
  conciliacionItemSchema,
  conciliacionRespuestaSchema,
  categoriaSchema,
  categoriasRespuestaSchema,
  mapeoSchema,
  mapeoRespuestaSchema,
  resumenMensualSchema,
  resumenTrimestralSchema,
  gastoCategoriaSchema,
  recaudacionSchema,
  type Categoria,
  type Cuenta,
  type Movimiento,
  type MovimientosRespuesta,
  type SaldoBancario,
  type ConciliacionItem,
  type Mapeo,
  type ResumenMensual,
  type ResumenTrimestral,
  type GastoCategoria,
  type Recaudacion,
} from '../src/modules/finanzas/finanzas.schema.js';
import { AppError } from '../src/errors/app-error.js';
import { createCuentaSchema, updateCuentaSchema } from '../src/modules/finanzas/finanzas.schema.js';

describe('FinanzasService (Unit Tests)', () => {
  let mockRepo: FinanzasRepository;
  let service: FinanzasService;

  const mockCategoriaIngreso: Categoria = {
    categoriaId: 1,
    nombre: 'Cobro Agua',
    tipo: 'ingreso',
    estado: 'activo',
  };

  const mockCategoriaEgreso: Categoria = {
    categoriaId: 2,
    nombre: 'Quimicos y Cloro',
    tipo: 'egreso',
    estado: 'activo',
  };

  const mockCategoriaInactiva: Categoria = {
    categoriaId: 3,
    nombre: 'Categoria Inactiva',
    tipo: 'egreso',
    estado: 'inactivo',
  };

  const mockCuentaActiva: Cuenta = {
    cuentaId: 10,
    alias: 'Caja Chica',
    tipo: 'caja',
    banco: null,
    numeroCuenta: null,
    estado: 'activo',
    saldoInicial: '1000.00',
    saldoCalculado: '850.00',
  };

  const mockCuentaInactiva: Cuenta = {
    cuentaId: 11,
    alias: 'Cuenta Antigua',
    tipo: 'ahorro',
    banco: 'Banco Atlantida',
    numeroCuenta: '0012345678',
    estado: 'inactivo',
    saldoInicial: '500.00',
    saldoCalculado: '500.00',
  };

  const mockMovimientoManual: Movimiento = {
    movimientoId: 100,
    cuentaId: 10,
    cuentaAlias: 'Caja Chica',
    banco: null,
    tipoCuenta: 'caja',
    categoriaId: 2,
    categoria: 'Quimicos y Cloro',
    tipoMovimiento: 'egreso',
    pagoId: null,
    monto: '150.00',
    fecha: '2026-11-12',
    descripcion: 'Compra de tuberias',
    comprobanteRef: 'FACT-001',
    estado: 'registrado',
    usuarioId: 5,
    fechaRegistro: '2026-11-12T10:00:00Z',
    anulado: null,
  };

  const mockMovimientoPago: Movimiento = {
    ...mockMovimientoManual,
    movimientoId: 200,
    pagoId: 50,
    tipoMovimiento: 'ingreso',
    categoriaId: 1,
    categoria: 'Cobro Agua',
    descripcion: 'Cobro de recibo R-001',
  };

  const mockMovimientoAnulado: Movimiento = {
    ...mockMovimientoManual,
    movimientoId: 300,
    estado: 'anulado',
    anulado: {
      por: 5,
      en: '2026-11-12T12:00:00Z',
      motivo: 'Duplicado',
    },
  };

  const mockSaldoBancario: SaldoBancario = {
    saldoId: 1,
    cuentaId: 10,
    cuentaAlias: 'Caja Chica',
    fechaCorte: '2026-10-31',
    saldo: '850.00',
    usuarioId: 5,
  };

  const mockConciliacionItem: ConciliacionItem = {
    cuentaId: 10,
    alias: 'Caja Chica',
    saldoRegistrado: '850.00',
    saldoCalculado: '850.00',
    diferencia: '0.00',
  };

  const mockMapeo: Mapeo = {
    tipoCargo: 'mensualidad',
    categoriaId: 1,
    categoria: 'Cobro Agua',
  };

  const mockResumenMensual: ResumenMensual = {
    mes: '2026-10-01',
    ingresos: '1000.00',
    egresos: '150.00',
    resultadoNeto: '850.00',
  };

  const mockResumenTrimestral: ResumenTrimestral = {
    anio: 2026,
    trimestre: 3,
    inicio: '2026-07-01',
    fin: '2026-09-30',
    saldoInicial: '1000.00',
    ingresosMensualidades: '5000.00',
    otrosIngresos: '0.00',
    gastos: '2000.00',
    saldoCalculado: '4000.00',
    saldoRegistrado: '4000.00',
    diferencia: '0.00',
  };

  const mockGastoCategoria: GastoCategoria = {
    mes: '2026-10-01',
    categoriaId: 2,
    categoria: 'Quimicos y Cloro',
    cantidadMovimientos: 1,
    totalEgresos: '150.00',
  };

  const mockRecaudacion: Recaudacion = {
    fechaPago: '2026-10-15',
    concepto: 'mensualidad',
    aplicaciones: 5,
    montoRecaudado: '1250.00',
  };

  beforeEach(() => {
    mockRepo = {
      listarCategorias: vi.fn().mockResolvedValue([mockCategoriaIngreso, mockCategoriaEgreso]),
      findCategoriaById: vi.fn().mockImplementation(async (id: number) => {
        if (id === 1) return mockCategoriaIngreso;
        if (id === 2) return mockCategoriaEgreso;
        if (id === 3) return mockCategoriaInactiva;
        return null;
      }),
      findCategoriaByNombreYTipo: vi.fn().mockImplementation(async (nombre: string, tipo: string) => {
        if (nombre.toLowerCase() === 'cobro agua' && tipo === 'ingreso') return mockCategoriaIngreso;
        if (nombre.toLowerCase() === 'quimicos y cloro' && tipo === 'egreso') return mockCategoriaEgreso;
        return null;
      }),
      checkCategoriaEnMapeo: vi.fn().mockImplementation(async (id: number) => id === 1),
      crearCategoria: vi.fn().mockResolvedValue(mockCategoriaIngreso),
      actualizarCategoria: vi.fn().mockResolvedValue(mockCategoriaIngreso),
      cambiarEstadoCategoria: vi.fn().mockResolvedValue(undefined),

      listarCuentas: vi.fn().mockResolvedValue([mockCuentaActiva]),
      findCuentaById: vi.fn().mockImplementation(async (_juntaId: number, cuentaId: number) => {
        if (cuentaId === 10) return mockCuentaActiva;
        if (cuentaId === 11) return mockCuentaInactiva;
        return null;
      }),
      crearCuenta: vi.fn().mockResolvedValue(mockCuentaActiva),
      actualizarCuenta: vi.fn().mockResolvedValue(mockCuentaActiva),
      cambiarEstadoCuenta: vi.fn().mockResolvedValue(undefined),
      aliasDeCuentas: vi.fn().mockResolvedValue([{ cuentaId: 10, alias: 'Caja Chica' }, { cuentaId: 12, alias: 'Banco Principal' }]),
      saldoParaEgreso: vi.fn().mockResolvedValue({ saldo: '850.00', alcanza: true }),

      listarMapeosCargos: vi.fn().mockResolvedValue([mockMapeo]),
      findMapeoCargo: vi.fn().mockImplementation(async (tipo: string) => {
        if (tipo === 'mensualidad') return mockMapeo;
        return null;
      }),
      actualizarMapeoCargo: vi.fn().mockResolvedValue(mockMapeo),

      listarMovimientos: vi.fn().mockResolvedValue({
        items: [mockMovimientoManual],
        total: 1,
        resumen: {
          ingresos: '0.00',
          egresos: '150.00',
          neto: '-150.00',
        },
      }),
      findMovimientoById: vi.fn().mockImplementation(async (_juntaId: number, id: number) => {
        if (id === 100) return mockMovimientoManual;
        if (id === 200) return mockMovimientoPago;
        if (id === 300) return mockMovimientoAnulado;
        return null;
      }),
      crearGastoManual: vi.fn().mockResolvedValue(mockMovimientoManual),
      anularMovimiento: vi.fn().mockResolvedValue(mockMovimientoAnulado),

      listarSaldos: vi.fn().mockResolvedValue([mockSaldoBancario]),
      findSaldoById: vi.fn().mockImplementation(async (_juntaId: number, id: number) => {
        if (id === 1) return mockSaldoBancario;
        return null;
      }),
      existeSaldoEnFecha: vi.fn().mockImplementation(async (_cuentaId: number, fecha: string) => fecha === '2026-10-31'),
      registrarSaldo: vi.fn().mockResolvedValue(mockSaldoBancario),
      obtenerConciliacion: vi.fn().mockResolvedValue([mockConciliacionItem]),

      obtenerResumenMensual: vi.fn().mockResolvedValue([mockResumenMensual]),
      obtenerResumenTrimestral: vi.fn().mockResolvedValue([mockResumenTrimestral]),
      obtenerGastosPorCategoria: vi.fn().mockResolvedValue([mockGastoCategoria]),
      obtenerRecaudacionPorConcepto: vi.fn().mockResolvedValue([mockRecaudacion]),
    };

    service = new FinanzasService(mockRepo);
  });

  // ==========================================
  // 1. Contratos y Validación de Esquemas
  // ==========================================
  describe('Contratos Zod y Esquemas de Finanzas', () => {
    it('cuentaSchema valida estructura con saldoCalculado y saldoInicial', () => {
      expect(() => cuentaSchema.parse(mockCuentaActiva)).not.toThrow();
      expect(() => cuentasRespuestaSchema.parse([mockCuentaActiva, mockCuentaInactiva])).not.toThrow();
    });

    it('movimientoSchema valida movimientos registrados y anulados', () => {
      expect(() => movimientoSchema.parse(mockMovimientoManual)).not.toThrow();
      expect(() => movimientoSchema.parse(mockMovimientoAnulado)).not.toThrow();
      expect(() =>
        movimientosRespuestaSchema.parse({
          items: [mockMovimientoManual],
          total: 1,
          resumen: { ingresos: '0.00', egresos: '150.00', neto: '-150.00' },
        })
      ).not.toThrow();
    });

    it('conciliacionItemSchema y saldoBancarioSchema cumplen contratos', () => {
      expect(() => saldoBancarioSchema.parse(mockSaldoBancario)).not.toThrow();
      expect(() => saldosRespuestaSchema.parse([mockSaldoBancario])).not.toThrow();
      expect(() => conciliacionItemSchema.parse(mockConciliacionItem)).not.toThrow();
      expect(() => conciliacionRespuestaSchema.parse([mockConciliacionItem])).not.toThrow();
    });

    it('categoriaSchema y mapeoSchema cumplen contratos', () => {
      expect(() => categoriaSchema.parse(mockCategoriaIngreso)).not.toThrow();
      expect(() => categoriasRespuestaSchema.parse([mockCategoriaIngreso, mockCategoriaEgreso])).not.toThrow();
      expect(() => mapeoSchema.parse(mockMapeo)).not.toThrow();
      expect(() => mapeoRespuestaSchema.parse([mockMapeo])).not.toThrow();
    });

    it('informes financieros cumplen contratos', () => {
      expect(() => resumenMensualSchema.parse(mockResumenMensual)).not.toThrow();
      expect(() => resumenTrimestralSchema.parse(mockResumenTrimestral)).not.toThrow();
      expect(() => gastoCategoriaSchema.parse(mockGastoCategoria)).not.toThrow();
      expect(() => recaudacionSchema.parse(mockRecaudacion)).not.toThrow();
    });
  });

  // ==========================================
  // 2. Operaciones de Cuentas Bancarias
  // ==========================================
  describe('Cuentas Bancarias y Cajas', () => {
    it('crearCuenta rechaza cuentas bancarias sin banco o numeroCuenta', async () => {
      await expect(
        service.crearCuenta(1, {
          alias: 'BAC Ahorro',
          tipo: 'ahorro',
          banco: null,
          numeroCuenta: null,
          saldoInicial: '0.00',
        })
      ).rejects.toThrow(AppError);
    });

    it('crearCuenta permite tipo caja sin banco ni numeroCuenta', async () => {
      const res = await service.crearCuenta(1, {
        alias: 'Caja Operativa',
        tipo: 'caja',
        saldoInicial: '100.00',
      });
      expect(res).toBeDefined();
      expect(mockRepo.crearCuenta).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ tipo: 'caja', saldoInicial: '100.00' })
      );
    });

    it('consultarCuenta lanza NOT_FOUND si no existe en la junta', async () => {
      await expect(service.consultarCuenta(1, 999)).rejects.toThrow(AppError);
    });

    it('actualizarCuenta rechaza vaciar banco o numeroCuenta en cuenta bancaria', async () => {
      await expect(
        service.actualizarCuenta(1, 11, {
          banco: '',
          numeroCuenta: '0012345678',
        })
      ).rejects.toThrow(AppError);
    });

    it('actualizarCuenta actualiza alias en caja o cuenta bancaria', async () => {
      const res = await service.actualizarCuenta(1, 10, { alias: 'Caja Chica Modificada' });
      expect(res).toBeDefined();
      expect(mockRepo.actualizarCuenta).toHaveBeenCalledWith(1, 10, { alias: 'Caja Chica Modificada' });
    });

    it('cambiarEstadoCuenta cambia estado entre activo e inactivo', async () => {
      await service.cambiarEstadoCuenta(1, 10, false);
      expect(mockRepo.cambiarEstadoCuenta).toHaveBeenCalledWith(1, 10, false);
    });
  });

  // ==========================================
  // 3. Categorías Financieras y Mapeo
  // ==========================================
  describe('Categorías Financieras y Mapeo Contable', () => {
    it('crearCategoria rechaza nombres duplicados para el mismo tipo', async () => {
      await expect(
        service.crearCategoria({
          nombre: 'Cobro Agua',
          tipo: 'ingreso',
        })
      ).rejects.toThrow(AppError);
    });

    it('cambiarEstadoCategoria rechaza desactivar categoría enlazada en mapeo_cargo_categoria', async () => {
      await expect(service.cambiarEstadoCategoria(1, false)).rejects.toThrow(AppError);
    });

    it('actualizarMapeoCargo rechaza asociar a una categoría de tipo egreso', async () => {
      await expect(service.actualizarMapeoCargo('mensualidad', 2)).rejects.toThrow(AppError);
    });

    it('actualizarMapeoCargo rechaza asociar a una categoría inactiva', async () => {
      await expect(service.actualizarMapeoCargo('mensualidad', 3)).rejects.toThrow(AppError);
    });

    it('actualizarMapeoCargo permite asociar a una categoría de tipo ingreso activa', async () => {
      const res = await service.actualizarMapeoCargo('mensualidad', 1);
      expect(res).toBeDefined();
      expect(mockRepo.actualizarMapeoCargo).toHaveBeenCalledWith('mensualidad', 1);
    });
  });

  // ==========================================
  // 4. Movimientos, Gastos y Anulaciones
  // ==========================================
  describe('Movimientos y Control de Flujo', () => {
    it('registrarGastoManual rechaza cuenta inactiva', async () => {
      await expect(
        service.registrarGastoManual(1, 5, {
          cuentaId: 11,
          categoriaId: 2,
          monto: '50.00',
          descripcion: 'Gasto en cuenta inactiva',
        })
      ).rejects.toThrow(AppError);
    });

    it('registrarGastoManual rechaza categoría de tipo ingreso', async () => {
      await expect(
        service.registrarGastoManual(1, 5, {
          cuentaId: 10,
          categoriaId: 1, // ingreso
          monto: '50.00',
          descripcion: 'Gasto con categoría errónea',
        })
      ).rejects.toThrow(AppError);
    });

    it('registrarGastoManual rechaza categoría inactiva', async () => {
      await expect(
        service.registrarGastoManual(1, 5, {
          cuentaId: 10,
          categoriaId: 3, // inactiva
          monto: '50.00',
          descripcion: 'Gasto con categoría inactiva',
        })
      ).rejects.toThrow(AppError);
    });

    it('registrarGastoManual rechaza fecha futura', async () => {
      await expect(
        service.registrarGastoManual(1, 5, {
          cuentaId: 10,
          categoriaId: 2,
          fecha: '2099-01-01',
          monto: '50.00',
          descripcion: 'Gasto futuro',
        })
      ).rejects.toThrow(AppError);
    });

    it('registrarGastoManual registra exitosamente cuando datos son válidos', async () => {
      const mov = await service.registrarGastoManual(1, 5, {
        cuentaId: 10,
        categoriaId: 2,
        fecha: '2026-11-12',
        monto: '150.00',
        descripcion: 'Compra de tubos PVC',
      });
      expect(mov).toBeDefined();
      expect(mockRepo.crearGastoManual).toHaveBeenCalledWith(
        1,
        5,
        expect.objectContaining({ cuentaId: 10, categoriaId: 2 })
      );
    });

    it('anularMovimiento rechaza anular movimiento ya anulado', async () => {
      await expect(service.anularMovimiento(1, 300, 5, { motivo: 'Reanular' })).rejects.toThrow(AppError);
    });

    it('anularMovimiento rechaza anular movimientos originados por cobro de recibos (pagoId !== null)', async () => {
      await expect(
        service.anularMovimiento(1, 200, 5, { motivo: 'Intentar anular ingreso automático' })
      ).rejects.toThrow(AppError);
    });

    it('anularMovimiento anula exitosamente un gasto manual registrado', async () => {
      const res = await service.anularMovimiento(1, 100, 5, { motivo: 'Factura duplicada' });
      expect(res.estado).toBe('anulado');
      expect(mockRepo.anularMovimiento).toHaveBeenCalledWith(1, 100, 5, 'Factura duplicada');
    });

    it('listarMovimientos soporta filtros de búsqueda y paginación', async () => {
      const filtros = { limit: 10, offset: 0, q: 'tuberias', tipo: 'egreso' as const };
      const res = await service.listarMovimientos(1, filtros);
      expect(res.items).toHaveLength(1);
      expect(res.resumen.egresos).toBe('150.00');
      expect(mockRepo.listarMovimientos).toHaveBeenCalledWith(1, filtros);
    });
  });

  // ==========================================
  // 5. Saldos Bancarios y Conciliación
  // ==========================================
  describe('Saldos Bancarios y Conciliación', () => {
    it('registrarSaldo rechaza cuenta inactiva', async () => {
      await expect(
        service.registrarSaldo(1, 5, {
          cuentaId: 11,
          fechaCorte: '2026-10-31',
          saldo: '500.00',
        })
      ).rejects.toThrow(AppError);
    });

    it('registrarSaldo rechaza fecha futura', async () => {
      await expect(
        service.registrarSaldo(1, 5, {
          cuentaId: 10,
          fechaCorte: '2099-12-31',
          saldo: '500.00',
        })
      ).rejects.toThrow(AppError);
    });

    it('registrarSaldo rechaza saldo duplicado en la misma fecha y cuenta', async () => {
      await expect(
        service.registrarSaldo(1, 5, {
          cuentaId: 10,
          fechaCorte: '2026-10-31', // Ya existe
          saldo: '850.00',
        })
      ).rejects.toThrow(AppError);
    });

    it('registrarSaldo registra exitosamente saldo para cuenta activa', async () => {
      const res = await service.registrarSaldo(1, 5, {
        cuentaId: 10,
        fechaCorte: '2026-09-30',
        saldo: '1500.00',
      });
      expect(res).toBeDefined();
      expect(res.saldo).toBe('850.00');
      expect(mockRepo.registrarSaldo).toHaveBeenCalledWith(
        1,
        5,
        expect.objectContaining({ cuentaId: 10, fechaCorte: '2026-09-30', saldo: '1500.00' })
      );
    });

    it('obtenerConciliacion calcula saldos y diferencias a fecha de corte', async () => {
      const res = await service.obtenerConciliacion(1, { fechaCorte: '2026-10-31' });
      expect(res).toHaveLength(1);
      expect(res[0].saldoCalculado).toBe('850.00');
      expect(res[0].saldoRegistrado).toBe('850.00');
      expect(res[0].diferencia).toBe('0.00');
      expect(mockRepo.obtenerConciliacion).toHaveBeenCalledWith(1, '2026-10-31');
    });
  });

  // ==========================================
  // 6. Informes Financieros
  // ==========================================
  describe('Informes Financieros', () => {
    it('obtenerResumenMensual retorna agregados mensuales', async () => {
      const res = await service.obtenerResumenMensual(1, { desde: '2026-01-01', hasta: '2026-12-31' });
      expect(res).toHaveLength(1);
      expect(res[0].resultadoNeto).toBe('850.00');
      expect(mockRepo.obtenerResumenMensual).toHaveBeenCalledWith(1, '2026-01-01', '2026-12-31');
    });

    it('obtenerResumenTrimestral retorna resumen trimestral', async () => {
      const res = await service.obtenerResumenTrimestral(1, { anio: 2026 });
      expect(res).toHaveLength(1);
      expect(res[0].trimestre).toBe(3);
      expect(mockRepo.obtenerResumenTrimestral).toHaveBeenCalledWith(1, 2026);
    });

    it('obtenerGastosPorCategoria retorna desglose de egresos', async () => {
      const res = await service.obtenerGastosPorCategoria(1, { desde: '2026-01-01', hasta: '2026-12-31' });
      expect(res).toHaveLength(1);
      expect(res[0].totalEgresos).toBe('150.00');
      expect(mockRepo.obtenerGastosPorCategoria).toHaveBeenCalledWith(1, '2026-01-01', '2026-12-31');
    });

    it('obtenerRecaudacionPorConcepto retorna desglose de ingresos por concepto', async () => {
      const res = await service.obtenerRecaudacionPorConcepto(1, { desde: '2026-01-01', hasta: '2026-12-31' });
      expect(res).toHaveLength(1);
      expect(res[0].montoRecaudado).toBe('1250.00');
      expect(mockRepo.obtenerRecaudacionPorConcepto).toHaveBeenCalledWith(1, '2026-01-01', '2026-12-31');
    });
  });

  // ==========================================
  // QA 23/11: nombres de cuenta, número de cuenta y gasto de caja
  // ==========================================
  describe('Integridad de cuentas y gastos (informe QA)', () => {
    it('rechaza crear una cuenta con el nombre de otra aunque cambien mayúsculas, acentos o espacios', async () => {
      await expect(service.crearCuenta(1, { alias: '  caja   CHICA ', tipo: 'caja', saldoInicial: '0.00' })).rejects.toMatchObject({
        code: 'CONFLICT', message: 'Ya existe una cuenta con ese nombre en la junta', details: { campo: 'alias' },
      });
      expect(mockRepo.crearCuenta).not.toHaveBeenCalled();
    });

    it('acepta un nombre nuevo y una cuenta sin nombre corto', async () => {
      await service.crearCuenta(1, { alias: 'Caja de eventos', tipo: 'caja', saldoInicial: '0.00' });
      await service.crearCuenta(1, { tipo: 'caja', saldoInicial: '0.00' });
      expect(mockRepo.crearCuenta).toHaveBeenCalledTimes(2);
    });

    it('al editar compara con las demás cuentas, no consigo misma', async () => {
      await service.actualizarCuenta(1, 10, { alias: 'CAJA CHICA' });
      await expect(service.actualizarCuenta(1, 10, { alias: 'banco principal' })).rejects.toMatchObject({ code: 'CONFLICT', details: { campo: 'alias' } });
    });

    it('el número de cuenta solo admite dígitos al crear y al editar', () => {
      const ok = { tipo: 'corriente', banco: 'Ficohsa', numeroCuenta: '1234567890' };
      expect(createCuentaSchema.safeParse(ok).success).toBe(true);
      for (const malo of ['ABC-letras', '1234 5678', '12-34', '12a']) {
        expect(createCuentaSchema.safeParse({ ...ok, numeroCuenta: malo }).success, malo).toBe(false);
        expect(updateCuentaSchema.safeParse({ numeroCuenta: malo }).success, malo).toBe(false);
      }
      expect(updateCuentaSchema.safeParse({ numeroCuenta: '99887766' }).success).toBe(true);
    });

    it('bloquea un gasto mayor al saldo de una caja y deja pasar uno que alcanza', async () => {
      vi.mocked(mockRepo.saldoParaEgreso).mockResolvedValueOnce({ saldo: '100.00', alcanza: false });
      await expect(service.registrarGastoManual(1, 5, { categoriaId: 2, cuentaId: 10, monto: '150.00', descripcion: 'Compra', fecha: '2026-10-15' })).rejects.toMatchObject({
        code: 'CONFLICT', message: 'El efectivo no alcanza: la caja tiene L 100.00', details: { campo: 'monto', saldoDisponible: '100.00' },
      });
      expect(mockRepo.crearGastoManual).not.toHaveBeenCalled();
      await service.registrarGastoManual(1, 5, { categoriaId: 2, cuentaId: 10, monto: '50.00', descripcion: 'Compra', fecha: '2026-10-15' });
      expect(mockRepo.crearGastoManual).toHaveBeenCalledTimes(1);
    });

    it('en una cuenta bancaria el gasto no se limita por el saldo (admite sobregiro)', async () => {
      vi.mocked(mockRepo.findCuentaById).mockResolvedValueOnce({ ...mockCuentaActiva, cuentaId: 12, tipo: 'corriente', banco: 'Ficohsa', numeroCuenta: '1234' });
      vi.mocked(mockRepo.saldoParaEgreso).mockResolvedValue({ saldo: '10.00', alcanza: false });
      await service.registrarGastoManual(1, 5, { categoriaId: 2, cuentaId: 12, monto: '500.00', descripcion: 'Compra', fecha: '2026-10-15' });
      expect(mockRepo.saldoParaEgreso).not.toHaveBeenCalled();
      expect(mockRepo.crearGastoManual).toHaveBeenCalledTimes(1);
    });
  });
});
