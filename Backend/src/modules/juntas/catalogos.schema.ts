import { z } from 'zod';
import { resourceId } from './juntas.schema.js';
import { moneySchema } from './configuracion.schema.js';
const name = z.string().trim().min(1);
const notEmpty = (v: object) => Object.keys(v).length > 0;
export const sectorSchema = z.strictObject({ juntaId:resourceId.optional(), nombre:name.max(80), activo:z.boolean().optional() });
export const updateSectorSchema = sectorSchema.omit({juntaId:true}).partial().refine(notEmpty, 'Indique al menos un cambio');
export const calleSchema = z.strictObject({ juntaId:resourceId.optional(), sectorId:resourceId, nombre:name.max(80), activa:z.boolean().optional() });
export const updateCalleSchema = calleSchema.omit({juntaId:true}).partial().refine(notEmpty, 'Indique al menos un cambio');
export const tipoTarifaSchema = z.strictObject({ juntaId:resourceId.optional(), codigo:z.string().trim().regex(/^[A-Za-z0-9_.-]{1,30}$/).optional(), nombre:name.max(60), descripcion:z.string().trim().max(200).nullable().optional(), activo:z.boolean().optional(), requiereTerceraEdad:z.boolean().optional(), requiereCisterna:z.boolean().optional() });
export const updateTipoTarifaSchema = tipoTarifaSchema.omit({juntaId:true}).partial().refine(notEmpty, 'Indique al menos un cambio');
const amount = moneySchema.refine(v => Number(v) > 0, 'El monto debe ser mayor que cero').transform(Number);
function aliases(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const result = {...value} as Record<string, unknown>;
  for (const [old, canonical] of Object.entries({tipoId:'tipoTarifaId', monto:'montoMensual', desde:'vigenteDesde', hasta:'vigenteHasta'})) {
    if (old in result) { if (canonical in result) return value; result[canonical]=result[old]; delete result[old]; }
  }
  return result;
}
const tariff = z.strictObject({reemplazarVigente:z.boolean().optional(),juntaId:resourceId.optional(), tipoTarifaId:resourceId, montoMensual:amount, vigenteDesde:z.iso.date(), vigenteHasta:z.iso.date().nullable().optional()});
const validRange = (v: {vigenteDesde?:string; vigenteHasta?:string|null}) => !v.vigenteDesde || !v.vigenteHasta || v.vigenteHasta >= v.vigenteDesde;
export const tarifaSchema = z.preprocess(aliases, tariff.refine(validRange, 'Vigencia invalida'));
export const updateTarifaSchema = z.preprocess(aliases, tariff.omit({juntaId:true,reemplazarVigente:true}).partial().refine(notEmpty, 'Indique al menos un cambio').refine(validRange, 'Vigencia invalida'));
export const estadoCatalogoSchema = z.preprocess(value => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const result={...value} as Record<string, unknown>;
  if ('activa' in result && !('activo' in result)) {result.activo=result.activa;delete result.activa;}
  return result;
}, z.strictObject({activo:z.boolean()}));
/** Cancelar una tarifa cargada por error (sin cargos emitidos). Es definitivo: no se reactiva. */
export const cancelarTarifaSchema = z.strictObject({ cancelada: z.literal(true), motivo: z.string().trim().min(1).max(200) });
export type SectorInput = z.infer<typeof sectorSchema>;
export type UpdateSectorInput = z.infer<typeof updateSectorSchema>;
export type CalleInput = z.infer<typeof calleSchema>;
export type UpdateCalleInput = z.infer<typeof updateCalleSchema>;
export type TipoTarifaInput = z.infer<typeof tipoTarifaSchema>;
export type UpdateTipoTarifaInput = z.infer<typeof updateTipoTarifaSchema>;
export type TarifaInput = z.infer<typeof tarifaSchema>;
export type UpdateTarifaInput = z.infer<typeof updateTarifaSchema>;
export type EstadoCatalogoInput = z.infer<typeof estadoCatalogoSchema>;
export type CancelarTarifaInput = z.infer<typeof cancelarTarifaSchema>;
