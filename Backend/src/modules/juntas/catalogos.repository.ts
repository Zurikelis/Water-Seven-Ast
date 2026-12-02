import { randomUUID } from 'node:crypto';
import type { SqlConnection } from '../../security/repository.js';
import { AppError } from '../../errors/app-error.js';
import type { SectorInput,UpdateSectorInput,CalleInput,UpdateCalleInput,TipoTarifaInput,UpdateTipoTarifaInput,TarifaInput,UpdateTarifaInput } from './catalogos.schema.js';
import type { CatalogosRepository,SectorRecord,CalleRecord,TipoTarifaRecord,TarifaRecord } from './catalogos.service.js';
const sectorFields=`sector_id AS "sectorId",junta_id AS "juntaId",nombre,estado='activo' AS activo`;
const calleFields=`c.calle_id AS "calleId",s.junta_id AS "juntaId",c.sector_id AS "sectorId",c.nombre,c.estado='activo' AS activa,s.nombre AS "sectorNombre"`;
const tipoFields=`tipo_tarifa_id AS "tipoTarifaId",junta_id AS "juntaId",codigo,nombre,descripcion,estado='activo' AS activo,requiere_tercera_edad AS "requiereTerceraEdad",requiere_cisterna AS "requiereCisterna"`;
const tarifaFields=`t.tarifa_id AS "tarifaId",tt.junta_id AS "juntaId",t.tipo_tarifa_id AS "tipoTarifaId",t.monto_mensual::text AS "montoMensual",t.vigente_desde::text AS "vigenteDesde",t.vigente_hasta::text AS "vigenteHasta",tt.nombre AS "tipoTarifaNombre",t.estado,to_char(t.cancelada_en AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "canceladaEn",t.motivo_cancelacion AS "motivoCancelacion"`;
export class PostgresCatalogosRepository implements CatalogosRepository {
 constructor(private readonly pool:SqlConnection) {}
 private async patch(table:string,idColumn:string,id:number,junta:number,data:object,mapping:Record<string,string>,scope:string) {
   const entries=Object.entries(data).filter(([k,v])=>v!==undefined && k in mapping);
   if(!entries.length) throw new AppError('BAD_REQUEST','Indique al menos un cambio');
   const result=await this.pool.query(`UPDATE public.${table} SET ${entries.map(([k],i)=>`${mapping[k]}=$${i+3}`).join(',')} WHERE ${idColumn}=$1 AND ${scope} RETURNING ${idColumn}`,
     [id,junta,...entries.map(([k,v])=>k==='activo'||k==='activa'?(v?'activo':'inactivo'):k==='montoMensual'?Number(v).toFixed(2):v)]);
   if(!result.rows[0]) throw new AppError('NOT_FOUND','El registro no existe en esta junta');
 }
 async listarSectores(junta:number):Promise<SectorRecord[]> {return (await this.pool.query<SectorRecord>(`SELECT ${sectorFields} FROM public.sectores WHERE junta_id=$1 ORDER BY nombre,sector_id`,[junta])).rows;}
 async findSectorById(junta:number,id:number):Promise<SectorRecord|null> {return (await this.pool.query<SectorRecord>(`SELECT ${sectorFields} FROM public.sectores WHERE junta_id=$1 AND sector_id=$2`,[junta,id])).rows[0]??null;}
 async crearSector(junta:number,d:SectorInput):Promise<SectorRecord> {return (await this.pool.query<SectorRecord>(`INSERT INTO public.sectores(junta_id,nombre,estado) VALUES($1,$2,$3) RETURNING ${sectorFields}`,[junta,d.nombre,d.activo===false?'inactivo':'activo'])).rows[0]!;}
 async actualizarSector(junta:number,id:number,d:UpdateSectorInput):Promise<SectorRecord> {await this.patch('sectores','sector_id',id,junta,d,{nombre:'nombre',activo:'estado'},'junta_id=$2');return (await this.findSectorById(junta,id))!;}
 async cambiarEstadoSector(junta:number,id:number,activo:boolean):Promise<void> {await this.actualizarSector(junta,id,{activo});}
 async listarCalles(junta:number,sector?:number):Promise<CalleRecord[]> {return (await this.pool.query<CalleRecord>(`SELECT ${calleFields} FROM public.calles c JOIN public.sectores s USING(sector_id) WHERE s.junta_id=$1 ${sector===undefined?'':'AND c.sector_id=$2'} ORDER BY c.nombre,c.calle_id`,sector===undefined?[junta]:[junta,sector])).rows;}
 async findCalleById(junta:number,id:number):Promise<CalleRecord|null> {return (await this.pool.query<CalleRecord>(`SELECT ${calleFields} FROM public.calles c JOIN public.sectores s USING(sector_id) WHERE s.junta_id=$1 AND c.calle_id=$2`,[junta,id])).rows[0]??null;}
 async crearCalle(junta:number,d:CalleInput):Promise<CalleRecord> {
   const row=(await this.pool.query<{id:number}>(`INSERT INTO public.calles(sector_id,nombre,estado) SELECT sector_id,$3,$4 FROM public.sectores WHERE junta_id=$1 AND sector_id=$2 RETURNING calle_id AS id`,[junta,d.sectorId,d.nombre,d.activa===false?'inactivo':'activo'])).rows[0];
   if(!row) throw new AppError('NOT_FOUND','El sector no existe en esta junta');return (await this.findCalleById(junta,row.id))!;
 }
 async actualizarCalle(junta:number,id:number,d:UpdateCalleInput):Promise<CalleRecord> {
   if(d.sectorId!==undefined && !await this.findSectorById(junta,d.sectorId)) throw new AppError('NOT_FOUND','El sector no existe en esta junta');
   await this.patch('calles','calle_id',id,junta,d,{nombre:'nombre',activa:'estado',sectorId:'sector_id'},'EXISTS(SELECT 1 FROM public.sectores s WHERE s.sector_id=calles.sector_id AND s.junta_id=$2)');return (await this.findCalleById(junta,id))!;
 }
 async cambiarEstadoCalle(junta:number,id:number,activa:boolean):Promise<void> {await this.actualizarCalle(junta,id,{activa});}
 async listarTiposTarifa(junta:number):Promise<TipoTarifaRecord[]> {return (await this.pool.query<TipoTarifaRecord>(`SELECT ${tipoFields} FROM public.tipos_tarifa WHERE junta_id=$1 ORDER BY nombre,tipo_tarifa_id`,[junta])).rows;}
 async findTipoTarifaById(junta:number,id:number):Promise<TipoTarifaRecord|null> {return (await this.pool.query<TipoTarifaRecord>(`SELECT ${tipoFields} FROM public.tipos_tarifa WHERE junta_id=$1 AND tipo_tarifa_id=$2`,[junta,id])).rows[0]??null;}
 async crearTipoTarifa(junta:number,d:TipoTarifaInput):Promise<TipoTarifaRecord> {return (await this.pool.query<TipoTarifaRecord>(`INSERT INTO public.tipos_tarifa(junta_id,codigo,nombre,descripcion,estado,requiere_tercera_edad,requiere_cisterna) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING ${tipoFields}`,[junta,d.codigo??`TT_${randomUUID().replaceAll('-','').slice(0,20)}`,d.nombre,d.descripcion??null,d.activo===false?'inactivo':'activo',d.requiereTerceraEdad??false,d.requiereCisterna??false])).rows[0]!;}
 async actualizarTipoTarifa(junta:number,id:number,d:UpdateTipoTarifaInput):Promise<TipoTarifaRecord> {await this.patch('tipos_tarifa','tipo_tarifa_id',id,junta,d,{codigo:'codigo',nombre:'nombre',descripcion:'descripcion',activo:'estado',requiereTerceraEdad:'requiere_tercera_edad',requiereCisterna:'requiere_cisterna'},'junta_id=$2');return (await this.findTipoTarifaById(junta,id))!;}
 async cambiarEstadoTipoTarifa(junta:number,id:number,activo:boolean):Promise<void> {await this.actualizarTipoTarifa(junta,id,{activo});}
 private async selectTarifas(junta:number,id?:number,tipo?:number):Promise<TarifaRecord[]> {
   const clauses=['tt.junta_id=$1'];const values:unknown[]=[junta];
   if(id!==undefined){values.push(id);clauses.push(`t.tarifa_id=$${values.length}`);}
   if(tipo!==undefined){values.push(tipo);clauses.push(`t.tipo_tarifa_id=$${values.length}`);}
   const rows=(await this.pool.query<Omit<TarifaRecord,'montoMensual'>&{montoMensual:string}>(`SELECT ${tarifaFields} FROM public.tarifas t JOIN public.tipos_tarifa tt USING(tipo_tarifa_id) WHERE ${clauses.join(' AND ')} ORDER BY t.vigente_desde,t.tarifa_id`,values)).rows;
   return rows.map(row=>({...row,montoMensual:Number(row.montoMensual)}));
 }
 async listarTarifas(junta:number,tipo?:number):Promise<TarifaRecord[]> {return this.selectTarifas(junta,undefined,tipo);}
 async findTarifaById(junta:number,id:number):Promise<TarifaRecord|null> {return (await this.selectTarifas(junta,id))[0]??null;}
 async crearTarifa(junta:number,d:TarifaInput):Promise<TarifaRecord> {
   const row=(await this.pool.query<{id:number}>(`INSERT INTO public.tarifas(tipo_tarifa_id,monto_mensual,vigente_desde,vigente_hasta) SELECT tipo_tarifa_id,$3,$4,$5 FROM public.tipos_tarifa WHERE junta_id=$1 AND tipo_tarifa_id=$2 RETURNING tarifa_id AS id`,[junta,d.tipoTarifaId,d.montoMensual.toFixed(2),d.vigenteDesde,d.vigenteHasta??null])).rows[0];
   if(!row) throw new AppError('NOT_FOUND','El tipo de tarifa no existe en esta junta'); return (await this.findTarifaById(junta,row.id))!;
 }
 async actualizarTarifa(junta:number,id:number,d:UpdateTarifaInput):Promise<TarifaRecord> {
   if(d.tipoTarifaId!==undefined && !await this.findTipoTarifaById(junta,d.tipoTarifaId)) throw new AppError('NOT_FOUND','El tipo de tarifa no existe en esta junta');
   await this.patch('tarifas','tarifa_id',id,junta,d,{tipoTarifaId:'tipo_tarifa_id',montoMensual:'monto_mensual',vigenteDesde:'vigente_desde',vigenteHasta:'vigente_hasta'},'EXISTS(SELECT 1 FROM public.tipos_tarifa tt WHERE tt.tipo_tarifa_id=tarifas.tipo_tarifa_id AND tt.junta_id=$2)');return (await this.findTarifaById(junta,id))!;
 }
}
