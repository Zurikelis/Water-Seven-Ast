import { z } from 'zod';
// Contrato HTTP T42; contrastado con respuestas reales en contratos-conciliaciones-frontend.test.ts.
const dinero = z.string().regex(/^-?\d{1,12}\.\d{2}$/);
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const id = z.coerce.number().int().positive().max(2147483647);
const idSchema = z.number().int().positive().max(2147483647);
const instante = z.string().datetime({ offset: true });
const tipoCategoriaSchema = z.enum(['ingreso', 'egreso']);

// ==========================================
// Primitivos
// ==========================================
const BIGINT_MAX = 9223372036854775807n;
const BIGINT_TEXTO = /^[1-9]\d{0,18}$/;

// Los bigint de PostgreSQL viajan como texto: nunca pasan por Number.
export const bigIntTextoSchema = z.string()
  .regex(BIGINT_TEXTO, 'Identificador bigint en texto')
  // Zod 4 ejecuta refine aunque la regex falle: se vuelve a comprobar para que BigInt nunca lance.
  .refine(v => BIGINT_TEXTO.test(v) && BigInt(v) <= BIGINT_MAX, 'Identificador fuera del rango bigint');
export type BigIntTexto = z.infer<typeof bigIntTextoSchema>;

export const dineroSchema = dinero;
export type DineroTexto = z.infer<typeof dineroSchema>;

export const fechaCivilSchema = fecha.refine(v => {
  const [anio, mes, dia] = v.split('-').map(Number) as [number, number, number];
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  return d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}, 'La fecha no existe');
export type FechaCivil = z.infer<typeof fechaCivilSchema>;

export const instanteSchema = instante;
export type Instante = z.infer<typeof instanteSchema>;

// B29: coerción solo en querystring; en cuerpos JSON "15" o true se rechazan.
export const cuentaIdSchema = idSchema;
export const cuentaIdQuerySchema = id;

export const notaSchema = z.string().trim().min(1).max(200).nullable();

const mesSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Formato de mes debe ser AAAA-MM');
// Porcentajes y razones calculados en SQL y entregados como texto, igual que el dinero.
const decimalSchema = z.string().regex(/^-?\d+\.\d{2}$/, 'Decimal con dos decimales');
const bancoSchema = z.string().trim().min(1).max(80);
const conteoSchema = z.number().int().nonnegative();

const rangoValido = (v: { desde?: string; hasta?: string }) => !v.desde || !v.hasta || v.hasta >= v.desde;
const rangoInvalido = { message: 'La fecha «desde» no puede ser posterior a «hasta»', path: ['hasta'] };

// ==========================================
// Entrada del POST (la importa la generación)
// ==========================================
export const origenConciliacionSchema = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('cuenta'), cuentaId: cuentaIdSchema }),
  z.strictObject({ tipo: z.literal('banco'), banco: bancoSchema }),
]);
export type OrigenConciliacion = z.infer<typeof origenConciliacionSchema>;

export const saldoRealSchema = z.strictObject({
  cuentaId: cuentaIdSchema,
  saldoReal: dineroSchema,
  nota: notaSchema.optional(),
});
export type SaldoReal = z.infer<typeof saldoRealSchema>;

export const generarConciliacionSchema = z.strictObject({
  desde: fechaCivilSchema,
  hasta: fechaCivilSchema,
  origen: origenConciliacionSchema,
  saldosReales: z.array(saldoRealSchema).min(1)
    .refine(s => new Set(s.map(x => x.cuentaId)).size === s.length, 'Hay cuentas repetidas en los saldos reales'),
  reemplazaId: bigIntTextoSchema.nullable().optional(),
}).refine(rangoValido, rangoInvalido);
export type GenerarConciliacion = z.infer<typeof generarConciliacionSchema>;

// ==========================================
// Cabecera (salida del POST y de GET /:registroId)
// ==========================================
export const generadoPorSchema = z.object({
  primerNombre: z.string(),
  primerApellido: z.string(),
  rol: z.string().nullable(),
});
export type GeneradoPor = z.infer<typeof generadoPorSchema>;

export const cuentaResumenSchema = z.object({
  cuentaId: cuentaIdSchema,
  banco: z.string().nullable(), // null en la caja: no pertenece a un banco.
  cuenta: z.string(),
});
export type CuentaResumen = z.infer<typeof cuentaResumenSchema>;

// saldoReal, diferencia y nota salen de un LEFT JOIN con los saldos reales en vw_conciliaciones_por_cuenta.
export const cuentaConciliadaSchema = cuentaResumenSchema.extend({
  saldoInicial: dineroSchema,
  totalDebe: dineroSchema,
  totalHaber: dineroSchema,
  saldoFinal: dineroSchema,
  saldoReal: dineroSchema.nullable(),
  diferencia: dineroSchema.nullable(),
  nota: z.string().nullable(),
});
export type CuentaConciliada = z.infer<typeof cuentaConciliadaSchema>;

export const estadoConciliacionSchema = z.enum(['vigente', 'reemplazada', 'desactualizada']);
export type EstadoConciliacion = z.infer<typeof estadoConciliacionSchema>;

export const cambiosPosterioresSchema = z.object({
  cantidad: z.number().int().positive(),
  ultimoEn: instanteSchema,
}).nullable();
export type CambiosPosteriores = z.infer<typeof cambiosPosterioresSchema>;

export const itemHistorialSchema = z.object({
  conciliacionId: bigIntTextoSchema,
  desde: fechaCivilSchema,
  hasta: fechaCivilSchema,
  origen: origenConciliacionSchema,
  cuentas: z.array(cuentaResumenSchema),
  totalDebe: dineroSchema,
  totalHaber: dineroSchema,
  saldoFinal: dineroSchema,
  diferencia: dineroSchema.nullable(),
  generadoPor: generadoPorSchema,
  generadoEn: instanteSchema,
  estado: estadoConciliacionSchema,
  cambiosPosteriores: cambiosPosterioresSchema,
  reemplazadaPor: bigIntTextoSchema.nullable(),
});
export type ItemHistorial = z.infer<typeof itemHistorialSchema>;

export const cabeceraConciliacionSchema = itemHistorialSchema.extend({
  cuentas: z.array(cuentaConciliadaSchema),
});
export type CabeceraConciliacion = z.infer<typeof cabeceraConciliacionSchema>;

// ==========================================
// Historial
// ==========================================
export const queryHistorialConciliacionesSchema = z.strictObject({
  desde: fechaCivilSchema.optional(),
  hasta: fechaCivilSchema.optional(),
  cuentaId: cuentaIdQuerySchema.optional(),
  estado: estadoConciliacionSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(1000000).default(0),
}).refine(rangoValido, rangoInvalido);

export const resumenHistorialSchema = z.object({
  ultimoCierre: fechaCivilSchema.nullable(),
  mesesConciliados: conteoSchema,
  mesesConHuecos: z.array(mesSchema),
  diferenciaAcumulada: dineroSchema,
  porRevisar: conteoSchema,
});
export type ResumenHistorial = z.infer<typeof resumenHistorialSchema>;

export const historialConciliacionesRespuestaSchema = z.object({
  items: z.array(itemHistorialSchema),
  total: conteoSchema,
  resumen: resumenHistorialSchema,
});

// ==========================================
// Detalle
// ==========================================
export const queryDetalleConciliacionSchema = z.strictObject({
  cuentaId: cuentaIdQuerySchema.optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).max(1000000).default(0),
});

export const lineaDetalleSchema = z.object({
  linea: z.number().int().positive(),
  tipoLinea: z.enum(['saldo_inicial', 'movimiento']),
  cuentaId: cuentaIdSchema,
  banco: z.string().nullable(), // null en la caja: no pertenece a un banco.
  cuenta: z.string(),
  fecha: fechaCivilSchema,
  concepto: z.string(),
  debe: dineroSchema,
  haber: dineroSchema,
  saldo: dineroSchema,
  movimientoId: bigIntTextoSchema.nullable(),
  categoria: z.string().nullable(),
});
export type LineaDetalle = z.infer<typeof lineaDetalleSchema>;

export const detalleConciliacionRespuestaSchema = z.object({
  items: z.array(lineaDetalleSchema),
  total: conteoSchema,
});

// ==========================================
// Previa (fn_conciliacion_previa + fn_conciliacion_problemas, 028)
// Tipos leídos del catálogo de development (solo lectura, 2026-11-23); pruebas pendientes de la referencia 028.
// ==========================================
export const queryPreviaConciliacionSchema = z.strictObject({
  desde: fechaCivilSchema,
  hasta: fechaCivilSchema,
  tipoOrigen: z.enum(['cuenta', 'banco']),
  cuentaId: cuentaIdQuerySchema.optional(),
  banco: bancoSchema.optional(),
}).refine(rangoValido, rangoInvalido)
  .refine(q => q.tipoOrigen === 'cuenta'
    ? q.cuentaId !== undefined && q.banco === undefined
    : q.banco !== undefined && q.cuentaId === undefined,
  { message: 'Indique solo la cuenta o solo el banco, según el tipo de origen', path: ['tipoOrigen'] });

export const previaCuentaSchema = z.object({
  cuentaId: cuentaIdSchema,
  banco: z.string().nullable(), // null en la caja: no pertenece a un banco.
  cuenta: z.string(),
  activa: z.boolean(),
  saldoInicial: dineroSchema.nullable(),
  arrastreOk: z.boolean().nullable(),
  ultimaConciliacion: z.object({ id: bigIntTextoSchema, hasta: fechaCivilSchema }).nullable(),
  siguienteDesde: fechaCivilSchema.nullable(),
  ingresos: dineroSchema.nullable(),
  egresos: dineroSchema.nullable(),
  movimientos: conteoSchema.nullable(),
  alertaInactivaConSaldo: z.boolean(),
  primera: z.boolean().nullable(),
  motivo: z.string().nullable(),
  reemplazableId: bigIntTextoSchema.nullable(),
  saldoFinal: dineroSchema,
  pagosPendientes: conteoSchema.nullable(),
});
export type PreviaCuenta = z.infer<typeof previaCuentaSchema>;

export const pagoPorVerificarSchema = z.object({
  pagoId: bigIntTextoSchema,
  numeroRecibo: z.string(),
  fecha: fechaCivilSchema,
  abonado: z.string(),
  metodo: z.string(),
  monto: dineroSchema,
});
export type PagoPorVerificar = z.infer<typeof pagoPorVerificarSchema>;

// Las filas cuenta_inactiva_con_saldo no tienen movimiento, pago ni fecha.
export const problemaConciliacionSchema = z.object({
  movimientoId: bigIntTextoSchema.nullable(),
  pagoId: bigIntTextoSchema.nullable(),
  fecha: fechaCivilSchema.nullable(),
  concepto: z.string(),
  cuentaId: cuentaIdSchema,
  cuenta: z.string(),
  monto: dineroSchema,
  problema: z.enum(['pago_pendiente', 'pago_rechazado', 'movimiento_anulado', 'cuenta_inactiva_con_saldo']),
  bloquea: z.boolean(),
});
export type ProblemaConciliacion = z.infer<typeof problemaConciliacionSchema>;

export const previaConciliacionRespuestaSchema = z.object({
  periodo: z.object({ valido: z.boolean(), motivo: z.string().nullable() }),
  cuentas: z.array(previaCuentaSchema),
  pagosPorVerificar: z.array(pagoPorVerificarSchema),
  problemas: z.array(problemaConciliacionSchema),
});

// ==========================================
// Reportes (vw_recaudacion_mensual*, fn_cuentas_del_mes, 028)
// Ausencia de dato → null con causa; nunca un cero inferido.
// ==========================================
export const queryReporteConciliacionesSchema = z.strictObject({
  anio: z.coerce.number().int().min(2000).max(2100).optional(),
});

export const coberturaMesSchema = z.object({
  estado: z.enum(['completa', 'incompleta', 'desactualizada', 'no_verificable']),
  causa: z.string().nullable(),
});

export const mesReporteSchema = z.object({
  mes: mesSchema,
  estadoMes: z.enum(['terminado', 'en_curso', 'futuro']),
  saldoInicial: dineroSchema.nullable(),
  ingresos: dineroSchema.nullable(),
  egresos: dineroSchema.nullable(),
  resultado: dineroSchema.nullable(),
  saldoFinal: dineroSchema.nullable(),
  emitido: dineroSchema.nullable(),
  cobrado: dineroSchema.nullable(),
  pendienteVerificar: dineroSchema.nullable(),
  recaudacionPorcentaje: decimalSchema.nullable(),
  porCobrar: dineroSchema.nullable(),
  porCobrarCausa: z.string().nullable(),
  cobertura: coberturaMesSchema,
});
export type MesReporte = z.infer<typeof mesReporteSchema>;

export const categoriaReporteSchema = z.object({
  categoria: z.string(),
  tipo: tipoCategoriaSchema,
  monto: dineroSchema,
  porcentaje: decimalSchema,
});
export type CategoriaReporte = z.infer<typeof categoriaReporteSchema>;

export const indicadorSchema = z.object({
  valor: decimalSchema.nullable(),
  causa: z.string().nullable(),
});
export type Indicador = z.infer<typeof indicadorSchema>;

export const indicadoresReporteSchema = z.object({
  margenAnual: indicadorSchema,
  mesesDeGastoCubiertos: indicadorSchema,
  recaudacionAnual: indicadorSchema,
  mayorGasto: z.object({ categoria: z.string(), monto: dineroSchema }).nullable(),
});
export type IndicadoresReporte = z.infer<typeof indicadoresReporteSchema>;

export const cuentaAlCierreSchema = cuentaResumenSchema.extend({
  saldoLibro: dineroSchema.nullable(),
  saldoReal: dineroSchema.nullable(),
  diferencia: dineroSchema.nullable(),
  existencia: z.enum(['existia', 'no_existia', 'desconocida']),
  motivo: z.string().nullable(),
});
export type CuentaAlCierre = z.infer<typeof cuentaAlCierreSchema>;

export const reporteConciliacionesRespuestaSchema = z.object({
  anio: z.number().int(),
  serieMensual: z.array(mesReporteSchema).length(12),
  porCategoria: z.array(categoriaReporteSchema),
  indicadores: indicadoresReporteSchema,
  cuentasAlCierre: z.array(cuentaAlCierreSchema),
});
