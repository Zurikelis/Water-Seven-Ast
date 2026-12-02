import type {SqlConnection} from '../../security/repository.js';
import type {ConfigurarDistribucion,ConfiguracionDistribucion,ConsultaDistribucion,CrearDistribucion,Distribucion} from './distribucion.schema.js';

const fields=`d.distribucion_id AS "distribucionId",d.junta_id AS "juntaId",d.sector_id AS "sectorId",s.nombre AS "sectorNombre",d.fecha::text AS fecha,d.hora_inicio::text AS "horaInicio",d.hora_fin::text AS "horaFin",d.estado,d.observaciones,d.inicio_real::text AS "inicioReal",d.fin_real::text AS "finReal"`;
export class PostgresDistribucionRepository {
 constructor(private readonly connection:SqlConnection){}
 async configuracion(junta:number){
  return (await this.connection.query<ConfiguracionDistribucion>(`SELECT distribucion_ciclo_dias AS "cicloDias",distribucion_horas_turno::text AS "horasTurno",distribucion_fecha_base::text AS "fechaBase",distribucion_hora_inicio::text AS "horaInicio" FROM public.juntas WHERE junta_id=$1`,[junta])).rows[0]!;
 }
 async configurar(junta:number,c:ConfigurarDistribucion){
  await this.connection.query('UPDATE public.juntas SET distribucion_ciclo_dias=$2,distribucion_horas_turno=$3,distribucion_fecha_base=$4,distribucion_hora_inicio=$5 WHERE junta_id=$1',[junta,c.cicloDias,c.horasTurno,c.fechaBase,c.horaInicio]);
  return this.configuracion(junta);
 }
 async sectorActivo(junta:number,sector:number){return (await this.connection.query('SELECT 1 FROM public.sectores WHERE junta_id=$1 AND sector_id=$2 AND estado=\'activo\'',[junta,sector])).rows.length>0;}
 async listar(junta:number,q:ConsultaDistribucion){
  return (await this.connection.query<Distribucion>(`SELECT ${fields} FROM public.distribucion_programada d JOIN public.sectores s ON s.sector_id=d.sector_id AND s.junta_id=d.junta_id WHERE d.junta_id=$1 AND d.fecha BETWEEN $2 AND $3 AND ($4::int IS NULL OR d.sector_id=$4) AND ($5::text IS NULL OR d.estado=$5) ORDER BY d.fecha,d.hora_inicio,d.distribucion_id LIMIT $6 OFFSET $7`,[junta,q.desde,q.hasta,q.sectorId??null,q.estado??null,q.limit,q.offset])).rows;
 }
 async buscar(junta:number,id:number){return (await this.connection.query<Distribucion>(`SELECT ${fields} FROM public.distribucion_programada d JOIN public.sectores s ON s.sector_id=d.sector_id AND s.junta_id=d.junta_id WHERE d.junta_id=$1 AND d.distribucion_id=$2 FOR UPDATE OF d`,[junta,id])).rows[0]??null;}
 async traslape(junta:number,data:CrearDistribucion,id:number|null){
  return (await this.connection.query(`SELECT 1 FROM public.distribucion_programada WHERE junta_id=$1 AND sector_id=$2 AND fecha=$3 AND estado<>'cancelada' AND hora_inicio<$5::time AND hora_fin>$4::time AND ($6::int IS NULL OR distribucion_id<>$6) LIMIT 1`,[junta,data.sectorId,data.fecha,data.horaInicio,data.horaFin,id])).rows.length>0;
 }
 async guardar(junta:number,data:CrearDistribucion,id?:number){
  const values=[junta,data.sectorId,data.fecha,data.horaInicio,data.horaFin,data.observaciones??null];
  const sql=id===undefined?`INSERT INTO public.distribucion_programada(junta_id,sector_id,fecha,hora_inicio,hora_fin,observaciones) VALUES($1,$2,$3,$4,$5,$6) RETURNING distribucion_id AS id`:`UPDATE public.distribucion_programada SET sector_id=$2,fecha=$3,hora_inicio=$4,hora_fin=$5,observaciones=$6 WHERE junta_id=$1 AND distribucion_id=$7 RETURNING distribucion_id AS id`;
  const row=(await this.connection.query<{id:number}>(sql,id===undefined?values:[...values,id])).rows[0]!;
  return (await this.buscar(junta,row.id))!;
 }
 async cancelar(junta:number,id:number){await this.connection.query("UPDATE public.distribucion_programada SET estado='cancelada' WHERE junta_id=$1 AND distribucion_id=$2",[junta,id]);return (await this.buscar(junta,id))!;}
 async capacidad(junta:number){
  return (await this.connection.query<{sectores:number;cabe:boolean}>(`SELECT count(s.sector_id)::int AS sectores,COALESCE(EXTRACT(EPOCH FROM j.distribucion_hora_inicio)+ceil(count(s.sector_id)::numeric/j.distribucion_ciclo_dias)*j.distribucion_horas_turno*3600<86400,false) AS cabe FROM public.juntas j LEFT JOIN public.sectores s ON s.junta_id=j.junta_id AND s.estado='activo' WHERE j.junta_id=$1 GROUP BY j.junta_id`,[junta])).rows[0]!;
 }
 async generar(junta:number,desde:string,hasta:string){return (await this.connection.query<{generados:number}>('SELECT public.sp_distribucion_generar($1,$2::date,$3::date) AS generados',[junta,desde,hasta])).rows[0]!;}
 async traslapesEnRango(junta:number,desde:string,hasta:string){
  return (await this.connection.query(`SELECT 1 FROM public.distribucion_programada a JOIN public.distribucion_programada b ON a.junta_id=b.junta_id AND a.sector_id=b.sector_id AND a.fecha=b.fecha AND a.distribucion_id<b.distribucion_id AND a.hora_inicio<b.hora_fin AND a.hora_fin>b.hora_inicio WHERE a.junta_id=$1 AND a.fecha BETWEEN $2 AND $3 AND a.estado<>'cancelada' AND b.estado<>'cancelada' LIMIT 1`,[junta,desde,hasta])).rows.length>0;
 }
}
