import {z} from 'zod';
import {resourceId} from './juntas.schema.js';

const date=z.iso.date();
const time=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Use HH:MM o HH:MM:SS').transform(value=>value.padEnd(8,':00'));
export const estadoDistribucion=z.enum(['programada','en_curso','completada','cancelada']);
const rango={desde:date,hasta:date};
const validRange=(r:{desde:string;hasta:string})=>{
 const days=(Date.parse(r.hasta)-Date.parse(r.desde))/86400000;
 return days>=0 && days<366;
};
export const generarDistribucionSchema=z.strictObject(rango).refine(validRange,'Rango ordenado de hasta 366 días');
export const consultarDistribucionSchema=z.strictObject({...rango,sectorId:resourceId.optional(),estado:estadoDistribucion.optional(),limit:z.coerce.number().int().min(1).max(100).default(25),offset:z.coerce.number().int().min(0).max(1000000).default(0)}).refine(validRange,'Rango ordenado de hasta 366 días');
export const configurarDistribucionSchema=z.strictObject({
 cicloDias:z.number().int().min(1).max(30),
 horasTurno:z.union([z.string().regex(/^\d{1,2}(\.\d{1,2})?$/),z.number().positive().max(24).refine(n=>n===Number(n.toFixed(2)))]).transform(Number).refine(n=>n>0&&n<=24).transform(n=>n.toFixed(2)),
 fechaBase:date,horaInicio:time,
});
const fields={sectorId:resourceId,fecha:date,horaInicio:time,horaFin:time,observaciones:z.string().trim().max(200).nullable().optional()};
export const crearDistribucionSchema=z.strictObject(fields).refine(v=>v.horaFin>v.horaInicio,'La hora final debe ser posterior al inicio');
export const editarDistribucionSchema=z.strictObject(fields).partial().refine(v=>Object.keys(v).length>0,'Indique al menos un cambio').refine(v=>!v.horaInicio||!v.horaFin||v.horaFin>v.horaInicio,'La hora final debe ser posterior al inicio');
export const cancelarDistribucionSchema=z.strictObject({estado:z.literal('cancelada')});
export const configuracionDistribucionResponse=z.object({cicloDias:z.number().nullable(),horasTurno:z.string().nullable(),fechaBase:date.nullable(),horaInicio:z.string()});
export const distribucionResponse=z.object({distribucionId:z.number(),juntaId:z.number(),sectorId:z.number(),sectorNombre:z.string(),fecha:date,horaInicio:z.string(),horaFin:z.string(),estado:estadoDistribucion,observaciones:z.string().nullable(),inicioReal:z.string().nullable(),finReal:z.string().nullable()});
export type CrearDistribucion=z.infer<typeof crearDistribucionSchema>;
export type EditarDistribucion=z.infer<typeof editarDistribucionSchema>;
export type ConfigurarDistribucion=z.infer<typeof configurarDistribucionSchema>;
export type ConsultaDistribucion=z.infer<typeof consultarDistribucionSchema>;
export type ConfiguracionDistribucion=z.infer<typeof configuracionDistribucionResponse>;
export type Distribucion=z.infer<typeof distribucionResponse>;
