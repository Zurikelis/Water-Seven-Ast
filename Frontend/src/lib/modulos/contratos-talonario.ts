import { z } from "zod"

const dinero = z.string().regex(/^-?\d+\.\d{2}$/)
const id = z.number().int().positive()
const fecha = z.iso.date()
const estado = z.enum(["pagado", "parcial", "pendiente", "anulado"])
export const talonarioSchema = z.object({
  conexion: z.object({ conexionId: id, codigo: z.string(), abonadoNombre: z.string(), direccion: z.string().nullable(), sector: z.string(), calle: z.string().nullable(), estado: z.enum(["solicitada", "activa", "suspendida", "cancelada"]) }),
  anio: z.number().int(),
  tarifa: z.object({ nombre: z.string().nullable(), montoMensual: dinero.nullable() }),
  meses: z.array(z.object({ periodo: z.string().regex(/^\d{4}-\d{2}$/), cargoId: id.nullable(), monto: dinero.nullable(), fechaVencimiento: fecha.nullable(), estado: z.enum(["pagado", "parcial", "pendiente", "anulado", "sin_emitir", "estimado"]), montoPagado: dinero, saldo: dinero.nullable(), montoEstimado: dinero.nullable(), pagos: z.array(z.object({ pagoId: id, serie: z.string(), numeroRecibo: z.string(), fechaPago: fecha, montoAplicado: dinero })) })).length(12),
  otrosCargos: z.array(z.object({ cargoId: id, tipo: z.enum(["pegue", "reconexion", "multa"]), descripcion: z.string().nullable(), monto: dinero, estado, fechaVencimiento: fecha.nullable(), montoPagado: dinero })),
  totales: z.object({ cargado: dinero, pagado: dinero, saldo: dinero }),
})
