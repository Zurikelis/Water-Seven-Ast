import { z } from 'zod';

export const dinero = z.string().regex(/^-?\d+\.\d{2}$/, 'Importe decimal con dos decimales');
export const id = z.coerce.number().int().positive().max(2147483647);
export const fecha = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha debe ser YYYY-MM-DD');
export const instante = z.string().datetime({ offset: true });
export const entero = z.number().int().nonnegative();

const notEmpty = (v: object) => Object.keys(v).length > 0;

export const estadoRegistro = z.enum(['activo', 'inactivo']);
export const tipoCargoSchema = z.enum(['mensualidad', 'reconexion', 'pegue', 'multa']);
export const tipoCuentaSchema = z.enum(['ahorro', 'corriente', 'caja']);
export const tipoCategoriaSchema = z.enum(['ingreso', 'egreso']);
export const estadoMovimientoSchema = z.enum(['registrado', 'anulado']);

// ==========================================
// 1. Cuentas Bancarias
// ==========================================
export const cuentaSchema = z.object({
  cuentaId: id,
  banco: z.string().nullable(),
  numeroCuenta: z.string().nullable(),
  tipo: tipoCuentaSchema,
  alias: z.string().nullable(),
  estado: estadoRegistro,
  saldoInicial: dinero,
  saldoCalculado: dinero,
});
export const cuentasRespuestaSchema = z.array(cuentaSchema);

/** El número de cuenta bancaria solo lleva dígitos (QA DEF-010): sin letras, espacios ni guiones. */
const numeroCuentaSchema = z.string().trim().max(30).regex(/^\d+$/, 'El número de cuenta solo puede tener dígitos');

export const createCuentaSchema = z.strictObject({
  alias: z.string().trim().max(60).nullable().optional(),
  tipo: tipoCuentaSchema.default('ahorro'),
  banco: z.string().trim().max(80).nullable().optional(),
  numeroCuenta: numeroCuentaSchema.nullable().optional(),
  saldoInicial: dinero.optional().default('0.00'),
}).refine(data => {
  if (data.tipo === 'caja') return true;
  return Boolean(data.banco && data.banco.trim() !== '' && data.numeroCuenta && data.numeroCuenta.trim() !== '');
}, {
  message: 'Las cuentas bancarias (ahorro o corriente) requieren banco y numero de cuenta',
  path: ['banco'],
});

export const updateCuentaSchema = z.strictObject({
  alias: z.string().trim().max(60).nullable().optional(),
  banco: z.string().trim().max(80).nullable().optional(),
  numeroCuenta: numeroCuentaSchema.nullable().optional(),
}).refine(notEmpty, 'Indique al menos un cambio');

export const estadoCuentaSchema = z.preprocess(val => {
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if ('activa' in obj && !('activo' in obj)) return { ...obj, activo: obj.activa };
    if ('activo' in obj && !('activa' in obj)) return { ...obj, activa: obj.activo };
  }
  return val;
}, z.strictObject({ activa: z.boolean(), activo: z.boolean().optional() }));

export const queryCuentasSchema = z.strictObject({
  estado: estadoRegistro.optional(),
});

// ==========================================
// 2. Movimientos
// ==========================================
export const anulacionSchema = z.object({
  por: id,
  en: instante,
  motivo: z.string(),
}).nullable();

export const movimientoSchema = z.object({
  movimientoId: id,
  fecha: fecha,
  pagoId: id.nullable(),
  categoriaId: id,
  categoria: z.string(),
  tipoMovimiento: tipoCategoriaSchema,
  cuentaId: id,
  cuentaAlias: z.string().nullable(),
  banco: z.string().nullable(),
  tipoCuenta: tipoCuentaSchema,
  monto: dinero,
  descripcion: z.string(),
  comprobanteRef: z.string().nullable(),
  estado: estadoMovimientoSchema,
  usuarioId: id,
  fechaRegistro: instante,
  anulado: anulacionSchema,
});

export const movimientosRespuestaSchema = z.object({
  items: z.array(movimientoSchema),
  total: entero,
  resumen: z.object({
    ingresos: dinero,
    egresos: dinero,
    neto: dinero,
  }),
});

export const createGastoManualSchema = z.strictObject({
  categoriaId: id,
  cuentaId: id,
  fecha: fecha.optional(),
  monto: dinero.refine(v => Number(v) > 0, 'El monto debe ser mayor que cero'),
  descripcion: z.string().trim().min(1, 'La descripcion es obligatoria').max(250),
  comprobanteRef: z.string().trim().max(60).nullable().optional(),
});

export const anularMovimientoSchema = z.strictObject({
  motivo: z.string().trim().min(1, 'El motivo de anulacion es obligatorio').max(200),
});

export const queryMovimientosSchema = z.strictObject({
  q: z.string().trim().optional(),
  tipo: tipoCategoriaSchema.optional(),
  cuentaId: id.optional(),
  categoriaId: id.optional(),
  estado: estadoMovimientoSchema.optional(),
  desde: fecha.optional(),
  hasta: fecha.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(8),
  offset: z.coerce.number().int().min(0).max(1000000).default(0),
}).refine(q => !q.desde || !q.hasta || q.hasta >= q.desde, {
  message: 'La fecha «desde» no puede ser posterior a «hasta»',
  path: ['hasta'],
});

// ==========================================
// 3. Saldos de Corte y Conciliación
// ==========================================
export const saldoBancarioSchema = z.object({
  saldoId: id,
  cuentaId: id,
  cuentaAlias: z.string().nullable(),
  fechaCorte: fecha,
  saldo: dinero,
  usuarioId: id,
});
export const saldosRespuestaSchema = z.array(saldoBancarioSchema);

export const createSaldoBancarioSchema = z.strictObject({
  cuentaId: id,
  fechaCorte: fecha,
  saldo: dinero,
});

export const querySaldosSchema = z.strictObject({
  cuentaId: id.optional(),
  desde: fecha.optional(),
  hasta: fecha.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(1000000).default(0),
}).refine((q) => !q.desde || !q.hasta || q.hasta >= q.desde, { message: 'hasta no puede ser anterior a desde', path: ['hasta'] });

export const conciliacionItemSchema = z.object({
  cuentaId: id,
  alias: z.string().nullable(),
  saldoRegistrado: dinero.nullable(),
  saldoCalculado: dinero,
  diferencia: dinero.nullable(),
});
export const conciliacionRespuestaSchema = z.array(conciliacionItemSchema);

export const queryConciliacionSchema = z.strictObject({
  fechaCorte: fecha.optional(),
});

// ==========================================
// 4. Categorías Financieras y Mapeo
// ==========================================
export const categoriaSchema = z.object({
  categoriaId: id,
  nombre: z.string(),
  tipo: tipoCategoriaSchema,
  estado: estadoRegistro,
});
export const categoriasRespuestaSchema = z.array(categoriaSchema);

export const createCategoriaSchema = z.strictObject({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio').max(80),
  tipo: tipoCategoriaSchema,
});

export const updateCategoriaSchema = z.strictObject({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio').max(80),
});

export const estadoCategoriaSchema = z.preprocess(val => {
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if ('activa' in obj && !('activo' in obj)) return { ...obj, activo: obj.activa };
    if ('activo' in obj && !('activa' in obj)) return { ...obj, activa: obj.activo };
  }
  return val;
}, z.strictObject({ activa: z.boolean(), activo: z.boolean().optional() }));

export const queryCategoriasSchema = z.strictObject({
  tipo: tipoCategoriaSchema.optional(),
  estado: estadoRegistro.optional(),
});

export const mapeoSchema = z.object({
  tipoCargo: tipoCargoSchema,
  categoriaId: id,
  categoria: z.string(),
});
export const mapeoRespuestaSchema = z.array(mapeoSchema);

export const updateMapeoCargoSchema = z.strictObject({
  categoriaId: id,
});

// ==========================================
// 5. Informes Financieros
// ==========================================
export const resumenMensualSchema = z.object({
  mes: fecha,
  ingresos: dinero,
  egresos: dinero,
  resultadoNeto: dinero,
});
export const resumenesMensualesSchema = z.array(resumenMensualSchema);

export const resumenTrimestralSchema = z.object({
  anio: z.number().int(),
  trimestre: z.number().int().min(1).max(4),
  inicio: fecha,
  fin: fecha,
  saldoInicial: dinero,
  ingresosMensualidades: dinero,
  otrosIngresos: dinero,
  gastos: dinero,
  saldoCalculado: dinero,
  saldoRegistrado: dinero.nullable(),
  diferencia: dinero.nullable(),
});
export const resumenesTrimestralesSchema = z.array(resumenTrimestralSchema);

export const gastoCategoriaSchema = z.object({
  mes: fecha,
  categoriaId: id,
  categoria: z.string(),
  cantidadMovimientos: entero,
  totalEgresos: dinero,
});
export const gastosCategoriaRespuestaSchema = z.array(gastoCategoriaSchema);

export const recaudacionSchema = z.object({
  fechaPago: fecha,
  concepto: tipoCargoSchema,
  aplicaciones: entero,
  montoRecaudado: dinero,
});
export const recaudacionRespuestaSchema = z.array(recaudacionSchema);

export const queryRangoFechasSchema = z.strictObject({
  desde: fecha.optional(),
  hasta: fecha.optional(),
});

export const queryTrimestralSchema = z.strictObject({
  anio: z.coerce.number().int().min(2000).max(2100).optional(),
});

// Tipos inferidos
export type Cuenta = z.infer<typeof cuentaSchema>;
export type CreateCuentaInput = z.infer<typeof createCuentaSchema>;
export type UpdateCuentaInput = z.infer<typeof updateCuentaSchema>;
export type QueryCuentasInput = z.infer<typeof queryCuentasSchema>;

export type Movimiento = z.infer<typeof movimientoSchema>;
export type MovimientosRespuesta = z.infer<typeof movimientosRespuestaSchema>;
export type CreateGastoManualInput = z.infer<typeof createGastoManualSchema>;
export type AnularMovimientoInput = z.infer<typeof anularMovimientoSchema>;
export type QueryMovimientosInput = z.infer<typeof queryMovimientosSchema>;

export type SaldoBancario = z.infer<typeof saldoBancarioSchema>;
export type CreateSaldoBancarioInput = z.infer<typeof createSaldoBancarioSchema>;
export type QuerySaldosInput = z.infer<typeof querySaldosSchema>;
export type ConciliacionItem = z.infer<typeof conciliacionItemSchema>;
export type QueryConciliacionInput = z.infer<typeof queryConciliacionSchema>;

export type Categoria = z.infer<typeof categoriaSchema>;
export type CreateCategoriaInput = z.infer<typeof createCategoriaSchema>;
export type UpdateCategoriaInput = z.infer<typeof updateCategoriaSchema>;
export type QueryCategoriasInput = z.infer<typeof queryCategoriasSchema>;

export type Mapeo = z.infer<typeof mapeoSchema>;
export type UpdateMapeoCargoInput = z.infer<typeof updateMapeoCargoSchema>;

export type ResumenMensual = z.infer<typeof resumenMensualSchema>;
export type ResumenTrimestral = z.infer<typeof resumenTrimestralSchema>;
export type GastoCategoria = z.infer<typeof gastoCategoriaSchema>;
export type Recaudacion = z.infer<typeof recaudacionSchema>;
export type QueryRangoFechasInput = z.infer<typeof queryRangoFechasSchema>;
export type QueryTrimestralInput = z.infer<typeof queryTrimestralSchema>;
