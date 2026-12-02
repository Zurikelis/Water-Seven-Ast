import type { FastifyInstance, HTTPMethods } from 'fastify';
import { z } from 'zod';
import { auditQuery, auditResponse, auditSummaryResponse } from '../bitacora/bitacora.schema.js';
import { PostgresBitacoraRepository } from '../bitacora/bitacora.repository.js';
import { AppError } from '../../errors/app-error.js';
import { errorResponseSchema } from '../../errors/error-schema.js';
import type { SecurityService } from '../../security/service.js';
import type { SecurityTx, User } from '../../security/repository.js';
import { JuntasService } from './juntas.service.js';
import { PostgresJuntasRepository } from './juntas.repository.js';
import { ConfiguracionService } from './configuracion.service.js';
import { PostgresConfiguracionRepository } from './configuracion.repository.js';
import { CatalogosService } from './catalogos.service.js';
import { PostgresCatalogosRepository } from './catalogos.repository.js';
import {DistribucionService} from './distribucion.service.js';
import { calcularCambios, type CampoCambio, type Instantanea } from '../../audit/cambios.js';
import type { AuditDetail } from '../../audit/write-audit.js';
import { cancelarTarifa, validarCorreccionTarifa } from './tarifa-correccion.js';
import {PostgresDistribucionRepository} from './distribucion.repository.js';
import {configurarDistribucionSchema,consultarDistribucionSchema,crearDistribucionSchema,editarDistribucionSchema,cancelarDistribucionSchema,generarDistribucionSchema,configuracionDistribucionResponse,distribucionResponse} from './distribucion.schema.js';
import { createJuntaSchema,updateJuntaSchema,estadoJuntaSchema,resourceId } from './juntas.schema.js';
import { configuracionJuntaSchema,updateConfiguracionJuntaSchema,moneySchema } from './configuracion.schema.js';
import { sectorSchema,updateSectorSchema,calleSchema,updateCalleSchema,tipoTarifaSchema,updateTipoTarifaSchema,tarifaSchema,updateTarifaSchema,estadoCatalogoSchema,cancelarTarifaSchema } from './catalogos.schema.js';

const params = z.strictObject({juntaId:resourceId,registroId:resourceId.optional()});
const filter = z.strictObject({sectorId:resourceId.optional(),tipoTarifaId:resourceId.optional()});
const empty = z.strictObject({});
const nullableText = z.string().nullable();
const juntaResponse=z.object({id:z.number(),nombre:z.string(),direccion:nullableText,personeriaJuridica:nullableText,telefono:nullableText,correo:nullableText,logoBase64:nullableText,activa:z.boolean(),fechaCreacion:z.string()});
const sectorResponse=z.object({sectorId:z.number(),juntaId:z.number(),nombre:z.string(),activo:z.boolean()});
const calleResponse=z.object({calleId:z.number(),juntaId:z.number(),sectorId:z.number(),nombre:z.string(),activa:z.boolean(),sectorNombre:z.string()});
const tipoResponse=z.object({tipoTarifaId:z.number(),juntaId:z.number(),codigo:z.string(),nombre:z.string(),descripcion:nullableText,activo:z.boolean(),requiereTerceraEdad:z.boolean(),requiereCisterna:z.boolean()});
const tarifaResponse=z.object({tarifaId:z.number(),juntaId:z.number(),tipoTarifaId:z.number(),montoMensual:z.number(),vigenteDesde:z.string(),vigenteHasta:nullableText,tipoTarifaNombre:z.string(),estado:z.enum(['activa','cancelada']),canceladaEn:z.iso.datetime({offset:true}).nullable(),motivoCancelacion:nullableText});
const nuevoTipoSchema=tipoTarifaSchema.extend({tarifaInicial:z.strictObject({montoMensual:moneySchema.refine(v=>Number(v)>0,'El monto debe ser positivo'),vigenteDesde:z.iso.date()}).optional()});
const configResponse=z.object({mesesSuspension:z.number(),diaVencimientoMes:z.number(),moneda:z.literal('HNL'),costoReconexion:z.string(),costoPegue:z.string()});
const errors={400:errorResponseSchema,401:errorResponseSchema,403:errorResponseSchema,404:errorResponseSchema,409:errorResponseSchema,429:errorResponseSchema,500:errorResponseSchema};
function parsed<T>(schema:z.ZodType<T>,value:unknown):T {
 const result=schema.safeParse(value);if(!result.success) throw new AppError('VALIDATION_ERROR','Datos invalidos',result.error.issues.map(i=>({path:i.path.join('.'),message:i.message})));return result.data;
}
type Services={juntas:JuntasService;config:ConfiguracionService;catalogos:CatalogosService;distribucion:DistribucionService};
export async function registerSprint1(app:FastifyInstance,service:SecurityService) {
 await app.register(async api=>{
  api.addHook('onSend',async(_req,reply)=>{reply.header('Cache-Control','no-store');});
  function route<B,Q>(options:{
   method:HTTPMethods;url:string;permission:string;summary:string;body?:z.ZodType<B>;query?:z.ZodType<Q>;response:z.ZodType;
   rootOnly?:boolean;status?:number;table?:string;action?:string;
   cambios?:{campos:readonly CampoCambio[];leer:(s:Services,p:{juntaId?:number;registroId?:number})=>Promise<Instantanea>};
   work:(services:Services,p:{juntaId?:number;registroId?:number},body:B,query:Q,tx:SecurityTx,actor:User)=>Promise<unknown>;
  }) {
   const status=options.status??200;
   const routeParams=options.url.includes(':registroId')?params.required({registroId:true}):params.omit({registroId:true});
   api.route({method:options.method,url:options.url,schema:{tags:[options.table==='bitacora'?'Bitacora':'Juntas y catalogos'],summary:options.summary,security:[{bearerAuth:[]}],
    ...(options.url.includes(':')?{params:routeParams}:{}),querystring:options.query??empty,...(options.body?{body:options.body}:{}),response:{[status]:options.response,...errors}},
    handler:async(request,reply)=>{
     const auth=request.headers.authorization;
     if(!auth || !/^Bearer [^\s]+$/.test(auth)) throw new AppError('UNAUTHORIZED','Se requiere un token de acceso');
     const identity={...await service.identity(auth.slice(7)),ip:request.ip};
     const p:{juntaId?:number;registroId?:number}=options.url.includes(':')?parsed(routeParams,request.params):{};
     const body=options.body?parsed(options.body,request.body):undefined as B;
     const query=(options.query?parsed(options.query,request.query):parsed(empty,request.query)) as Q;
     const result=await service.withActor(identity,async(tx,actor)=>{
      if(options.rootOnly && !actor.superadmin) throw new AppError('FORBIDDEN','Se requiere superadministracion');
      if(p.juntaId!==undefined) {
       if(!options.rootOnly) await tx.authorize(actor,p.juntaId,options.permission);
       const target=(await tx.rows<{id:number}>('SELECT junta_id AS id FROM public.juntas WHERE junta_id=$1 FOR UPDATE',[p.juntaId]))[0];
       if(!target) throw new AppError('NOT_FOUND','La junta no existe');
      }
      if(body && typeof body==='object' && 'juntaId' in body && body.juntaId!==undefined && body.juntaId!==p.juntaId) throw new AppError('BAD_REQUEST','La junta del cuerpo debe coincidir con la ruta');
      if(options.table==='juntas' && body && typeof body==='object' && 'activa' in body && body.activa!==undefined && !actor.superadmin) throw new AppError('FORBIDDEN','Solo superadmin cambia el estado de juntas');
      if(options.table==='juntas' && options.action && p.juntaId===actor.juntaId && body && typeof body==='object' && 'activa' in body && body.activa===false) throw new AppError('CONFLICT','No puede desactivar la junta de su propia cuenta');
      const services={juntas:new JuntasService(new PostgresJuntasRepository(tx.connection)),config:new ConfiguracionService(new PostgresConfiguracionRepository(tx.connection)),catalogos:new CatalogosService(new PostgresCatalogosRepository(tx.connection)),distribucion:new DistribucionService(new PostgresDistribucionRepository(tx.connection))};
      const antes=options.cambios?await options.cambios.leer(services,p).catch((e:unknown)=>{if(e instanceof AppError)return null;throw e;}):null;
      const value=await options.work(services,p,body as B,query,tx,actor);
      if(options.action) {
       const record=value as Record<string,unknown>|undefined;
       const key={juntas:'id',sectores:'sectorId',calles:'calleId',tipos_tarifa:'tipoTarifaId',tarifas:'tarifaId',distribucion_programada:'distribucionId'}[options.table!]??'id';
       const id=p.registroId??(options.table==='juntas'?p.juntaId:undefined)??Number(record?.[key]);
       const juntaId=p.juntaId??(options.table==='juntas'?id:null);
       const detalle:AuditDetail={fields:body && typeof body==='object'?Object.keys(body):[]};
       if(options.cambios){const cambios=calcularCambios(antes,await options.cambios.leer(services,p),options.cambios.campos);if(cambios.length>0)detalle.cambios=cambios;}
       await tx.audit(actor.id,juntaId,options.action,options.table!,Number.isFinite(id)?id:null,detalle,options.table==='juntas'?'juntas':'catalogos',request.ip);
      }
      return value;
     });
     return status===204?reply.code(status).send():reply.code(status).send(result);
    }});
  }
  route({method:'POST',url:'/juntas',permission:'juntas.editar',summary:'Superadmin: crear junta',rootOnly:true,body:createJuntaSchema,response:juntaResponse,status:201,table:'juntas',action:'CREAR_JUNTA',work:async(s,_p,b,_q,tx)=>{
   const junta=await s.juntas.create(b); await tx.rows('SELECT public.sp_crear_roles_junta($1)',[junta.id]); return junta;
  }});
  route({method:'GET',url:'/juntas/:juntaId',permission:'juntas.ver',summary:'Consultar junta autorizada',response:juntaResponse,work:(s,p)=>s.juntas.get(p.juntaId!)});
  route({method:'PATCH',url:'/juntas/:juntaId',permission:'juntas.editar',summary:'Editar datos de la junta',body:updateJuntaSchema,response:juntaResponse,table:'juntas',action:'EDITAR_JUNTA',cambios:{campos:['nombre','activa'],leer:(s,p)=>s.juntas.get(p.juntaId!)},work:async(s,p,b,_q,_tx,actor)=>{
   if(b.activa!==undefined && !actor.superadmin) throw new AppError('FORBIDDEN','Solo superadmin cambia el estado de juntas');return s.juntas.update(p.juntaId!,b);
  }});
  route({method:'PATCH',url:'/juntas/:juntaId/estado',permission:'juntas.editar',summary:'Superadmin: activar o desactivar junta',rootOnly:true,body:estadoJuntaSchema,response:z.null(),status:204,table:'juntas',action:'ESTADO_JUNTA',cambios:{campos:['activa'],leer:(s,p)=>s.juntas.get(p.juntaId!)},work:(s,p,b)=>s.juntas.setActive(p.juntaId!,b.activa)});
  route({method:'GET',url:'/juntas/:juntaId/configuracion',permission:'juntas.ver',summary:'Consultar configuracion',response:configResponse,work:(s,p)=>s.config.get(p.juntaId!)});
  route({method:'PUT',url:'/juntas/:juntaId/configuracion',permission:'juntas.editar',summary:'Reemplazar configuracion',body:configuracionJuntaSchema,response:configResponse,table:'juntas',action:'CONFIGURAR_JUNTA',cambios:{campos:['mesesSuspension','diaVencimientoMes','costoReconexion','costoPegue'],leer:(s,p)=>s.config.get(p.juntaId!)},work:(s,p,b)=>s.config.update(p.juntaId!,b)});
  route({method:'PATCH',url:'/juntas/:juntaId/configuracion',permission:'juntas.editar',summary:'Editar configuracion parcial',body:updateConfiguracionJuntaSchema,response:configResponse,table:'juntas',action:'CONFIGURAR_JUNTA',cambios:{campos:['mesesSuspension','diaVencimientoMes','costoReconexion','costoPegue'],leer:(s,p)=>s.config.get(p.juntaId!)},work:(s,p,b)=>s.config.updatePartial(p.juntaId!,b)});
  route({method:'GET',url:'/juntas/:juntaId/sectores',permission:'catalogos.ver',summary:'Listar sectores',response:z.array(sectorResponse),work:(s,p)=>s.catalogos.listarSectores(p.juntaId!)});
  route({method:'POST',url:'/juntas/:juntaId/sectores',permission:'catalogos.editar',summary:'Crear sector',body:sectorSchema,response:sectorResponse,status:201,table:'sectores',action:'CREAR_SECTOR',work:(s,p,b)=>s.catalogos.crearSector(p.juntaId!,b)});
  route({method:'PATCH',url:'/juntas/:juntaId/sectores/:registroId',permission:'catalogos.editar',summary:'Editar sector',body:updateSectorSchema,response:sectorResponse,table:'sectores',action:'EDITAR_SECTOR',cambios:{campos:['nombre','activo'],leer:(s,p)=>s.catalogos.getSector(p.juntaId!,p.registroId!)},work:(s,p,b)=>s.catalogos.actualizarSector(p.juntaId!,p.registroId!,b)});
  route({method:'PATCH',url:'/juntas/:juntaId/sectores/:registroId/estado',permission:'catalogos.editar',summary:'Estado de sector',body:estadoCatalogoSchema,response:z.null(),status:204,table:'sectores',action:'ESTADO_SECTOR',cambios:{campos:['activo'],leer:(s,p)=>s.catalogos.getSector(p.juntaId!,p.registroId!)},work:(s,p,b)=>s.catalogos.cambiarEstadoSector(p.juntaId!,p.registroId!,b.activo)});
  route({method:'GET',url:'/juntas/:juntaId/calles',permission:'catalogos.ver',summary:'Listar calles por sector',query:filter.pick({sectorId:true}),response:z.array(calleResponse),work:(s,p,_b,q)=>s.catalogos.listarCalles(p.juntaId!,q.sectorId)});
  route({method:'POST',url:'/juntas/:juntaId/calles',permission:'catalogos.editar',summary:'Crear calle en sector de la junta',body:calleSchema,response:calleResponse,status:201,table:'calles',action:'CREAR_CALLE',work:(s,p,b)=>s.catalogos.crearCalle(p.juntaId!,b)});
  route({method:'PATCH',url:'/juntas/:juntaId/calles/:registroId',permission:'catalogos.editar',summary:'Editar calle',body:updateCalleSchema,response:calleResponse,table:'calles',action:'EDITAR_CALLE',cambios:{campos:['nombre','sectorId','activa'],leer:(s,p)=>s.catalogos.getCalle(p.juntaId!,p.registroId!)},work:(s,p,b)=>s.catalogos.actualizarCalle(p.juntaId!,p.registroId!,b)});
  route({method:'PATCH',url:'/juntas/:juntaId/calles/:registroId/estado',permission:'catalogos.editar',summary:'Estado de calle',body:estadoCatalogoSchema,response:z.null(),status:204,table:'calles',action:'ESTADO_CALLE',cambios:{campos:['activa'],leer:(s,p)=>s.catalogos.getCalle(p.juntaId!,p.registroId!)},work:(s,p,b)=>s.catalogos.cambiarEstadoCalle(p.juntaId!,p.registroId!,b.activo)});
  route({method:'GET',url:'/juntas/:juntaId/tipos-tarifa',permission:'catalogos.ver',summary:'Listar tipos de tarifa',response:z.array(tipoResponse),work:(s,p)=>s.catalogos.listarTiposTarifa(p.juntaId!)});
  route({method:'POST',url:'/juntas/:juntaId/tipos-tarifa',permission:'catalogos.editar',summary:'Crear tipo de tarifa',body:nuevoTipoSchema,response:tipoResponse,status:201,table:'tipos_tarifa',action:'CREAR_TIPO_TARIFA',work:async(s,p,b,_q,tx,actor)=>{
   const tipo=await s.catalogos.crearTipoTarifa(p.juntaId!,b);
   if(b.tarifaInicial){const tarifa=await s.catalogos.crearTarifa(p.juntaId!,{tipoTarifaId:tipo.tipoTarifaId,montoMensual:Number(b.tarifaInicial.montoMensual),vigenteDesde:b.tarifaInicial.vigenteDesde});await tx.audit(actor.id,p.juntaId!,'CREAR_TARIFA','tarifas',tarifa.tarifaId,{fields:['montoMensual','vigenteDesde']},'catalogos');}
   return tipo;
  }});
  route({method:'PATCH',url:'/juntas/:juntaId/tipos-tarifa/:registroId',permission:'catalogos.editar',summary:'Editar tipo de tarifa',body:updateTipoTarifaSchema,response:tipoResponse,table:'tipos_tarifa',action:'EDITAR_TIPO_TARIFA',cambios:{campos:['codigo','nombre','activo','requiereTerceraEdad','requiereCisterna'],leer:(s,p)=>s.catalogos.getTipoTarifa(p.juntaId!,p.registroId!)},work:(s,p,b)=>s.catalogos.actualizarTipoTarifa(p.juntaId!,p.registroId!,b)});
  route({method:'PATCH',url:'/juntas/:juntaId/tipos-tarifa/:registroId/estado',permission:'catalogos.editar',summary:'Estado de tipo de tarifa',body:estadoCatalogoSchema,response:z.null(),status:204,table:'tipos_tarifa',action:'ESTADO_TIPO_TARIFA',cambios:{campos:['activo'],leer:(s,p)=>s.catalogos.getTipoTarifa(p.juntaId!,p.registroId!)},work:(s,p,b)=>s.catalogos.cambiarEstadoTipoTarifa(p.juntaId!,p.registroId!,b.activo)});
  route({method:'GET',url:'/juntas/:juntaId/tarifas',permission:'catalogos.ver',summary:'Listar tarifas',query:filter.pick({tipoTarifaId:true}),response:z.array(tarifaResponse),work:(s,p,_b,q)=>s.catalogos.listarTarifas(p.juntaId!,q.tipoTarifaId)});
  route({method:'GET',url:'/juntas/:juntaId/tipos-tarifa/:registroId/tarifas',permission:'catalogos.ver',summary:'Tarifas de un tipo',response:z.array(tarifaResponse),work:(s,p)=>s.catalogos.consultarTarifasPorTipo(p.juntaId!,p.registroId!)});
  route({method:'POST',url:'/juntas/:juntaId/tarifas',permission:'catalogos.editar',summary:'Crear tarifa con vigencia',body:tarifaSchema,response:tarifaResponse,status:201,table:'tarifas',action:'CREAR_TARIFA',work:async(s,p,b,_q,tx,actor)=>{
   if(b.reemplazarVigente){
    if(b.vigenteHasta)throw new AppError('BAD_REQUEST','El reemplazo debe quedar sin fecha final');
    const previous=(await tx.rows<{id:number;desde:string}>(`SELECT t.tarifa_id AS id,t.vigente_desde::text AS desde FROM public.tarifas t JOIN public.tipos_tarifa tt USING(tipo_tarifa_id) WHERE tt.junta_id=$1 AND t.tipo_tarifa_id=$2 AND t.vigente_hasta IS NULL AND t.estado='activa' FOR UPDATE OF t`,[p.juntaId,b.tipoTarifaId]))[0];
    if(previous){
     if(b.vigenteDesde<=previous.desde)throw new AppError('CONFLICT','La nueva vigencia debe comenzar despues de la tarifa abierta');
     await tx.rows('UPDATE public.tarifas SET vigente_hasta=$2::date-1 WHERE tarifa_id=$1',[previous.id,b.vigenteDesde]);
     await tx.audit(actor.id,p.juntaId!,'EDITAR_TARIFA','tarifas',previous.id,{fields:['vigenteHasta']},'catalogos');
    }
   }
   return s.catalogos.crearTarifa(p.juntaId!,b);
  }});
  route({method:'PATCH',url:'/juntas/:juntaId/tarifas/:registroId',permission:'catalogos.editar',summary:'Editar tarifa con vigencia',body:updateTarifaSchema,response:tarifaResponse,table:'tarifas',action:'EDITAR_TARIFA',cambios:{campos:[{campo:'montoMensual',dinero:true},'vigenteDesde','vigenteHasta','estado'],leer:(s,p)=>s.catalogos.getTarifa(p.juntaId!,p.registroId!)},work:async(s,p,b,_q,tx)=>{await validarCorreccionTarifa(tx,p.juntaId!,p.registroId!,b);return s.catalogos.actualizarTarifa(p.juntaId!,p.registroId!,b);}});
  route({method:'PATCH',url:'/juntas/:juntaId/tarifas/:registroId/estado',permission:'catalogos.editar',summary:'Cancelar tarifa cargada por error (sin cargos emitidos)',body:cancelarTarifaSchema,response:tarifaResponse,table:'tarifas',action:'CANCELAR_TARIFA',cambios:{campos:[{campo:'montoMensual',dinero:true},'vigenteDesde','vigenteHasta','estado'],leer:(s,p)=>s.catalogos.getTarifa(p.juntaId!,p.registroId!)},work:async(s,p,b,_q,tx,actor)=>{await cancelarTarifa(tx,p.juntaId!,p.registroId!,actor.id,b.motivo);return s.catalogos.getTarifa(p.juntaId!,p.registroId!);}});
  route({method:'GET',url:'/juntas/:juntaId/calendario/configuracion',permission:'catalogos.ver',summary:'Consultar ciclo de distribución',response:configuracionDistribucionResponse,work:(s,p)=>s.distribucion.configuracion(p.juntaId!)});
  route({method:'PUT',url:'/juntas/:juntaId/calendario/configuracion',permission:'catalogos.editar',summary:'Configurar ciclo de distribución',body:configurarDistribucionSchema,response:configuracionDistribucionResponse,table:'juntas',action:'CONFIGURAR_DISTRIBUCION',cambios:{campos:['cicloDias','horasTurno','fechaBase','horaInicio'],leer:(s,p)=>s.distribucion.configuracion(p.juntaId!)},work:(s,p,b)=>s.distribucion.configurar(p.juntaId!,b)});
  route({method:'GET',url:'/juntas/:juntaId/calendario',permission:'catalogos.ver',summary:'Consultar turnos por fecha',query:consultarDistribucionSchema,response:z.array(distribucionResponse),work:(s,p,_b,q)=>s.distribucion.listar(p.juntaId!,q)});
  route({method:'POST',url:'/juntas/:juntaId/calendario',permission:'catalogos.editar',summary:'Programar turno de un sector',body:crearDistribucionSchema,response:distribucionResponse,status:201,table:'distribucion_programada',action:'CREAR_TURNO',work:(s,p,b)=>s.distribucion.crear(p.juntaId!,b)});
  route({method:'PATCH',url:'/juntas/:juntaId/calendario/:registroId',permission:'catalogos.editar',summary:'Editar turno programado',body:editarDistribucionSchema,response:distribucionResponse,table:'distribucion_programada',action:'EDITAR_TURNO',cambios:{campos:['sectorId','fecha','horaInicio','horaFin','estado'],leer:(s,p)=>s.distribucion.obtener(p.juntaId!,p.registroId!)},work:(s,p,b)=>s.distribucion.editar(p.juntaId!,p.registroId!,b)});
  route({method:'PATCH',url:'/juntas/:juntaId/calendario/:registroId/estado',permission:'catalogos.editar',summary:'Cancelar turno programado sin borrar historial',body:cancelarDistribucionSchema,response:distribucionResponse,table:'distribucion_programada',action:'CANCELAR_TURNO',cambios:{campos:['sectorId','fecha','horaInicio','horaFin','estado'],leer:(s,p)=>s.distribucion.obtener(p.juntaId!,p.registroId!)},work:(s,p)=>s.distribucion.cancelar(p.juntaId!,p.registroId!)});
  route({method:'POST',url:'/juntas/:juntaId/calendario/generar',permission:'catalogos.editar',summary:'Generar turnos con el ciclo DBA (repetición sin duplicados)',body:generarDistribucionSchema,response:z.object({generados:z.number().int().nonnegative()}),table:'distribucion_programada',action:'GENERAR_DISTRIBUCION',work:(s,p,b)=>s.distribucion.generar(p.juntaId!,b.desde,b.hasta)});
  for(const global of [false,true]) {
   const base=global?'/bitacora':'/juntas/:juntaId/bitacora';
   route({method:'GET',url:base,permission:'bitacora.ver',rootOnly:global,summary:global?'Superadmin: bitacora global':'Bitacora de la junta',query:auditQuery,response:auditResponse,table:'bitacora',
    work:(_s,p,_b,q,tx)=>new PostgresBitacoraRepository(tx.connection).listar(global?undefined:p.juntaId,q)});
   route({method:'GET',url:`${base}/resumen`,permission:'bitacora.ver',rootOnly:global,summary:'Resumen de actividad por actor',query:auditQuery,response:auditSummaryResponse,table:'bitacora',
    work:(_s,p,_b,q,tx)=>new PostgresBitacoraRepository(tx.connection).resumen(global?undefined:p.juntaId,q)});
  }
 });
}
