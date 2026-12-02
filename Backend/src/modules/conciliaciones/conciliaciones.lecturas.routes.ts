import { mapearErrorConciliacion } from './conciliaciones.errores.js';
import type { RutaConciliaciones } from './conciliaciones.guard.js';
import { listarDetalle, listarHistorial, obtenerCabecera, obtenerResumenHistorial } from './conciliaciones.lecturas.repository.js';
import { obtenerPrevia } from './conciliaciones.previa.repository.js';
import { obtenerReporte } from './conciliaciones.reportes.repository.js';
import {
  cabeceraConciliacionSchema, detalleConciliacionRespuestaSchema, historialConciliacionesRespuestaSchema,
  previaConciliacionRespuestaSchema, queryDetalleConciliacionSchema, queryHistorialConciliacionesSchema,
  queryPreviaConciliacionSchema, queryReporteConciliacionesSchema, reporteConciliacionesRespuestaSchema,
} from './conciliaciones.schema.js';

export function registerConciliacionesLecturas(ruta: RutaConciliaciones): void {
  ruta.lectura({
    url: '/conciliaciones', summary: 'Historial de conciliaciones',
    query: queryHistorialConciliacionesSchema, response: historialConciliacionesRespuestaSchema,
    work: async ({ tx, juntaId }, query) => ({
      ...await listarHistorial(tx, juntaId, query), resumen: await obtenerResumenHistorial(tx, juntaId),
    }),
  });
  ruta.lectura({
    url: '/conciliaciones/previa', summary: 'Previa y problemas de conciliación',
    query: queryPreviaConciliacionSchema, response: previaConciliacionRespuestaSchema,
    work: async ({ tx, juntaId }, query) => {
      try { return await obtenerPrevia(tx, juntaId, query); }
      catch (error) { mapearErrorConciliacion(error); }
    },
  });
  ruta.lectura({
    url: '/conciliaciones/reportes', summary: 'Reporte anual de conciliaciones',
    query: queryReporteConciliacionesSchema, response: reporteConciliacionesRespuestaSchema,
    work: ({ tx, juntaId }, query) => obtenerReporte(tx, juntaId, query.anio),
  });
  ruta.lectura({
    url: '/conciliaciones/:registroId', summary: 'Cabecera de conciliación', response: cabeceraConciliacionSchema,
    work: ({ tx, juntaId, registroId }) => obtenerCabecera(tx, juntaId, registroId!),
  });
  ruta.lectura({
    url: '/conciliaciones/:registroId/detalle', summary: 'Detalle de conciliación',
    query: queryDetalleConciliacionSchema, response: detalleConciliacionRespuestaSchema,
    work: ({ tx, juntaId, registroId }, query) => listarDetalle(tx, juntaId, registroId!, query),
  });
}
