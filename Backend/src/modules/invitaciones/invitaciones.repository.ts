import type { SqlConnection } from '../../security/repository.js';
import type { AcceptanceInput, InvitationInput, InvitationItem, InvitationQuery } from './invitaciones.schema.js';
const time = (col: string) => `to_char(${col} AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
const columns = `v.invitacion_id::int AS "invitacionId",v.correo AS email,v.roles_ids AS "roleIds",v.estado,v.mensaje,
  ${time('v.creada_en')} AS "creadaEn",${time('v.expira_en')} AS "expiraEn",${time('v.aceptada_en')} AS "aceptadaEn",
  ${time('v.revocada_en')} AS "revocadaEn",${time('v.ultimo_envio_en')} AS "ultimoEnvioEn",v.envios,v.usuario_id AS "usuarioId",
  jsonb_build_object('usuarioId',u.usuario_id,'nombre',concat_ws(' ',u.primer_nombre,u.segundo_nombre,u.primer_apellido,u.segundo_apellido)) AS "invitadaPor"`;
const source = 'FROM public.vw_invitaciones v JOIN public.usuarios u ON u.usuario_id=v.creada_por';
export class InvitacionesRepository {
  constructor(readonly connection: SqlConnection) {}
  async list(junta: number, q: InvitationQuery) {
    const filter = `WHERE v.junta_id=$1 AND ($2::text IS NULL OR v.estado=$2) AND ($3::text IS NULL OR position(lower($3) in lower(v.correo))>0)`;
    const args = [junta,q.estado??null,q.q??null];
    const items = (await this.connection.query<InvitationItem>(`SELECT ${columns} ${source} ${filter} ORDER BY v.creada_en DESC,v.invitacion_id DESC LIMIT $4 OFFSET $5`, [...args,q.limit,q.offset])).rows;
    const total = (await this.connection.query<{ total: number }>(`SELECT count(*)::int AS total ${source} ${filter}`,args)).rows[0]!.total;
    const resumen = (await this.connection.query(`SELECT count(*)::int AS total,count(*) FILTER(WHERE estado='pendiente')::int AS pendientes,
      count(*) FILTER(WHERE estado='aceptada')::int AS aceptadas,count(*) FILTER(WHERE estado='revocada')::int AS revocadas,count(*) FILTER(WHERE estado='vencida')::int AS vencidas
      FROM public.vw_invitaciones WHERE junta_id=$1`,[junta])).rows[0]!;
    return { items,total,resumen };
  }
  async item(junta: number,id: number,lock=false) {
    if (lock) await this.connection.query('SELECT 1 FROM public.invitaciones WHERE junta_id=$1 AND invitacion_id=$2 FOR UPDATE',[junta,id]);
    return (await this.connection.query<InvitationItem>(`SELECT ${columns} ${source} WHERE v.junta_id=$1 AND v.invitacion_id=$2`,[junta,id])).rows[0]??null;
  }
  async pending(junta: number,email: string) {
    await this.connection.query("SELECT pg_advisory_xact_lock(hashtext('invitacion_junta_'||$1::text),hashtext($2))",[junta,email]);
    return (await this.connection.query<{ id: number; estado: string }>("SELECT invitacion_id::int AS id,estado FROM public.vw_invitaciones WHERE junta_id=$1 AND correo=$2 AND estado IN ('pendiente','vencida')",[junta,email])).rows[0];
  }
  async correoExiste(email: string) { return (await this.connection.query('SELECT 1 FROM public.usuarios WHERE lower(btrim(correo))=$1',[email])).rows.length>0; }
  async create(junta: number,actor: number,d: InvitationInput,hash: string) {
    const id=(await this.connection.query<{ id: number }>(`INSERT INTO public.invitaciones(junta_id,correo,token_hash,mensaje,creada_por,expira_en)
      VALUES($1,$2,$3,$4,$5,now()+make_interval(days=>$6)) RETURNING invitacion_id::int AS id`,[junta,d.email,hash,d.mensaje??null,actor,d.diasVigencia])).rows[0]!.id;
    for(const role of d.roleIds) await this.connection.query('INSERT INTO public.invitaciones_roles(invitacion_id,junta_id,rol_id) VALUES($1,$2,$3)',[id,junta,role]);
    return (await this.item(junta,id))!;
  }
  async revoke(junta: number,id: number,actor: number) { await this.connection.query("UPDATE public.invitaciones SET estado='revocada',revocada_en=now(),revocada_por=$3 WHERE junta_id=$1 AND invitacion_id=$2",[junta,id,actor]); }
  async rotate(junta: number,id: number,hash: string) {
    const ready=(await this.connection.query<{ ready: boolean }>('SELECT ultimo_envio_en<=now()-interval \'60 seconds\' AS ready FROM public.invitaciones WHERE junta_id=$1 AND invitacion_id=$2',[junta,id])).rows[0]!.ready;
    if(!ready) return false;
    await this.connection.query(`UPDATE public.invitaciones SET token_hash=$3,envios=envios+1,
      expira_en=now()+greatest(interval '1 day',least(interval '30 days',expira_en-ultimo_envio_en)),ultimo_envio_en=now() WHERE junta_id=$1 AND invitacion_id=$2`,[junta,id,hash]);
    return true;
  }
  async publicInfo(hash: string) {
    return (await this.connection.query<{ id: number; juntaId: number; email: string; juntaNombre: string; roles: string[]; expiraEn: string }>(`
      SELECT v.invitacion_id::int AS id,v.junta_id AS "juntaId",v.correo AS email,j.nombre AS "juntaNombre",${time('v.expira_en')} AS "expiraEn",
      ARRAY(SELECT r.nombre FROM public.roles r WHERE r.rol_id=ANY(v.roles_ids) ORDER BY r.rol_id) AS roles
      FROM public.vw_invitaciones v JOIN public.invitaciones i USING(invitacion_id) JOIN public.juntas j ON j.junta_id=v.junta_id
      WHERE i.token_hash=$1 AND v.estado='pendiente' AND j.estado='activo'`,[hash])).rows[0]??null;
  }
  async accept(hash: string,d: AcceptanceInput,passwordHash: string) {
    return (await this.connection.query<{ id: number }>('SELECT public.sp_invitacion_aceptar($1,$2,$3,$4,$5,$6,$7,$8) AS id',
      [hash,d.username,d.dni,d.firstName,d.lastName,passwordHash,d.middleName??null,d.secondLastName??null])).rows[0]!.id;
  }
}
