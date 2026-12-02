import { z } from 'zod';
// numeric(12,2): maximum ten integer digits; never round invalid input silently.
export const moneySchema = z.union([
  z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/),
  z.number().min(0).max(9999999999.99).refine(n => n === Number(n.toFixed(2)), 'Maximo dos decimales'),
]).transform(v => Number(v).toFixed(2));
function aliases(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const result = { ...value } as Record<string, unknown>;
  for (const [old, canonical] of Object.entries({ mesesMora:'mesesSuspension', diaVencimiento:'diaVencimientoMes' })) {
    if (old in result) { if (canonical in result) return value; result[canonical] = result[old]; delete result[old]; }
  }
  return result;
}
const fields = {
  mesesSuspension: z.coerce.number().int().min(1).max(32767),
  diaVencimientoMes: z.coerce.number().int().min(1).max(28),
  moneda: z.literal('HNL'),
  costoReconexion: moneySchema, costoPegue: moneySchema,
};
export const configuracionJuntaSchema = z.preprocess(aliases, z.strictObject({...fields,moneda:fields.moneda.default('HNL')}));
export const updateConfiguracionJuntaSchema = z.preprocess(aliases, z.strictObject(fields).partial().refine(v => Object.keys(v).length > 0, 'Indique al menos un cambio'));
export type ConfiguracionJuntaInput = z.infer<typeof configuracionJuntaSchema>;
export type UpdateConfiguracionJuntaInput = z.infer<typeof updateConfiguracionJuntaSchema>;
