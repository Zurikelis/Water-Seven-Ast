import {z} from 'zod'
const name=z.string().trim().min(1).max(150)
const email=z.string().trim().pipe(z.email().max(120))
export const registroInput=z.strictObject({
  junta:z.strictObject({nombre:name,direccion:z.string().trim().min(1).max(250).optional(),telefono:z.string().trim().min(1).max(20).optional(),correo:email.optional()}),
  solicitante:z.strictObject({primerNombre:name,segundoNombre:name.optional(),primerApellido:name,segundoApellido:name.optional(),correo:email}),
})
export type Solicitud={solicitudId:number;junta:{nombre:string;direccion:string|null;telefono:string|null;correo:string|null};solicitante:{primerNombre:string;segundoNombre:string|null;primerApellido:string;segundoApellido:string|null;correo:string};estado:'pendiente'|'aprobada'|'rechazada';fechaSolicitud:string;ipSolicitud:string|null;resueltoPor:number|null;resueltoEn:string|null;motivoRechazo:string|null;juntaId:number|null}
