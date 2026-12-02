import { AppError } from '../../errors/app-error.js';
import { hayNombreRepetido, nombreRepetidoError } from '../../errors/nombres.js';
import { mapearErrorConciliacion } from '../conciliaciones/conciliaciones.errores.js';
import type {
  CreateCategoriaInput,
  UpdateCategoriaInput,
  QueryCategoriasInput,
  CreateCuentaInput,
  UpdateCuentaInput,
  QueryCuentasInput,
  CreateGastoManualInput,
  AnularMovimientoInput,
  QueryMovimientosInput,
  CreateSaldoBancarioInput,
  QuerySaldosInput,
  QueryConciliacionInput,
  QueryRangoFechasInput,
  QueryTrimestralInput,
  Cuenta,
  Movimiento,
  MovimientosRespuesta,
  SaldoBancario,
  ConciliacionItem,
  Categoria,
  Mapeo,
  ResumenMensual,
  ResumenTrimestral,
  GastoCategoria,
  Recaudacion,
} from './finanzas.schema.js';

function hoyHonduras(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Tegucigalpa' }).format(new Date());
}

/** Último día del mes anterior a `hoy` (fecha civil AAAA-MM-DD de Honduras), sin depender de la zona horaria del servidor. */
export function finDeMesAnterior(hoy: string = hoyHonduras()): string {
  const [anio, mes] = hoy.split('-').map(Number);
  return new Date(Date.UTC(anio!, mes! - 1, 0)).toISOString().slice(0, 10);
}

export interface FinanzasRepository {
  // Categorías
  listarCategorias(tipo?: string, estado?: string): Promise<Categoria[]>;
  findCategoriaById(id: number): Promise<Categoria | null>;
  findCategoriaByNombreYTipo(nombre: string, tipo: string): Promise<Categoria | null>;
  checkCategoriaEnMapeo(categoriaId: number): Promise<boolean>;
  crearCategoria(d: CreateCategoriaInput): Promise<Categoria>;
  actualizarCategoria(id: number, d: UpdateCategoriaInput): Promise<Categoria>;
  cambiarEstadoCategoria(id: number, activa: boolean): Promise<void>;

  // Cuentas
  listarCuentas(juntaId: number, estado?: string): Promise<Cuenta[]>;
  findCuentaById(juntaId: number, cuentaId: number): Promise<Cuenta | null>;
  crearCuenta(juntaId: number, d: CreateCuentaInput): Promise<Cuenta>;
  actualizarCuenta(juntaId: number, cuentaId: number, d: UpdateCuentaInput): Promise<Cuenta>;
  cambiarEstadoCuenta(juntaId: number, cuentaId: number, activa: boolean): Promise<void>;
  aliasDeCuentas(juntaId: number): Promise<{ cuentaId: number; alias: string }[]>;
  saldoParaEgreso(juntaId: number, cuentaId: number, monto: string): Promise<{ saldo: string; alcanza: boolean } | null>;

  // Mapeo de cobros
  listarMapeosCargos(): Promise<Mapeo[]>;
  findMapeoCargo(tipoCargo: string): Promise<Mapeo | null>;
  actualizarMapeoCargo(tipoCargo: string, categoriaId: number): Promise<Mapeo>;

  // Movimientos
  listarMovimientos(juntaId: number, filtros: QueryMovimientosInput): Promise<MovimientosRespuesta>;
  findMovimientoById(juntaId: number, movimientoId: number): Promise<Movimiento | null>;
  crearGastoManual(juntaId: number, usuarioId: number, d: CreateGastoManualInput): Promise<Movimiento>;
  anularMovimiento(juntaId: number, movimientoId: number, usuarioId: number, motivo: string): Promise<Movimiento>;

  // Saldos Bancarios y Conciliación
  listarSaldos(juntaId: number, filtros: QuerySaldosInput): Promise<SaldoBancario[]>;
  findSaldoById(juntaId: number, saldoId: number): Promise<SaldoBancario | null>;
  existeSaldoEnFecha(cuentaId: number, fechaCorte: string): Promise<boolean>;
  registrarSaldo(juntaId: number, usuarioId: number, d: CreateSaldoBancarioInput): Promise<SaldoBancario>;
  obtenerConciliacion(juntaId: number, fechaCorte: string): Promise<ConciliacionItem[]>;

  // Informes
  obtenerResumenMensual(juntaId: number, desde?: string, hasta?: string): Promise<ResumenMensual[]>;
  obtenerResumenTrimestral(juntaId: number, anio?: number): Promise<ResumenTrimestral[]>;
  obtenerGastosPorCategoria(juntaId: number, desde?: string, hasta?: string): Promise<GastoCategoria[]>;
  obtenerRecaudacionPorConcepto(juntaId: number, desde?: string, hasta?: string): Promise<Recaudacion[]>;
}

export class FinanzasService {
  constructor(private readonly repo: FinanzasRepository) {}

  // ==========================================
  // Categorías Financieras
  // ==========================================
  async listarCategorias(query?: QueryCategoriasInput): Promise<Categoria[]> {
    return this.repo.listarCategorias(query?.tipo, query?.estado);
  }

  async consultarCategoria(id: number): Promise<Categoria> {
    const cat = await this.repo.findCategoriaById(id);
    if (!cat) throw new AppError('NOT_FOUND', 'La categoria financiera no existe');
    return cat;
  }

  async crearCategoria(d: CreateCategoriaInput): Promise<Categoria> {
    const existente = await this.repo.findCategoriaByNombreYTipo(d.nombre, d.tipo);
    if (existente) {
      throw new AppError('CONFLICT', `Ya existe una categoría de tipo '${d.tipo}' con el nombre '${d.nombre}'`);
    }
    return this.repo.crearCategoria(d);
  }

  async actualizarCategoria(id: number, d: UpdateCategoriaInput): Promise<Categoria> {
    const actual = await this.consultarCategoria(id);
    if (d.nombre.trim().toLowerCase() !== actual.nombre.trim().toLowerCase()) {
      const duplicado = await this.repo.findCategoriaByNombreYTipo(d.nombre, actual.tipo);
      if (duplicado && duplicado.categoriaId !== id) {
        throw new AppError('CONFLICT', `Ya existe una categoría de tipo '${actual.tipo}' con el nombre '${d.nombre}'`);
      }
    }
    return this.repo.actualizarCategoria(id, d);
  }

  async cambiarEstadoCategoria(id: number, activa: boolean): Promise<void> {
    await this.consultarCategoria(id);
    if (!activa) {
      const enUso = await this.repo.checkCategoriaEnMapeo(id);
      if (enUso) {
        throw new AppError('CONFLICT', 'No se puede desactivar una categoría asociada a un mapeo de cobros');
      }
    }
    await this.repo.cambiarEstadoCategoria(id, activa);
  }

  // ==========================================
  // Cuentas Bancarias y Cajas
  // ==========================================
  async listarCuentas(juntaId: number, query?: QueryCuentasInput): Promise<Cuenta[]> {
    return this.repo.listarCuentas(juntaId, query?.estado);
  }

  async consultarCuenta(juntaId: number, cuentaId: number): Promise<Cuenta> {
    const cuenta = await this.repo.findCuentaById(juntaId, cuentaId);
    if (!cuenta) throw new AppError('NOT_FOUND', 'La cuenta bancaria o caja no existe en esta junta');
    return cuenta;
  }

  async crearCuenta(juntaId: number, d: CreateCuentaInput): Promise<Cuenta> {
    if (d.tipo !== 'caja' && (!d.banco || !d.numeroCuenta)) {
      throw new AppError('BAD_REQUEST', 'Las cuentas bancarias requieren banco y numero de cuenta');
    }
    await this.verificarAliasLibre(juntaId, d.alias);
    return this.repo.crearCuenta(juntaId, d);
  }

  /** El nombre corto de una cuenta no se repite en la junta (sin distinguir mayúsculas, acentos ni espacios; cuentan también las inactivas). */
  private async verificarAliasLibre(juntaId: number, alias: string | null | undefined, excluirCuentaId?: number): Promise<void> {
    if (!alias || alias.trim() === '') return;
    const existentes = await this.repo.aliasDeCuentas(juntaId);
    if (hayNombreRepetido(existentes, alias, (c) => c.alias, (c) => c.cuentaId, excluirCuentaId)) {
      throw nombreRepetidoError('Ya existe una cuenta con ese nombre en la junta', 'alias');
    }
  }

  async actualizarCuenta(juntaId: number, cuentaId: number, d: UpdateCuentaInput): Promise<Cuenta> {
    const actual = await this.consultarCuenta(juntaId, cuentaId);
    if (actual.tipo !== 'caja') {
      const nuevoBanco = d.banco !== undefined ? d.banco : actual.banco;
      const nuevoNumero = d.numeroCuenta !== undefined ? d.numeroCuenta : actual.numeroCuenta;
      if (!nuevoBanco || !nuevoNumero) {
        throw new AppError('BAD_REQUEST', 'Las cuentas bancarias requieren banco y numero de cuenta');
      }
    }
    if (d.alias !== undefined) await this.verificarAliasLibre(juntaId, d.alias, cuentaId);
    try {
      return await this.repo.actualizarCuenta(juntaId, cuentaId, d);
    } catch (error) {
      // CO012 (028): el trigger impide cambiar el banco de una cuenta con conciliaciones → 409 seguro.
      if ((error as { code?: unknown } | null)?.code === 'CO012') mapearErrorConciliacion(error);
      throw error;
    }
  }

  async cambiarEstadoCuenta(juntaId: number, cuentaId: number, activa: boolean): Promise<void> {
    await this.consultarCuenta(juntaId, cuentaId);
    await this.repo.cambiarEstadoCuenta(juntaId, cuentaId, activa);
  }

  // ==========================================
  // Mapeo de Cargos
  // ==========================================
  async listarMapeosCargos(): Promise<Mapeo[]> {
    return this.repo.listarMapeosCargos();
  }

  async consultarMapeoCargo(tipoCargo: string): Promise<Mapeo> {
    const mapeo = await this.repo.findMapeoCargo(tipoCargo);
    if (!mapeo) throw new AppError('NOT_FOUND', `No existe configuracion de mapeo para el tipo de cargo '${tipoCargo}'`);
    return mapeo;
  }

  async actualizarMapeoCargo(tipoCargo: string, categoriaId: number): Promise<Mapeo> {
    await this.consultarMapeoCargo(tipoCargo);
    const cat = await this.repo.findCategoriaById(categoriaId);
    if (!cat) throw new AppError('NOT_FOUND', 'La categoria financiera de destino no existe');
    if (cat.tipo !== 'ingreso') {
      throw new AppError('BAD_REQUEST', 'Los cargos del sistema solo pueden asociarse a categorias de tipo ingreso');
    }
    if (cat.estado !== 'activo') {
      throw new AppError('CONFLICT', 'No se puede asociar una categoria inactiva al mapeo de cargos');
    }
    return this.repo.actualizarMapeoCargo(tipoCargo, categoriaId);
  }

  // ==========================================
  // Movimientos (Gastos Manuales y Anulaciones)
  // ==========================================
  async listarMovimientos(juntaId: number, filtros: QueryMovimientosInput): Promise<MovimientosRespuesta> {
    return this.repo.listarMovimientos(juntaId, filtros);
  }

  async consultarMovimiento(juntaId: number, movimientoId: number): Promise<Movimiento> {
    const mov = await this.repo.findMovimientoById(juntaId, movimientoId);
    if (!mov) throw new AppError('NOT_FOUND', 'El movimiento no existe en esta junta');
    return mov;
  }

  async registrarGastoManual(juntaId: number, usuarioId: number, d: CreateGastoManualInput): Promise<Movimiento> {
    const cuenta = await this.consultarCuenta(juntaId, d.cuentaId);
    if (cuenta.estado !== 'activo') {
      throw new AppError('CONFLICT', 'No se pueden registrar gastos en una cuenta inactiva');
    }

    const cat = await this.consultarCategoria(d.categoriaId);
    if (cat.tipo !== 'egreso') {
      throw new AppError('BAD_REQUEST', 'El registro de un gasto manual requiere una categoria de tipo egreso');
    }
    if (cat.estado !== 'activo') {
      throw new AppError('CONFLICT', 'La categoria de gasto seleccionada esta inactiva');
    }

    if (d.fecha) {
      const hoy = hoyHonduras();
      if (d.fecha > hoy) {
        throw new AppError('BAD_REQUEST', 'La fecha del gasto no puede ser posterior a la fecha actual');
      }
    }

    // El efectivo de una caja no puede quedar en negativo (QA DEF-011); en una cuenta bancaria se admite el sobregiro.
    if (cuenta.tipo === 'caja') {
      const caja = await this.repo.saldoParaEgreso(juntaId, d.cuentaId, d.monto);
      if (caja && !caja.alcanza) {
        throw new AppError('CONFLICT', `El efectivo no alcanza: la caja tiene L ${caja.saldo}`, { campo: 'monto', saldoDisponible: caja.saldo });
      }
    }

    return this.repo.crearGastoManual(juntaId, usuarioId, d);
  }

  async anularMovimiento(
    juntaId: number,
    movimientoId: number,
    usuarioId: number,
    d: AnularMovimientoInput
  ): Promise<Movimiento> {
    const mov = await this.consultarMovimiento(juntaId, movimientoId);
    if (mov.estado === 'anulado') {
      throw new AppError('CONFLICT', 'El movimiento ya se encuentra anulado');
    }
    if (mov.pagoId !== null) {
      throw new AppError(
        'CONFLICT',
        'Los ingresos generados automáticamente por cobro de recibos no pueden anularse directamente aquí; deben gestionarse mediante la anulación del pago respectivo'
      );
    }
    return this.repo.anularMovimiento(juntaId, movimientoId, usuarioId, d.motivo);
  }

  // ==========================================
  // Saldos Bancarios y Conciliación
  // ==========================================
  async listarSaldos(juntaId: number, filtros: QuerySaldosInput): Promise<SaldoBancario[]> {
    if (filtros.cuentaId !== undefined) {
      await this.consultarCuenta(juntaId, filtros.cuentaId);
    }
    return this.repo.listarSaldos(juntaId, filtros);
  }

  async consultarSaldo(juntaId: number, saldoId: number): Promise<SaldoBancario> {
    const saldo = await this.repo.findSaldoById(juntaId, saldoId);
    if (!saldo) throw new AppError('NOT_FOUND', 'El registro de saldo no existe en esta junta');
    return saldo;
  }

  async registrarSaldo(
    juntaId: number,
    usuarioId: number,
    d: CreateSaldoBancarioInput
  ): Promise<SaldoBancario> {
    const cuenta = await this.consultarCuenta(juntaId, d.cuentaId);
    if (cuenta.estado !== 'activo') {
      throw new AppError('CONFLICT', 'No se puede registrar saldo para una cuenta inactiva');
    }

    const hoy = hoyHonduras();
    if (d.fechaCorte > hoy) {
      throw new AppError('BAD_REQUEST', 'La fecha de corte no puede ser posterior a la fecha actual');
    }

    const existe = await this.repo.existeSaldoEnFecha(d.cuentaId, d.fechaCorte);
    if (existe) {
      throw new AppError('CONFLICT', 'Ya existe un saldo registrado para esta cuenta en la fecha de corte indicada');
    }

    return this.repo.registrarSaldo(juntaId, usuarioId, d);
  }

  async obtenerConciliacion(juntaId: number, query?: QueryConciliacionInput): Promise<ConciliacionItem[]> {
    const fechaCorte = query?.fechaCorte ?? finDeMesAnterior();
    if (fechaCorte > hoyHonduras()) {
      throw new AppError('BAD_REQUEST', 'La fecha de corte no puede ser futura');
    }
    return this.repo.obtenerConciliacion(juntaId, fechaCorte);
  }

  // ==========================================
  // Informes Financieros
  // ==========================================
  async obtenerResumenMensual(juntaId: number, query?: QueryRangoFechasInput): Promise<ResumenMensual[]> {
    return this.repo.obtenerResumenMensual(juntaId, query?.desde, query?.hasta);
  }

  async obtenerResumenTrimestral(juntaId: number, query?: QueryTrimestralInput): Promise<ResumenTrimestral[]> {
    return this.repo.obtenerResumenTrimestral(juntaId, query?.anio);
  }

  async obtenerGastosPorCategoria(juntaId: number, query?: QueryRangoFechasInput): Promise<GastoCategoria[]> {
    return this.repo.obtenerGastosPorCategoria(juntaId, query?.desde, query?.hasta);
  }

  async obtenerRecaudacionPorConcepto(juntaId: number, query?: QueryRangoFechasInput): Promise<Recaudacion[]> {
    return this.repo.obtenerRecaudacionPorConcepto(juntaId, query?.desde, query?.hasta);
  }
}
