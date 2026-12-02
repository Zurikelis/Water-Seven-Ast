import type { FastifyInstance,FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { AppConfig } from '../../config/env.js';
import type { SecurityRuntime } from '../../security/routes.js';
import { errorResponseSchema } from '../../errors/error-schema.js';
import { AppError } from '../../errors/app-error.js';
import { MAX_FOTO,TIPOS_FOTO } from '../servicio/foto.js';
import { resourceId } from '../juntas/juntas.schema.js';
import { FotoPerfilService } from './foto-perfil.service.js';
import type { AlmacenamientoFotos } from './almacenamiento.js';
const response=z.strictObject({url:z.url(),expiraEn:z.iso.datetime({offset:true})});
export async function registerFotoPerfil(app:FastifyInstance,runtime:SecurityRuntime|undefined,config:AppConfig,storage:AlmacenamientoFotos|undefined) {
  if(!runtime)return;
  const service=new FotoPerfilService(runtime.service,storage,message=>app.log.warn(message));
  await app.register(async api=>{
    api.addContentTypeParser([...TIPOS_FOTO],{parseAs:'buffer',bodyLimit:MAX_FOTO},(_req,body,done)=>done(null,body));
    api.addHook('onSend',async(_request,reply)=>{reply.header('Cache-Control','no-store');});
    const identity=async(request:FastifyRequest)=>{
      const header=request.headers.authorization;
      if(!header || !/^Bearer [^\s]+$/.test(header))throw new AppError('UNAUTHORIZED','Se requiere un token de acceso');
      return {...await runtime.service.identity(header.slice(7)),ip:request.ip};
    };
    const errors=Object.fromEntries([400,401,403,404,413,415,500,502,503].map(code=>[code,errorResponseSchema]));
    const schema=(result?:z.ZodType)=>({tags:['Foto de perfil'],security:[{bearerAuth:[]}],querystring:z.strictObject({}),response:{...errors,...(result?{200:result}:{204:z.null()})}});
    api.get('/auth/me/foto',{schema:schema(response)},async request=>service.get(await identity(request)));
    api.put('/auth/me/foto',{bodyLimit:MAX_FOTO,schema:schema(response.extend({actualizadaEn:z.iso.datetime({offset:true})}))},async request=>{
      const declared=(request.headers['content-type']??'').split(';')[0]!.trim().toLowerCase();
      if(!(TIPOS_FOTO as readonly string[]).includes(declared)||!Buffer.isBuffer(request.body))throw new AppError('UNSUPPORTED_MEDIA_TYPE','La foto debe ser JPEG, PNG o WebP');
      return service.put(await identity(request),request.body,declared);
    });
    api.delete('/auth/me/foto',{schema:schema()},async(request,reply)=>{await service.remove(await identity(request));return reply.code(204).send();});
    const params=z.strictObject({usuarioId:resourceId});
    api.get('/usuarios/:usuarioId/foto',{schema:{...schema(response),params}},async request=>service.get(await identity(request),params.parse(request.params).usuarioId));
    api.delete('/usuarios/:usuarioId/foto',{schema:{...schema(),params}},async(request,reply)=>{await service.remove(await identity(request),params.parse(request.params).usuarioId);return reply.code(204).send();});
  },{prefix:config.apiPrefix??''});
}
