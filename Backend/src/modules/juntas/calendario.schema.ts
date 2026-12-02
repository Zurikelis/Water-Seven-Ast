import { z } from 'zod';

const idSchema = z.union([z.number().int().positive(), z.string().regex(/^\d+$/).transform(Number)]);
const horaRegex = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const diaSemanaSchema = z.union([
  z.number().int('Día de la semana debe ser entero').min(1, 'El día debe estar entre 1 y 7').max(7, 'El día debe estar entre 1 y 7'),
  z.string().regex(/^[1-7]$/, 'El día debe estar entre 1 y 7').transform(Number),
]);

export const horaSchema = z.string().trim().regex(
  horaRegex,
  'La hora debe tener formato válido HH:MM o HH:MM:SS',
);

export const createCalendarioSchema = z.object({
  juntaId: idSchema.optional(),
  sectorId: idSchema,
  diaSemana: diaSemanaSchema,
  horaInicio: horaSchema,
  horaFin: horaSchema,
  activo: z.boolean().optional(),
}).refine(
  (data) => data.horaFin > data.horaInicio,
  {
    message: 'La hora final debe ser posterior a la inicial',
    path: ['horaFin'],
  },
);

export const updateCalendarioSchema = z.object({
  sectorId: idSchema.optional(),
  diaSemana: diaSemanaSchema.optional(),
  horaInicio: horaSchema.optional(),
  horaFin: horaSchema.optional(),
  activo: z.boolean().optional(),
}).refine(
  (data) => {
    if (data.horaInicio && data.horaFin) {
      return data.horaFin > data.horaInicio;
    }
    return true;
  },
  {
    message: 'La hora final debe ser posterior a la inicial',
    path: ['horaFin'],
  },
);

export const estadoCalendarioSchema = z.object({
  activo: z.boolean({ message: 'Debe especificar el estado activo' }),
});

export type CreateCalendarioInput = z.infer<typeof createCalendarioSchema>;
export type UpdateCalendarioInput = z.infer<typeof updateCalendarioSchema>;
export type EstadoCalendarioInput = z.infer<typeof estadoCalendarioSchema>;
