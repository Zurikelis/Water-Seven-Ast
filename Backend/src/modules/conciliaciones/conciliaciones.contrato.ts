import type { SecurityTx } from '../../security/repository.js';
import type { BigIntTexto, CabeceraConciliacion } from './conciliaciones.schema.js';

export type { CabeceraConciliacion } from './conciliaciones.schema.js';

/**
 * Lee la cabecera de una conciliación dentro de la transacción recibida, sin abrir otra.
 * Inexistente o de otra junta → AppError('NOT_FOUND').
 */
export type ObtenerCabecera = (
  tx: SecurityTx,
  juntaId: number,
  conciliacionId: BigIntTexto,
) => Promise<CabeceraConciliacion>;
