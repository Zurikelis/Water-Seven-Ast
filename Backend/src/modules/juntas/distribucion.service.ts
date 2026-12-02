import {AppError} from '../../errors/app-error.js';
import type {PostgresDistribucionRepository} from './distribucion.repository.js';
import type {ConfigurarDistribucion,ConsultaDistribucion,CrearDistribucion,EditarDistribucion} from './distribucion.schema.js';

export class DistribucionService {
 constructor(private readonly repository:PostgresDistribucionRepository){}
 configuracion(junta:number){return this.repository.configuracion(junta);}
 configurar(junta:number,data:ConfigurarDistribucion){return this.repository.configurar(junta,data);}
 listar(junta:number,q:ConsultaDistribucion){return this.repository.listar(junta,q);}
 obtener(junta:number,id:number){return this.repository.buscar(junta,id);}
 private async programada(junta:number,id:number){
  const row=await this.repository.buscar(junta,id);
  if(!row)throw new AppError('NOT_FOUND','El turno no existe en esta junta');
  if(row.estado!=='programada')throw new AppError('CONFLICT','Solo se pueden modificar o cancelar turnos programados');
  return row;
 }
 private async validar(junta:number,data:CrearDistribucion,id:number|null,validarSector:boolean){
  if(validarSector && !await this.repository.sectorActivo(junta,data.sectorId))throw new AppError('NOT_FOUND','El sector activo no existe en esta junta');
  if(data.horaFin<=data.horaInicio)throw new AppError('BAD_REQUEST','La hora final debe ser posterior al inicio');
  if(await this.repository.traslape(junta,data,id))throw new AppError('CONFLICT','El horario se superpone con otro turno del sector');
 }
 async crear(junta:number,data:CrearDistribucion){await this.validar(junta,data,null,true);return this.repository.guardar(junta,data);}
 async editar(junta:number,id:number,data:EditarDistribucion){
  const row=await this.programada(junta,id);
  const merged={sectorId:data.sectorId??row.sectorId,fecha:data.fecha??row.fecha,horaInicio:data.horaInicio??row.horaInicio,horaFin:data.horaFin??row.horaFin,observaciones:data.observaciones===undefined?row.observaciones:data.observaciones};
  await this.validar(junta,merged,id,data.sectorId!==undefined && data.sectorId!==row.sectorId);
  return this.repository.guardar(junta,merged,id);
 }
 async cancelar(junta:number,id:number){await this.programada(junta,id);return this.repository.cancelar(junta,id);}
 async generar(junta:number,desde:string,hasta:string){
  const config=await this.configuracion(junta);
  if(config.cicloDias===null||config.horasTurno===null||config.fechaBase===null)throw new AppError('BAD_REQUEST','Configurá el ciclo, duración y fecha base antes de generar turnos');
  const capacity=await this.repository.capacidad(junta);
  if(capacity.sectores===0)throw new AppError('BAD_REQUEST','La junta no tiene sectores activos');
  if(!capacity.cabe)throw new AppError('BAD_REQUEST','Los turnos deben terminar antes de medianoche; ajustá ciclo, duración u hora inicial');
  const result=await this.repository.generar(junta,desde,hasta);
  if(await this.repository.traslapesEnRango(junta,desde,hasta))throw new AppError('CONFLICT','La generación se superpone con turnos existentes; revisá el calendario antes de cambiar el ciclo');
  return result;
 }
}
