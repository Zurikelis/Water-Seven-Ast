import type { SqlConnection } from '../../security/repository.js';
import type { Abonado, AbonadoConexion, AbonadoQuery, CreateAbonado, UpdateAbonado } from './abonados.schema.js';
import { setClause } from './operacion.sql.js';
import { maskDni } from '../../security/dni.js';

/** El DNI sale de SQL completo y se enmascara aquí con la máscara única; sin DNI sigue siendo null. */
const masked = <T extends { dni: string | null }>(row: T): T => ({ ...row, dni: row.dni === null ? null : maskDni(row.dni) });

const columns = `a.abonado_id AS "abonadoId",a.junta_id AS "juntaId",a.tipo_tarifa_id AS "tipoTarifaId",a.dni,a.telefono,a.correo,a.estado,
  a.fecha_registro::text AS "fechaRegistro",a.primer_nombre AS "primerNombre",a.segundo_nombre AS "segundoNombre",
  a.primer_apellido AS "primerApellido",a.segundo_apellido AS "segundoApellido",a.fecha_nacimiento::text AS "fechaNacimiento",
  concat_ws(' ',a.primer_nombre,a.segundo_nombre,a.primer_apellido,a.segundo_apellido) AS "nombreCompleto",
  public.fn_abonado_es_tercera_edad(a.abonado_id) AS "terceraEdad"`;
const updatable = { primerNombre: 'primer_nombre', segundoNombre: 'segundo_nombre', primerApellido: 'primer_apellido',
  segundoApellido: 'segundo_apellido', dni: 'dni', telefono: 'telefono', correo: 'correo',
  fechaNacimiento: 'fecha_nacimiento', tipoTarifaId: 'tipo_tarifa_id' };

const filters = `WHERE a.junta_id=$1 AND ($2::text IS NULL OR a.estado=$2)
        AND ($3::text IS NULL OR a.dni=$3 OR position(lower($3) in lower(concat_ws(' ',a.primer_nombre,a.segundo_nombre,a.primer_apellido,a.segundo_apellido)))>0)`;

export class PostgresAbonadosRepository {
  constructor(private readonly connection: SqlConnection) {}
  async list(juntaId: number, q: AbonadoQuery) {
    const values = [juntaId, q.estado ?? null, q.search ?? null];
    const items = (await this.connection.query<Abonado & { conexiones: number }>(`SELECT ${columns},
      (SELECT count(*)::int FROM public.conexiones c
        WHERE c.junta_id=a.junta_id AND c.abonado_id=a.abonado_id AND c.estado<>'cancelada') AS conexiones
      FROM public.abonados a ${filters}
      ORDER BY a.fecha_registro DESC,a.abonado_id DESC LIMIT $4 OFFSET $5`, [...values,q.limit,q.offset])).rows;
    const total = (await this.connection.query<{ total: number }>(`SELECT count(*)::int AS total FROM public.abonados a ${filters}`, values)).rows[0]!.total;
    return { items: items.map(masked), total };
  }
  async find(juntaId: number, id: number, lock = false) {
    const row = (await this.connection.query<Abonado>(`SELECT ${columns} FROM public.abonados a WHERE a.junta_id=$1 AND a.abonado_id=$2 ${lock ? 'FOR UPDATE OF a' : ''}`, [juntaId, id])).rows[0];
    return row ? masked(row) : null;
  }
  async conexionesDe(juntaId: number, abonadoId: number) {
    return (await this.connection.query<AbonadoConexion>(`SELECT conexion_id AS "conexionId",codigo,direccion,estado FROM public.conexiones
      WHERE junta_id=$1 AND abonado_id=$2 ORDER BY conexion_id`, [juntaId, abonadoId])).rows;
  }
  async conexionesVivas(juntaId: number, abonadoId: number) {
    return (await this.connection.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.conexiones
      WHERE junta_id=$1 AND abonado_id=$2 AND estado IN ('solicitada','activa','suspendida')`, [juntaId, abonadoId])).rows[0]!.n;
  }
  async tipoTarifaActivo(juntaId: number, tipoTarifaId: number) {
    return (await this.connection.query("SELECT 1 FROM public.tipos_tarifa WHERE junta_id=$1 AND tipo_tarifa_id=$2 AND estado='activo'", [juntaId, tipoTarifaId])).rows.length > 0;
  }
  async insert(juntaId: number, d: CreateAbonado) {
    return (await this.connection.query<{ id: number }>(`INSERT INTO public.abonados(junta_id,tipo_tarifa_id,dni,telefono,correo,primer_nombre,segundo_nombre,primer_apellido,segundo_apellido,fecha_nacimiento)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING abonado_id AS id`,
      [juntaId, d.tipoTarifaId, d.dni ?? null, d.telefono ?? null, d.correo ? d.correo.toLowerCase() : null, d.primerNombre,
        d.segundoNombre ?? null, d.primerApellido, d.segundoApellido ?? null, d.fechaNacimiento ?? null])).rows[0]!.id;
  }
  async update(juntaId: number, id: number, d: UpdateAbonado) {
    const patch = { ...d, ...(d.correo ? { correo: d.correo.toLowerCase() } : {}) };
    const set = setClause(updatable, patch, 3);
    await this.connection.query(`UPDATE public.abonados SET ${set.sql} WHERE junta_id=$1 AND abonado_id=$2`, [juntaId, id, ...set.values]);
  }
  async setEstado(juntaId: number, id: number, estado: 'activo' | 'inactivo') {
    await this.connection.query('UPDATE public.abonados SET estado=$3 WHERE junta_id=$1 AND abonado_id=$2', [juntaId, id, estado]);
  }
}
