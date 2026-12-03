import { z } from 'zod';
import { juntaParamsSchema } from '../juntas/juntas.schema.js';
import { isoDate } from '../operacion/operacion.schema.js';

const idHistorialSchema = z.string().regex(/^[1-9]\d{0,18}$/);
const instante = z.iso.datetime({ offset: true });

export const consultaIaSchema = z.strictObject({
  pregunta: z.string().trim().min(1).max(500).refine(pregunta => !pregunta.includes('\u0000'), 'La pregunta contiene un carácter inválido'),
  conversacionId: idHistorialSchema.optional(),
});
export const conversacionIaParamsSchema = juntaParamsSchema.extend({ conversacionId: idHistorialSchema });
export const listaConversacionesIaQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).default(0),
});

const conteo = z.number().int().nonnegative();
const motivo = z.enum(['fuera_de_alcance', 'sin_permiso', 'argumentos_invalidos']);
export const respuestaIaSchema = z.discriminatedUnion('tipo', [
  z.strictObject({
    tipo: z.literal('abonados'), codigo: z.literal('IA-01'),
    total: conteo, activos: conteo, inactivos: conteo, fechaConsulta: isoDate,
  }),
  z.strictObject({
    tipo: z.literal('cuentas'), codigo: z.literal('IA-02'),
    alDia: conteo, enMora: conteo, poblacion: conteo, fechaCorte: isoDate,
  }),
  z.strictObject({
    tipo: z.literal('recaudacion'), codigo: z.literal('IA-03'), desde: isoDate, hasta: isoDate,
    monto: z.string().regex(/^-?\d+\.\d{2}$/), moneda: z.literal('HNL'), pagosValidos: conteo,
  }),
  z.strictObject({
    tipo: z.literal('reclamos'), codigo: z.literal('IA-04'),
    abiertos: conteo, enProceso: conteo, resueltos: conteo, rechazados: conteo, fechaConsulta: isoDate,
  }),
  z.strictObject({
    tipo: z.literal('servicio'), codigo: z.literal('IA-05'),
    mantenimientosPendientes: conteo, mantenimientosEnProceso: conteo, interrupcionesActivas: conteo, fechaConsulta: isoDate,
  }),
  z.strictObject({
    tipo: z.literal('ayuda'), codigo: z.literal('IA-00'),
    capacidades: z.array(z.enum(['IA-01', 'IA-02', 'IA-03', 'IA-04', 'IA-05'])),
  }),
  z.strictObject({ tipo: z.literal('rechazo'), motivo, mensaje: z.string() }),
]);

const turnoIaSchema = z.strictObject({ texto: z.string(), respuesta: respuestaIaSchema });
export const consultaIaRespuestaSchema = turnoIaSchema.extend({ conversacionId: idHistorialSchema });

const conversacionIaSchema = z.strictObject({ conversacionId: idHistorialSchema, titulo: z.string() });
export const listaConversacionesIaSchema = z.strictObject({
  items: z.array(conversacionIaSchema.extend({ actualizadaEn: instante })),
  total: conteo,
});
export const detalleConversacionIaSchema = conversacionIaSchema.extend({
  mensajes: z.array(z.strictObject({
    mensajeId: idHistorialSchema,
    rol: z.enum(['usuario', 'asistente']),
    texto: z.string(),
    respuesta: respuestaIaSchema.nullable(),
    creadoEn: instante,
  })),
});

export type ConsultaIaRespuesta = z.infer<typeof consultaIaRespuestaSchema>;
export type TurnoIa = z.infer<typeof turnoIaSchema>;
export type RespuestaIa = z.infer<typeof respuestaIaSchema>;
export type MotivoRechazo = z.infer<typeof motivo>;
