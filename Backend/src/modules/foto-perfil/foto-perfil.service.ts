import { randomUUID } from 'node:crypto';
import { AppError } from '../../errors/app-error.js';
import type { Identity,SecurityTx,User } from '../../security/repository.js';
import type { SecurityService } from '../../security/service.js';
import { tipoPorFirma,type TipoFoto } from '../servicio/foto.js';
import type { AlmacenamientoFotos } from './almacenamiento.js';
type Foto={bucket:string;clave:string;actualizadaEn:string};
const sqlFailure=(error:unknown):never=>{if(error instanceof AppError)throw error;throw new AppError('INTERNAL_ERROR','No se pudo guardar la foto de perfil');};
const unavailable=()=>new AppError('ALMACENAMIENTO_NO_DISPONIBLE','El almacenamiento no está disponible');
export class FotoPerfilService {
  constructor(private readonly security:SecurityService,private readonly storage:AlmacenamientoFotos|undefined,private readonly log:(message:string)=>void) {}
  private configured():AlmacenamientoFotos {
    if(!this.storage)throw new AppError('ALMACENAMIENTO_NO_CONFIGURADO','El almacenamiento de fotos no está configurado');
    return this.storage;
  }
  private async scope(tx:SecurityTx,actor:User,target:number|undefined,remove=false) {
    const id=target??actor.id;
    const row=(await tx.connection.query<{juntaId:number}>('SELECT junta_id AS "juntaId" FROM public.usuarios WHERE usuario_id=$1',[id])).rows[0];
    if(!row)throw new AppError('NOT_FOUND','Foto no encontrada');
    if(target!==undefined) {
      if(remove && !actor.superadmin)throw new AppError('FORBIDDEN','Solo el superadministrador puede quitar una foto ajena');
      if(!actor.superadmin && actor.juntaId!==row.juntaId)throw new AppError('NOT_FOUND','Foto no encontrada');
      await tx.authorize(actor,row.juntaId,'usuarios.ver');
    }
    return {id,juntaId:row.juntaId};
  }
  private async find(tx:SecurityTx,id:number) {
    return (await tx.connection.query<Foto>(`SELECT bucket,clave,to_char(actualizada_en AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "actualizadaEn"
      FROM public.usuarios_fotos WHERE usuario_id=$1`,[id])).rows[0]??null;
  }
  private async cleanup(foto:{clave:string;bucket:string}) {
    try {await this.configured().borrar(foto.clave,foto.bucket);} catch {this.log('No se pudo eliminar un objeto de foto de perfil');}
  }
  private async signed(foto:{clave:string;bucket:string}) {
    const expiraEn=new Date(Date.now()+300000).toISOString();
    try {return {url:await this.configured().urlFirmada(foto.clave,300,foto.bucket),expiraEn};}
    catch(error){if(error instanceof AppError)throw error;throw unavailable();}
  }
  async get(identity:Identity,target?:number) {
    const foto=await this.security.withActor(identity,async(tx,actor)=>{
      const {id}=await this.scope(tx,actor,target);this.configured();
      const foto=await this.find(tx,id);if(!foto)throw new AppError('NOT_FOUND','Foto no encontrada');return foto;
    }).catch(sqlFailure);
    return this.signed(foto);
  }
  async put(identity:Identity,bytes:Buffer,declared:string) {
    // Autorizar antes de cualquier efecto en almacenamiento y volver a comprobar al confirmar.
    const id=await this.security.withActor(identity,async(tx,actor)=>{await this.scope(tx,actor,undefined);this.configured();return actor.id;}).catch(sqlFailure);
    const tipo=tipoPorFirma(bytes);
    if(!bytes.length || !tipo || tipo!==declared)throw new AppError('BAD_REQUEST','La firma de la foto no es válida');
    const storage=this.configured();
    const extension:Record<TipoFoto,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
    const nuevo={bucket:storage.bucket??'fotos-perfil',clave:`usuarios/${id}/${randomUUID()}.${extension[tipo]}`};
    let signed:{url:string;expiraEn:string};
    try {await storage.subir(nuevo.clave,bytes,tipo);signed=await this.signed(nuevo);}
    catch(error){await this.cleanup(nuevo);if(error instanceof AppError)throw error;throw unavailable();}
    let result:{old:Foto|null;actualizadaEn:string};
    try {
      result=await this.security.withActor(identity,async(tx,actor)=>{
        await this.scope(tx,actor,undefined);
        await tx.connection.query("SELECT pg_advisory_xact_lock(hashtext('foto_perfil'),$1)",[id]);
        const old=await this.find(tx,id);
        await tx.connection.query(`INSERT INTO public.usuarios_fotos(usuario_id,bucket,clave,tipo,tamano_bytes) VALUES($1,$2,$3,$4,$5)
          ON CONFLICT(usuario_id) DO UPDATE SET bucket=EXCLUDED.bucket,clave=EXCLUDED.clave,tipo=EXCLUDED.tipo,tamano_bytes=EXCLUDED.tamano_bytes,actualizada_en=now()`,[id,nuevo.bucket,nuevo.clave,tipo,bytes.length]);
        await tx.audit(actor.id,actor.juntaId,'FOTO_PERFIL_ACTUALIZAR','usuarios_fotos',id,{fields:['foto']},'foto_perfil');
        return {old,actualizadaEn:(await this.find(tx,id))!.actualizadaEn};
      });
    } catch(error){await this.cleanup(nuevo);return sqlFailure(error);}
    if(result.old)await this.cleanup(result.old);
    return {...signed,actualizadaEn:result.actualizadaEn};
  }
  async remove(identity:Identity,target?:number) {
    const old=await this.security.withActor(identity,async(tx,actor)=>{
      const {id,juntaId}=await this.scope(tx,actor,target,true);this.configured();
      await tx.connection.query("SELECT pg_advisory_xact_lock(hashtext('foto_perfil'),$1)",[id]);
      const old=await this.find(tx,id);
      if(old){await tx.connection.query('DELETE FROM public.usuarios_fotos WHERE usuario_id=$1',[id]);
        await tx.audit(actor.id,juntaId,'FOTO_PERFIL_ELIMINAR','usuarios_fotos',id,{fields:['foto']},'foto_perfil');}
      return old;
    }).catch(sqlFailure);
    if(old)await this.cleanup(old);
  }
}
