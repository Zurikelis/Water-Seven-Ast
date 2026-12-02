import type { SecurityTx } from '../../security/repository.js';
import type { BigIntTexto, SaldoReal } from './conciliaciones.schema.js';

export type ArgsGenerarConciliacion = {
  juntaId: number;
  usuarioId: number;
  desde: string;
  hasta: string;
  cuentaId: number | null;
  banco: string | null;
  saldosReales: SaldoReal[];
  reemplazaId: BigIntTexto | null;
  claveIdempotencia: string;
};
export type ResultadoGenerarConciliacion = { conciliacionId: BigIntTexto; repetida: boolean };

// Firma 028 (documento del DBA): la función es la autoridad del negocio; aquí solo se llama.
const SQL_GENERAR = `SELECT conciliacion_id_generada::text AS "conciliacionId", repetida
  FROM public.fn_generar_conciliacion($1::integer, $2::integer, $3::date, $4::date, $5::integer, $6::varchar, $7::jsonb, $8::bigint, $9::uuid)`;

export async function generarConciliacionSql(tx: SecurityTx, args: ArgsGenerarConciliacion): Promise<ResultadoGenerarConciliacion> {
  // Montos tal como llegan (texto con 2 decimales); nunca pasan por Number.
  const saldos = JSON.stringify(args.saldosReales.map((s) => ({ cuentaId: s.cuentaId, saldoReal: s.saldoReal, nota: s.nota ?? null })));
  const fila = (await tx.rows<{ conciliacionId: string; repetida: boolean }>(SQL_GENERAR, [
    args.juntaId, args.usuarioId, args.desde, args.hasta, args.cuentaId, args.banco, saldos, args.reemplazaId, args.claveIdempotencia,
  ]))[0];
  if (!fila || typeof fila.conciliacionId !== 'string' || typeof fila.repetida !== 'boolean') {
    throw new Error('fn_generar_conciliacion no devolvió el resultado esperado');
  }
  return { conciliacionId: fila.conciliacionId, repetida: fila.repetida };
}
