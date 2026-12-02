import { z } from 'zod';
export const resourceId = z.coerce.number().int().positive().max(2147483647);
const logo = z.string().max(350000).regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/, 'Logo base64 invalido');
export const createJuntaSchema = z.strictObject({
  nombre: z.string().trim().min(1).max(150),
  direccion: z.string().trim().max(250).nullable().optional(),
  personeriaJuridica: z.string().trim().max(100).nullable().optional(),
  telefono: z.string().trim().max(20).nullable().optional(),
  correo: z.union([z.email().max(120), z.literal('')]).nullable().optional(),
  logoBase64: logo.nullable().optional(),
  activa: z.boolean().optional(),
});
export const updateJuntaSchema = createJuntaSchema.partial().refine(v => Object.keys(v).length > 0, 'Indique al menos un cambio');
export const estadoJuntaSchema = z.strictObject({ activa: z.boolean() });
export const juntaParamsSchema = z.strictObject({ juntaId: resourceId });
export type CreateJuntaInput = z.infer<typeof createJuntaSchema>;
export type UpdateJuntaInput = z.infer<typeof updateJuntaSchema>;
export type EstadoJuntaInput = z.infer<typeof estadoJuntaSchema>;
export type JuntaParams = z.infer<typeof juntaParamsSchema>;
