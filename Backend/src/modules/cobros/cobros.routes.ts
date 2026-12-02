import type { GuardedRoute } from '../operacion/operacion.route.js';
import { morososQuery, morososResponse, suspensionesQuery, suspensionesResponse } from './cobros.schema.js';
import { PostgresMorososRepository } from './morosos.repository.js';
import { PostgresSuspensionesRepository } from './suspensiones.repository.js';

/** Lecturas de cobros (solo GET, sin auditoría). Suspender y reconectar viven en operacion/conexiones.routes.ts. */
export function cobrosRoutes(route: GuardedRoute) {
  const tag = 'Cobros';
  route({ method: 'GET', url: '/juntas/:juntaId/morosos', permission: 'cobros.ver', tag,
    summary: 'Reporte de morosos de la junta con candidatas a suspensión', query: morososQuery, response: morososResponse,
    work: ({ juntaId, tx }, _b, q) => new PostgresMorososRepository(tx.connection).listar(juntaId, q) });
  route({ method: 'GET', url: '/juntas/:juntaId/suspensiones', permission: 'cobros.ver', tag,
    summary: 'Historial de suspensiones de la junta', query: suspensionesQuery, response: suspensionesResponse,
    work: ({ juntaId, tx }, _b, q) => new PostgresSuspensionesRepository(tx.connection).historial(juntaId, q) });
}
