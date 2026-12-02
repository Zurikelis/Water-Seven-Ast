import { AppError } from '../../errors/app-error.js';
import type { SecurityTx } from '../../security/repository.js';
import type { UpdateTarifaInput } from './catalogos.schema.js';

/**
 * Una tarifa con cargos emitidos (no anulados) conserva monto, tipo e inicio de vigencia: los cargos
 * guardan tarifa_id y corregirla reescribiría su origen. Solo se puede cerrar o reabrir su vigencia,
 * sin dejar fuera el último periodo cobrado. Los traslapes los rechaza ex_tarifas_sin_traslape (409).
 */
export async function validarCorreccionTarifa(tx: SecurityTx, juntaId: number, tarifaId: number, cambios: UpdateTarifaInput) {
  const actual = (await tx.rows<{ tipo: number; desde: string; estado: string; mismoMonto: boolean | null }>(
    `SELECT t.tipo_tarifa_id AS tipo,t.vigente_desde::text AS desde,t.estado,
       CASE WHEN $3::text IS NULL THEN NULL ELSE t.monto_mensual=$3::numeric END AS "mismoMonto"
     FROM public.tarifas t JOIN public.tipos_tarifa tt USING(tipo_tarifa_id)
     WHERE tt.junta_id=$1 AND t.tarifa_id=$2 FOR UPDATE OF t`,
    [juntaId, tarifaId, cambios.montoMensual === undefined ? null : String(cambios.montoMensual)]))[0];
  if (!actual) return; // el servicio responde 404 con su mensaje habitual
  if (actual.estado === 'cancelada') throw new AppError('CONFLICT', 'La tarifa está cancelada y ya no se puede editar. Cree una tarifa nueva.');
  const cargos = (await tx.rows<{ total: number; ultimo: string | null }>(
    `SELECT count(*)::int AS total,max(periodo)::text AS ultimo FROM public.cargos WHERE tarifa_id=$1 AND estado<>'anulado'`, [tarifaId]))[0]!;
  if (cargos.total === 0) return;
  const cambiaOrigen = (cambios.tipoTarifaId !== undefined && cambios.tipoTarifaId !== actual.tipo)
    || actual.mismoMonto === false
    || (cambios.vigenteDesde !== undefined && cambios.vigenteDesde !== actual.desde);
  if (cambiaOrigen) {
    throw new AppError('CONFLICT', 'La tarifa ya tiene cargos emitidos: solo se puede cerrar su vigencia. Para otro monto, cree una tarifa nueva.');
  }
  if (cambios.vigenteHasta && cargos.ultimo && cambios.vigenteHasta < cargos.ultimo) {
    throw new AppError('CONFLICT', `La vigencia no puede terminar antes del último periodo con cargos emitidos (${cargos.ultimo.slice(0, 7)})`);
  }
}

/**
 * Cancela una tarifa cargada por error (RULES §7.4: sin borrado físico). Solo sin cargos emitidos no anulados:
 * esos cargos guardan tarifa_id. Una cancelada deja de usarse para cobrar y libera sus fechas
 * (ex_tarifas_sin_traslape solo aplica a las activas). trg_tarifas_cancelacion_guarda respalda la regla en la base.
 */
export async function cancelarTarifa(tx: SecurityTx, juntaId: number, tarifaId: number, usuarioId: number, motivo: string) {
  const actual = (await tx.rows<{ estado: string }>(
    `SELECT t.estado FROM public.tarifas t JOIN public.tipos_tarifa tt USING(tipo_tarifa_id)
     WHERE tt.junta_id=$1 AND t.tarifa_id=$2 FOR UPDATE OF t`, [juntaId, tarifaId]))[0];
  if (!actual) throw new AppError('NOT_FOUND', 'La tarifa no existe en esta junta');
  if (actual.estado === 'cancelada') throw new AppError('CONFLICT', 'La tarifa ya está cancelada');
  const cargos = (await tx.rows<{ total: number }>(
    `SELECT count(*)::int AS total FROM public.cargos WHERE tarifa_id=$1 AND estado<>'anulado'`, [tarifaId]))[0]!;
  if (cargos.total > 0) {
    throw new AppError('CONFLICT', 'La tarifa ya tiene cargos emitidos y no se puede cancelar: solo se puede cerrar su vigencia.');
  }
  await tx.rows(
    `UPDATE public.tarifas SET estado='cancelada',cancelada_por=$2,cancelada_en=now(),motivo_cancelacion=$3 WHERE tarifa_id=$1`,
    [tarifaId, usuarioId, motivo]);
}
