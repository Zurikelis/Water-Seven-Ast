import type { SqlConnection } from '../../security/repository.js';
import { AppError } from '../../errors/app-error.js';
import type { CreateJuntaInput, UpdateJuntaInput } from './juntas.schema.js';
import type { JuntasRepository, JuntaRecord } from './juntas.service.js';
const fields = `junta_id AS id,nombre,direccion,personeria_juridica AS "personeriaJuridica",telefono,correo,
  encode(logo,'base64') AS "logoBase64",estado='activo' AS activa,fecha_creacion::text AS "fechaCreacion"`;
export class PostgresJuntasRepository implements JuntasRepository {
  constructor(private readonly pool:SqlConnection) {}
  async findAll():Promise<JuntaRecord[]> {return (await this.pool.query<JuntaRecord>(`SELECT ${fields} FROM public.juntas ORDER BY nombre,junta_id`)).rows;}
  async findById(id:number):Promise<JuntaRecord|null> {return (await this.pool.query<JuntaRecord>(`SELECT ${fields} FROM public.juntas WHERE junta_id=$1`,[id])).rows[0]??null;}
  async create(data:CreateJuntaInput):Promise<JuntaRecord> {
    return (await this.pool.query<JuntaRecord>(`INSERT INTO public.juntas(nombre,direccion,personeria_juridica,telefono,correo,logo,estado)
      VALUES($1,$2,$3,$4,$5,decode($6,'base64'),$7) RETURNING ${fields}`,
      [data.nombre,data.direccion??null,data.personeriaJuridica??null,data.telefono??null,data.correo||null,data.logoBase64??null,data.activa===false?'inactivo':'activo'])).rows[0]!;
  }
  async update(id:number,data:UpdateJuntaInput):Promise<JuntaRecord> {
    const columns={nombre:'nombre',direccion:'direccion',personeriaJuridica:'personeria_juridica',telefono:'telefono',correo:'correo',logoBase64:'logo',activa:'estado'} as const;
    const entries=Object.entries(data).filter(([,v])=>v!==undefined) as [keyof typeof columns,unknown][];
    if(!entries.length) throw new AppError('BAD_REQUEST','Indique al menos un cambio');
    const rows=(await this.pool.query<JuntaRecord>(`UPDATE public.juntas SET ${entries.map(([k],i)=>`${columns[k]}=${k==='logoBase64'?`decode($${i+2},'base64')`:`$${i+2}`}`).join(',')} WHERE junta_id=$1 RETURNING ${fields}`,
      [id,...entries.map(([k,v])=>k==='activa'?(v?'activo':'inactivo'):k==='correo'?(v||null):v)])).rows;
    if(!rows[0]) throw new AppError('NOT_FOUND','La junta no existe'); return rows[0];
  }
  async setActive(id:number,activa:boolean):Promise<void> { await this.update(id,{activa}); }
}
