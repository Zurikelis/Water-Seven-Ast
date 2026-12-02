import type { ObtenerCabecera } from './conciliaciones.contrato.js';
import { mapearErrorConciliacion } from './conciliaciones.errores.js';
import { generarConciliacionSql, type ResultadoGenerarConciliacion } from './conciliaciones.generacion.repository.js';
import type { RutaConciliaciones } from './conciliaciones.guard.js';
import { cabeceraConciliacionSchema, generarConciliacionSchema } from './conciliaciones.schema.js';

export type DepsGeneracion = {
  obtenerCabecera: ObtenerCabecera;
  /** Opcional: por defecto la función real del DBA. Solo las pruebas pasan otra (guía §4.8). */
  generar?: typeof generarConciliacionSql;
};

/** POST /juntas/:juntaId/conciliaciones — genera o regenera con la función 028 (guía §4.8). */
export function registerConciliacionesGeneracion(ruta: RutaConciliaciones, deps: DepsGeneracion): void {
  const generar = deps.generar ?? generarConciliacionSql;
  ruta.generacion({
    url: '/conciliaciones',
    summary: 'Generar conciliación',
    body: generarConciliacionSchema,
    response: cabeceraConciliacionSchema,
    work: async ({ juntaId, tx, actor, claveIdempotencia }, body) => {
      let resultado: ResultadoGenerarConciliacion;
      try {
        resultado = await generar(tx, {
          juntaId, usuarioId: actor.id, desde: body.desde, hasta: body.hasta,
          cuentaId: body.origen.tipo === 'cuenta' ? body.origen.cuentaId : null,
          banco: body.origen.tipo === 'banco' ? body.origen.banco : null,
          saldosReales: body.saldosReales, reemplazaId: body.reemplazaId ?? null, claveIdempotencia,
        });
      } catch (error) {
        mapearErrorConciliacion(error);
      }
      // Decisión 8 del DBA (027): la función no audita; Backend lo hace una sola vez y nunca en un replay.
      // Pendiente de confirmar para el 028 (solicitud de coordinación, punto 2).
      if (!resultado.repetida) {
        await tx.audit(actor.id, juntaId, 'CREAR_CONCILIACION', 'conciliaciones', resultado.conciliacionId,
          { desde: body.desde, hasta: body.hasta, cuentas: body.saldosReales.length, reemplazaId: body.reemplazaId ?? null }, 'finanzas');
      }
      const cabecera = await deps.obtenerCabecera(tx, juntaId, resultado.conciliacionId);
      return { cabecera, repetida: resultado.repetida };
    },
  });
}
