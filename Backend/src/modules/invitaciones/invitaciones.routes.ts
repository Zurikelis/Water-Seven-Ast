import type { FastifyInstance } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import rateLimit from '@fastify/rate-limit';
import { z } from 'zod';
import type { AppConfig } from '../../config/env.js';
import type { SecurityRuntime } from '../../security/routes.js';
import { createGuardedRoute } from '../operacion/operacion.route.js';
import { errorResponseSchema } from '../../errors/error-schema.js';
import { InvitacionesRepository } from './invitaciones.repository.js';
import { InvitacionesService,invitationFailure,type InvitacionesMailer } from './invitaciones.service.js';
import { createInvitacionesMailer } from './invitaciones.mailer.js';
import { acceptanceInput,invitationInput,invitationItem,invitationList,invitationPublic,invitationQuery,invitationSent } from './invitaciones.schema.js';
export async function registerInvitaciones(app: FastifyInstance,runtime: SecurityRuntime|undefined,config: AppConfig,mailer: InvitacionesMailer=createInvitacionesMailer()) {
  if(!runtime) return;
  const service=new InvitacionesService(runtime.service,mailer);
  const routes: FastifyPluginAsyncZod=async api => {
    if(!api.hasDecorator('rateLimit')) await api.register(rateLimit,{global:false});
    api.addHook('onSend',async (_request,reply)=>{reply.header('Cache-Control','no-store');});
    const route=createGuardedRoute(api,runtime.service),tag='Invitaciones';
    route({method:'GET',url:'/juntas/:juntaId/invitaciones',permission:'invitaciones.ver',tag,summary:'Invitaciones de la junta',query:invitationQuery,response:invitationList,
      work:({juntaId,tx},_body,q)=>new InvitacionesRepository(tx.connection).list(juntaId,q).catch(invitationFailure)});
    const deliver=(value: unknown)=>service.send(value as Parameters<InvitacionesService['send']>[0]);
    route({method:'POST',url:'/juntas/:juntaId/invitaciones',permission:'invitaciones.crear',tag,summary:'Invitar a una cuenta',body:invitationInput,response:invitationSent,status:201,
      work:({juntaId,tx,actor},body)=>service.create(tx,actor,juntaId,body).catch(invitationFailure),afterCommit:deliver});
    route({method:'POST',url:'/juntas/:juntaId/invitaciones/:registroId/reenvio',permission:'invitaciones.crear',tag,summary:'Reenviar invitación',body:z.strictObject({}),response:invitationSent,
      work:({juntaId,registroId,tx,actor})=>service.change(tx,actor,juntaId,registroId!,true).catch(invitationFailure),afterCommit:deliver});
    route({method:'POST',url:'/juntas/:juntaId/invitaciones/:registroId/revocacion',permission:'invitaciones.revocar',tag,summary:'Revocar invitación',body:z.strictObject({}),response:invitationItem,
      work:({juntaId,registroId,tx,actor})=>service.change(tx,actor,juntaId,registroId!,false).catch(invitationFailure)});
    const params=z.object({token:z.string()}),querystring=z.strictObject({});
    const errors={400:errorResponseSchema,404:errorResponseSchema,409:errorResponseSchema,413:errorResponseSchema,429:errorResponseSchema,500:errorResponseSchema};
    api.get('/invitaciones/:token',{config:{rateLimit:{max:20,timeWindow:3_600_000}},schema:{tags:[tag],params,querystring,response:{200:invitationPublic,...errors}}},request=>service.publicInfo(request.params.token));
    api.post('/invitaciones/:token/aceptacion',{bodyLimit:4096,config:{rateLimit:{max:10,timeWindow:3_600_000}},schema:{tags:[tag],params,querystring,body:acceptanceInput,response:{201:z.strictObject({aceptada:z.literal(true)}),...errors}}},
      async(request,reply)=>reply.code(201).send(await service.accept(request.params.token,request.body)));
  };
  await app.register(routes,{prefix:config.apiPrefix??''});
}
