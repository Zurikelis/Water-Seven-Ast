import type { SqlConnection } from '../../security/repository.js';
import type { RegistroInput,RegistroQuery,Solicitud } from './registro.schema.js';
const columns = `s.solicitud_id AS "solicitudId",jsonb_build_object('nombre',s.junta_nombre,'direccion',s.junta_direccion,'telefono',s.junta_telefono,'correo',s.junta_correo) AS junta,
  jsonb_build_object('primerNombre',s.primer_nombre,'segundoNombre',s.segundo_nombre,'primerApellido',s.primer_apellido,'segundoApellido',s.segundo_apellido,'correo',s.correo) AS solicitante,
  s.estado,to_char(s.fecha_solicitud AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "fechaSolicitud",host(s.ip_solicitud) AS "ipSolicitud",s.resuelto_por AS "resueltoPor",
  to_char(s.resuelto_en AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "resueltoEn",s.motivo_rechazo AS "motivoRechazo",s.junta_id AS "juntaId"`;
const filters = `WHERE ($1::text IS NULL OR s.estado=$1) AND ($2::text IS NULL OR position(lower($2) in lower(concat_ws(' ',s.junta_nombre,s.primer_nombre,s.segundo_nombre,s.primer_apellido,s.segundo_apellido,s.correo)))>0)`;
export class RegistroRepository {
  constructor(private readonly connection: SqlConnection) {}
  async lockApprovals() { await this.connection.query("SELECT pg_advisory_xact_lock(hashtext('registro_juntas_aprobacion'))"); }
  async conflicts(solicitud: Solicitud,dni: string) {
    const exists=(await this.connection.query<{ correo: boolean; nombre: boolean; dni: boolean }>(`SELECT
      EXISTS(SELECT 1 FROM public.usuarios WHERE lower(btrim(correo))=lower($1::text)) AS correo,
      EXISTS(SELECT 1 FROM public.juntas WHERE lower(btrim(nombre))=lower($2::text)) AS nombre, EXISTS(SELECT 1 FROM public.usuarios WHERE dni=$3) AS dni`,[solicitud.solicitante.correo,solicitud.junta.nombre,dni])).rows[0]!;
    return exists;
  }
  async createRole(juntaId: number) {
    await this.connection.query("SELECT public.sp_crear_roles_junta($1)",[juntaId]);
    return (await this.connection.query<{ id: number }>("SELECT rol_id AS id FROM public.roles WHERE junta_id=$1 AND codigo=$2",[juntaId,`admin_j${juntaId}`])).rows[0]!.id;
  }
  async createUser(solicitud: Solicitud,juntaId: number,username: string,hash: string,roleId: number,dni: string) {
    const person=solicitud.solicitante;
    const id=(await this.connection.query<{ id: number }>(`INSERT INTO public.usuarios
      (usuario,correo,junta_id,primer_nombre,segundo_nombre,primer_apellido,segundo_apellido,contrasena_hash,debe_cambiar_password,dni)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,true,$9) RETURNING usuario_id AS id`,[username,person.correo,juntaId,person.primerNombre,person.segundoNombre,person.primerApellido,person.segundoApellido,hash,dni])).rows[0]!.id;
    await this.connection.query('INSERT INTO public.usuarios_roles(usuario_id,junta_id,rol_id) VALUES($1,$2,$3)',[id,juntaId,roleId]);
    return id;
  }
  async approve(solicitudId: number,actorId: number,juntaId: number) {
    await this.connection.query("UPDATE public.solicitudes_registro_junta SET estado='aprobada',resuelto_por=$2,resuelto_en=now(),junta_id=$3 WHERE solicitud_id=$1",[solicitudId,actorId,juntaId]);
  }
  async reject(solicitudId: number,actorId: number,motivo: string) {
    await this.connection.query("UPDATE public.solicitudes_registro_junta SET estado='rechazada',resuelto_por=$2,resuelto_en=now(),motivo_rechazo=$3 WHERE solicitud_id=$1",[solicitudId,actorId,motivo]);
  }
  async list(query: RegistroQuery) {
    const values=[query.estado ?? null,query.q ?? null];
    const items=(await this.connection.query<Solicitud>(`SELECT ${columns} FROM public.solicitudes_registro_junta s ${filters} ORDER BY CASE WHEN s.estado='pendiente' THEN 0 ELSE 1 END,s.fecha_solicitud,s.solicitud_id LIMIT $3 OFFSET $4`,[...values,query.limit,query.offset])).rows;
    const total=(await this.connection.query<{ total: number }>(`SELECT count(*)::int AS total FROM public.solicitudes_registro_junta s ${filters}`,values)).rows[0]!.total;
    return { items,total };
  }
  async find(solicitudId: number,lock=false) {
    return (await this.connection.query<Solicitud>(`SELECT ${columns} FROM public.solicitudes_registro_junta s WHERE s.solicitud_id=$1 ${lock ? 'FOR UPDATE OF s' : ''}`,[solicitudId])).rows[0] ?? null;
  }
  async request(data: RegistroInput, ip: string) {
    await this.connection.query(`INSERT INTO public.solicitudes_registro_junta
      (junta_nombre,junta_direccion,junta_telefono,junta_correo,primer_nombre,segundo_nombre,primer_apellido,segundo_apellido,correo,ip_solicitud)
      SELECT $1::text,$2::text,$3::text,$4::text,$5::text,$6::text,$7::text,$8::text,$9::text,$10::inet
      WHERE NOT EXISTS(SELECT 1 FROM public.usuarios WHERE lower(btrim(correo))=lower($9))
        AND NOT EXISTS(SELECT 1 FROM public.juntas WHERE lower(btrim(nombre))=lower($1))
      ON CONFLICT DO NOTHING`,[data.junta.nombre,data.junta.direccion ?? null,data.junta.telefono ?? null,data.junta.correo ?? null,
      data.solicitante.primerNombre,data.solicitante.segundoNombre ?? null,data.solicitante.primerApellido,data.solicitante.segundoApellido ?? null,data.solicitante.correo,ip]);
  }
}
