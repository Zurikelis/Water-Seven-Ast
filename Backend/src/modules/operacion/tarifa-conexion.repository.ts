import type { SqlConnection } from '../../security/repository.js';
import type { TarifaConexionQuery } from './tarifa-conexion.schema.js';
const columns = `v.conexion_id AS "conexionId",v.codigo,v.abonado_id AS "abonadoId",v.abonado,v.fecha_nacimiento::text AS "fechaNacimiento",v.edad,
  v.es_tercera_edad AS "esTerceraEdad",v.tiene_cisterna AS "tieneCisterna",v.tiene_excepcion AS "tieneExcepcion",v.tipo_tarifa_id AS "tipoTarifaId",v.tarifa,v.monto_vigente::text AS "montoVigente"`;
const from = `FROM public.vw_conexiones_tarifa v JOIN public.conexiones co ON co.conexion_id=v.conexion_id AND co.junta_id=v.junta_id`;
const filters = `WHERE v.junta_id=$1 AND ($2::int IS NULL OR co.sector_id=$2) AND ($3::int IS NULL OR v.tipo_tarifa_id=$3)
  AND ($4::boolean IS NULL OR v.tiene_excepcion=$4) AND ($5::boolean IS NULL OR v.es_tercera_edad=$5) AND ($6::boolean IS NULL OR v.tiene_cisterna=$6)
  AND ($7::text IS NULL OR position(lower($7) in lower(v.codigo||' '||v.abonado))>0)`;
export class TarifaConexionRepository {
  constructor(private readonly connection: SqlConnection) {}
  async lock(juntaId: number, conexionId: number) {
    return (await this.connection.query<{ estado: string; tipoTarifaId: number | null }>('SELECT estado,tipo_tarifa_id AS "tipoTarifaId" FROM public.conexiones WHERE junta_id=$1 AND conexion_id=$2 FOR UPDATE',[juntaId,conexionId])).rows[0] ?? null;
  }
  async tipo(juntaId: number, tipoTarifaId: number) {
    return (await this.connection.query<{ estado: string }>('SELECT estado FROM public.tipos_tarifa WHERE junta_id=$1 AND tipo_tarifa_id=$2 FOR SHARE',[juntaId,tipoTarifaId])).rows[0] ?? null;
  }
  async update(juntaId: number, conexionId: number, tipoTarifaId: number | null) {
    await this.connection.query('UPDATE public.conexiones SET tipo_tarifa_id=$3 WHERE junta_id=$1 AND conexion_id=$2',[juntaId,conexionId,tipoTarifaId]);
  }
  async detail(juntaId: number, conexionId: number) {
    return (await this.connection.query(`SELECT ${columns},t.nombre AS "tipoTarifaNombre",t.requiere_tercera_edad AS "requiereTerceraEdad",t.requiere_cisterna AS "requiereCisterna",
      tf.vigente_desde::text AS "vigenteDesde",tf.vigente_hasta::text AS "vigenteHasta",CASE WHEN v.tiene_excepcion THEN 'excepcion' ELSE 'abonado' END AS origen,j.edad_tercera_edad AS "edadTerceraEdadJunta",
      se.tipo_tarifa_id AS "sinExcepcionTipoId",se.codigo AS "sinExcepcionTarifa",se.nombre AS "sinExcepcionNombre",sf.monto_mensual::text AS "sinExcepcionMonto"
      ${from} JOIN public.juntas j ON j.junta_id=v.junta_id LEFT JOIN public.tipos_tarifa t ON t.tipo_tarifa_id=v.tipo_tarifa_id
      LEFT JOIN public.tarifas tf ON tf.tipo_tarifa_id=t.tipo_tarifa_id AND tf.estado='activa' AND public.fn_hoy()>=tf.vigente_desde AND (tf.vigente_hasta IS NULL OR public.fn_hoy()<=tf.vigente_hasta)
      LEFT JOIN public.tipos_tarifa se ON se.tipo_tarifa_id=public.fn_tipo_tarifa_para(v.junta_id,v.es_tercera_edad,v.tiene_cisterna)
      LEFT JOIN public.tarifas sf ON sf.tipo_tarifa_id=se.tipo_tarifa_id AND sf.estado='activa' AND public.fn_hoy()>=sf.vigente_desde AND (sf.vigente_hasta IS NULL OR public.fn_hoy()<=sf.vigente_hasta)
      WHERE v.junta_id=$1 AND v.conexion_id=$2`,[juntaId,conexionId])).rows[0] ?? null;
  }
  async list(juntaId: number, q: TarifaConexionQuery) {
    const values = [juntaId,q.sectorId ?? null,q.tipoTarifaId ?? null,q.excepcion ?? null,q.terceraEdad ?? null,q.cisterna ?? null,q.q ?? null];
    const items = (await this.connection.query(`SELECT ${columns} ${from} ${filters} ORDER BY v.codigo,v.conexion_id LIMIT $8 OFFSET $9`, [...values,q.limit,q.offset])).rows;
    const total = (await this.connection.query<{ total: number }>(`SELECT count(*)::int AS total ${from} ${filters}`,values)).rows[0]!.total;
    const summary = (await this.connection.query(`SELECT count(*)::int AS conexiones,count(*) FILTER (WHERE v.tiene_excepcion)::int AS "conExcepcion",
      count(*) FILTER (WHERE v.es_tercera_edad)::int AS "terceraEdad",count(*) FILTER (WHERE v.tiene_cisterna)::int AS "conCisterna",
      coalesce(sum(v.monto_vigente),0)::numeric(14,2)::text AS "proyeccionMensual" ${from} WHERE v.junta_id=$1 AND co.estado='activa'`,[juntaId])).rows[0]!;
    const porTarifa = (await this.connection.query(`SELECT coalesce(v.tarifa,'Sin tarifa') AS tarifa,count(*)::int AS conexiones,v.monto_vigente::text AS "montoMensual",
      coalesce(sum(v.monto_vigente),0)::numeric(14,2)::text AS "montoTotal" ${from} WHERE v.junta_id=$1 AND co.estado='activa' GROUP BY v.tarifa,v.monto_vigente ORDER BY v.tarifa NULLS LAST`,[juntaId])).rows;
    return { items,total,resumen: { ...summary,porTarifa } };
  }
}
