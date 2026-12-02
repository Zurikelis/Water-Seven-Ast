import { z } from "zod"

/**
 * Contratos v1 de Cobros, Finanzas, Tarifa por conexión y Servicio.
 * Origen: docs/solicitudes/backend/2026-11-12T05-53-30…34-*.md y diccionario de datos (6-nov-2026).
 * Convenciones: ids enteros, dinero como texto decimal con 2 decimales, fechas civiles AAAA-MM-DD,
 * instantes ISO con zona, nulos explícitos.
 */

export const dinero = z.string().regex(/^-?\d+\.\d{2}$/, "Importe decimal con dos decimales")
const id = z.number().int().positive()
const fecha = z.iso.date()
const instante = z.iso.datetime({ offset: true })
const entero = z.number().int().nonnegative()
const anulacion = z.object({ por: id, en: instante, motivo: z.string() }).nullable()

export const lista = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item), total: entero })

/* Dashboard: contrato Frontend 2026-11-14T21-48-15; tarjetas y morosos a hoy. */
export const dashboardRespuestaSchema = z.object({
  mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  indicadores: z.object({ abonados: entero, conexionesMorosas: entero, debenSuspenderse: entero, deudaMensualidades: dinero }),
  pagosPorDia: z.array(z.object({ fecha, total: dinero })),
  morosos: z.array(z.object({
    conexionId: id, conexion: z.string(), abonado: z.string(), calle: z.string().nullable(),
    estado: z.enum(["activa", "suspendida"]), meses: entero, deuda: dinero,
    marca: z.enum(["debe_suspenderse", "ya_suspendida"]).nullable(),
  })).max(10),
})
export type Dashboard = z.infer<typeof dashboardRespuestaSchema>

const estadoRegistro = z.enum(["activo", "inactivo"])
export const tipoCargoSchema = z.enum(["mensualidad", "reconexion", "pegue", "multa"])
export type TipoCargo = z.infer<typeof tipoCargoSchema>
const estadoConexion = z.enum(["solicitada", "activa", "suspendida", "cancelada"])
export type EstadoConexionApi = z.infer<typeof estadoConexion>

/* ---------- Cobros ---------- */

export const cargoSchema = z.object({
  cargoId: id, conexionId: id, conexionCodigo: z.string(), abonadoNombre: z.string(),
  tipo: tipoCargoSchema, periodo: fecha.nullable(), descripcion: z.string().nullable(),
  monto: dinero, saldo: dinero, estado: z.enum(["pendiente", "parcial", "pagado", "anulado"]),
  fechaEmision: fecha, fechaVencimiento: fecha, tarifaId: id.nullable(), anulado: anulacion,
})
export type Cargo = z.infer<typeof cargoSchema>

export const aplicacionSchema = z.object({ pagoId: id, numeroRecibo: z.string(), fechaPago: fecha, montoAplicado: dinero })
export const cargoDetalleSchema = cargoSchema.extend({ aplicaciones: z.array(aplicacionSchema) })
export type CargoDetalle = z.infer<typeof cargoDetalleSchema>

export const metodoPagoSchema = z.enum(["efectivo", "transferencia", "deposito", "cheque"])
export type MetodoPago = z.infer<typeof metodoPagoSchema>
export const estadoVerificacionSchema = z.enum(["no_requerida", "pendiente", "verificado", "rechazado"])

/** Cuenta donde entró el cobro: el número llega enmascarado («•••• 0123»), nunca completo. */
export const cuentaDelPagoSchema = z.object({
  tipo: z.enum(["caja", "corriente", "ahorro"]), alias: z.string().nullable(), banco: z.string().nullable(), numeroEnmascarado: z.string().nullable(),
})
/** Quién registró el cobro: solo nombre, apellido y rol vigente en la junta del pago. */
export const registradoPorSchema = z.object({ primerNombre: z.string(), primerApellido: z.string(), rol: z.string().nullable() })

export const pagoSchema = z.object({
  pagoId: id, conexionId: id, conexionCodigo: z.string(), abonadoNombre: z.string(),
  numeroRecibo: z.string(), serie: z.string(), fechaPago: fecha, total: dinero,
  metodo: metodoPagoSchema, referenciaComprobante: z.string().nullable(),
  estado: z.enum(["registrado", "anulado"]), estadoVerificacion: estadoVerificacionSchema,
  cuentaId: id.nullable(), descripcion: z.string().nullable(), usuarioId: id, fechaRegistro: instante,
  verificadoPor: id.nullable(), verificadoEn: instante.nullable(), anulado: anulacion,
  cuenta: cuentaDelPagoSchema.nullable().default(null), registradoPor: registradoPorSchema.nullable().default(null),
})
export type Pago = z.infer<typeof pagoSchema>

export const lineaPagoSchema = z.object({
  cargoId: id, descripcion: z.string(), tipo: tipoCargoSchema, periodo: fecha.nullable(), montoAplicado: dinero,
})
export const pagoDetalleSchema = pagoSchema.extend({ detalle: z.array(lineaPagoSchema) })
export type PagoDetalle = z.infer<typeof pagoDetalleSchema>

export const previaMensualidadesSchema = z.object({
  periodo: fecha, conexionesActivas: entero, porCrear: entero, yaExistentes: entero, sinTarifa: entero, montoEstimado: dinero,
})
export type PreviaMensualidades = z.infer<typeof previaMensualidadesSchema>

export const pagoPorVerificarSchema = z.object({
  pagoId: id, numeroRecibo: z.string(), fechaPago: fecha, metodo: metodoPagoSchema,
  referenciaComprobante: z.string().nullable(), total: dinero, conexion: z.string(), diasPendiente: entero,
})
export type PagoPorVerificar = z.infer<typeof pagoPorVerificarSchema>
const resumenPagos=z.object({cantidad:entero,total:dinero})
export const pagosPorVerificarRespuestaSchema = lista(pagoPorVerificarSchema).extend({resumen:resumenPagos.extend({depositos:resumenPagos,transferencias:resumenPagos})})
export type PagosPorVerificarRespuesta = z.infer<typeof pagosPorVerificarRespuestaSchema>

export const morosoSchema = z.object({
  conexionId: id, codigo: z.string(), abonadoId: id, dni: z.string(), nombreCompleto: z.string(),
  sector: z.string(), calle: z.string().nullable(), bloque: z.string().nullable(), numeroCasa: z.string().nullable(),
  estadoConexion, mesesAdeudados: entero, deudaMensualidades: dinero, deudaOtros: dinero, deudaTotal: dinero,
  desdePeriodo: fecha.nullable(), hastaPeriodo: fecha.nullable(), umbralMeses: entero, candidataSuspension: z.boolean(),
})
export type Moroso = z.infer<typeof morosoSchema>
export const morososRespuestaSchema = lista(morosoSchema).extend({
  resumen: z.object({ conexiones: entero, deudaTotal: dinero, candidatas: entero }),
})

export const suspensionSchema = z.object({
  suspensionId: id, conexionId: id, conexionCodigo: z.string(), fechaSuspension: fecha, motivo: z.string(),
  mesesAdeudados: entero.nullable(), fechaReconexion: fecha.nullable(), usuarioId: id,
  usuarioReconexionId: id.nullable(), cargoReconexionId: id.nullable(),
})
export type Suspension = z.infer<typeof suspensionSchema>

export const reconexionSchema = z.object({
  reconectada: z.boolean(), mensualidadesAdeudadas: entero, deudaMensualidades: dinero,
  cargoReconexionId: id.nullable(), saldoReconexion: dinero,
})
export type Reconexion = z.infer<typeof reconexionSchema>

/* Respuestas de lista de Cobros (anexo v1.1 de la solicitud de contratos de Cobros) */
export const cargosRespuestaSchema = lista(cargoSchema).extend({
  resumen: z.object({
    pendiente: dinero,
    cobrado: dinero,
    vencidos: z.object({ cantidad: entero, monto: dinero }),
    anulados: z.object({ cantidad: entero, monto: dinero }),
  }),
})
export type CargosRespuesta = z.infer<typeof cargosRespuestaSchema>
export const pagosRespuestaSchema = lista(pagoSchema)
export type PagosRespuesta = z.infer<typeof pagosRespuestaSchema>
export const suspensionesRespuestaSchema = lista(suspensionSchema)
export type SuspensionesRespuesta = z.infer<typeof suspensionesRespuestaSchema>
export type MorososRespuesta = z.infer<typeof morososRespuestaSchema>
export const filaPreviaSchema = z.object({
  conexionId: id, codigo: z.string(), abonado: z.string(), ubicacion: z.string(), tarifa: z.string().nullable(),
  monto: dinero.nullable(), validacion: z.enum(["lista", "ya_emitida", "sin_tarifa"]),
})
export const previaRespuestaSchema = lista(filaPreviaSchema).extend({ resumen: previaMensualidadesSchema })
export type PreviaRespuesta = z.infer<typeof previaRespuestaSchema>
export const conexionCobroSchema = z.object({
  conexionId: id, codigo: z.string(), abonadoNombre: z.string(), dni: z.string(), direccion: z.string(), estado: estadoConexion,
  tarifa: z.string().nullable(), montoMensual: dinero.nullable(), mesesAdeudados: entero, deudaTotal: dinero,
})
export type ConexionCobro = z.infer<typeof conexionCobroSchema>
export const conexionesCobroSchema = z.array(conexionCobroSchema)

/* ---------- Finanzas ---------- */

export const cuentaSchema = z.object({
  cuentaId: id, banco: z.string().nullable(), numeroCuenta: z.string().nullable(),
  tipo: z.enum(["ahorro", "corriente", "caja"]), alias: z.string().nullable(), estado: estadoRegistro,
  saldoInicial: dinero, saldoCalculado: dinero,
})
export type Cuenta = z.infer<typeof cuentaSchema>

export const categoriaSchema = z.object({ categoriaId: id, nombre: z.string(), tipo: z.enum(["ingreso", "egreso"]), estado: estadoRegistro })
export type Categoria = z.infer<typeof categoriaSchema>
export const mapeoSchema = z.object({ tipoCargo: tipoCargoSchema, categoriaId: id, categoria: z.string() })

export const movimientoSchema = z.object({
  movimientoId: id, fecha, pagoId: id.nullable(), categoriaId: id, categoria: z.string(),
  tipoMovimiento: z.enum(["ingreso", "egreso"]), cuentaId: id, cuentaAlias: z.string().nullable(), banco: z.string().nullable(),
  tipoCuenta: z.enum(["ahorro", "corriente", "caja"]), monto: dinero, descripcion: z.string(),
  comprobanteRef: z.string().nullable(), estado: z.enum(["registrado", "anulado"]), usuarioId: id,
  fechaRegistro: instante, anulado: anulacion,
})
export type Movimiento = z.infer<typeof movimientoSchema>
export const movimientosRespuestaSchema = lista(movimientoSchema).extend({
  resumen: z.object({ ingresos: dinero, egresos: dinero, neto: dinero }),
})

export const saldoBancarioSchema = z.object({
  saldoId: id, cuentaId: id, cuentaAlias: z.string().nullable(), fechaCorte: fecha, saldo: dinero, usuarioId: id,
})
export type SaldoBancario = z.infer<typeof saldoBancarioSchema>
export const conciliacionSchema = z.object({
  cuentaId: id, alias: z.string().nullable(), saldoRegistrado: dinero.nullable(), saldoCalculado: dinero, diferencia: dinero.nullable(),
})

export type MovimientosRespuesta = z.infer<typeof movimientosRespuestaSchema>
export const cuentasRespuestaSchema = z.array(cuentaSchema)
export const categoriasRespuestaSchema = z.array(categoriaSchema)
export const mapeoRespuestaSchema = z.array(mapeoSchema)
export type Mapeo = z.infer<typeof mapeoSchema>
export const conciliacionRespuestaSchema = z.array(conciliacionSchema)
export type Conciliacion = z.infer<typeof conciliacionSchema>

export const resumenMensualSchema = z.object({ mes: fecha, ingresos: dinero, egresos: dinero, resultadoNeto: dinero })
export const resumenesMensualesSchema = z.array(resumenMensualSchema)
export type ResumenMensual = z.infer<typeof resumenMensualSchema>
export const resumenTrimestralSchema = z.object({
  anio: z.number().int(), trimestre: z.number().int().min(1).max(4), inicio: fecha, fin: fecha, saldoInicial: dinero,
  ingresosMensualidades: dinero, otrosIngresos: dinero, gastos: dinero, saldoCalculado: dinero,
  saldoRegistrado: dinero.nullable(), diferencia: dinero.nullable(),
})
export const gastoCategoriaSchema = z.object({
  mes: fecha, categoriaId: id, categoria: z.string(), cantidadMovimientos: entero, totalEgresos: dinero,
})
export const recaudacionSchema = z.object({ fechaPago: fecha, concepto: tipoCargoSchema, aplicaciones: entero, montoRecaudado: dinero })
export const resumenesTrimestralesSchema = z.array(resumenTrimestralSchema)
export type ResumenTrimestral = z.infer<typeof resumenTrimestralSchema>
export const gastosCategoriaRespuestaSchema = z.array(gastoCategoriaSchema)
export type GastoCategoria = z.infer<typeof gastoCategoriaSchema>
export const recaudacionRespuestaSchema = z.array(recaudacionSchema)
export type Recaudacion = z.infer<typeof recaudacionSchema>

/* ---------- Tarifa aplicada por conexión ---------- */

export const conexionTarifaSchema = z.object({
  conexionId: id, codigo: z.string(), abonadoId: id, abonado: z.string(), fechaNacimiento: fecha.nullable(),
  edad: entero.nullable(), esTerceraEdad: z.boolean(), tieneCisterna: z.boolean(), tieneExcepcion: z.boolean(),
  tipoTarifaId: id.nullable(), tarifa: z.string().nullable(), montoVigente: dinero.nullable(),
})
export type ConexionTarifa = z.infer<typeof conexionTarifaSchema>
export const conexionTarifaDetalleSchema = conexionTarifaSchema.extend({
  tipoTarifaNombre: z.string().nullable(), requiereTerceraEdad: z.boolean().nullable(), requiereCisterna: z.boolean().nullable(),
  vigenteDesde: fecha.nullable(), vigenteHasta: fecha.nullable(), origen: z.enum(["excepcion", "abonado"]),
  edadTerceraEdadJunta: entero,
  /** Tarifa que volvería a aplicar al elegir «Sin excepción» (perfil de tercera edad y cisterna); null = ningún tipo activo corresponde. */
  tarifaSinExcepcion: z.object({ tipoTarifaId: id, tarifa: z.string(), tipoTarifaNombre: z.string(), montoVigente: dinero.nullable() }).nullable().optional(),
})
export type ConexionTarifaDetalle = z.infer<typeof conexionTarifaDetalleSchema>

/* ---------- Servicio ---------- */

export const interrupcionSchema = z.object({
  interrupcionId: id, calleId: id, calleNombre: z.string(), sectorId: id, sectorNombre: z.string(), motivo: z.string(),
  programada: z.boolean(), fechaInicio: instante, fechaFin: instante.nullable(), notificada: z.boolean(),
  medioNotificacion: z.string().nullable(), usuarioId: id,
})
export type Interrupcion = z.infer<typeof interrupcionSchema>

export const mantenimientoSchema = z.object({
  mantenimientoId: id, sectorId: id.nullable(), sectorNombre: z.string().nullable(), movimientoId: id.nullable(),
  titulo: z.string(), descripcion: z.string().nullable(), tipo: z.enum(["preventivo", "correctivo"]),
  fechaReporte: fecha, fechaResolucion: fecha.nullable(),
  estado: z.enum(["pendiente", "en_proceso", "resuelto", "cancelado"]), costo: dinero,
  responsable: z.string().nullable(), tieneFoto: z.boolean(), usuarioId: id,
})
export type Mantenimiento = z.infer<typeof mantenimientoSchema>

/* ---------- Respuestas de lista de Tarifa por conexión y Servicio (anexo v1.1 de sus solicitudes) ---------- */

export const conexionesTarifaRespuestaSchema = lista(conexionTarifaSchema).extend({
  resumen: z.object({
    conexiones: entero, conExcepcion: entero, terceraEdad: entero, conCisterna: entero, proyeccionMensual: dinero,
    porTarifa: z.array(z.object({ tarifa: z.string(), conexiones: entero, montoMensual: dinero.nullable(), montoTotal: dinero })),
  }),
})
export type ConexionesTarifaRespuesta = z.infer<typeof conexionesTarifaRespuestaSchema>

export const interrupcionesRespuestaSchema = lista(interrupcionSchema).extend({
  resumen: z.object({ enCurso: entero, programadas: entero, sinNotificar: entero }),
})
export type InterrupcionesRespuesta = z.infer<typeof interrupcionesRespuestaSchema>

export const mantenimientosRespuestaSchema = lista(mantenimientoSchema).extend({
  resumen: z.object({ pendientes: entero, enProceso: entero, resueltos: entero, costoTotal: dinero }),
})
export type MantenimientosRespuesta = z.infer<typeof mantenimientosRespuestaSchema>
