import type { GuardedRoute } from './operacion.route.js';
import { EmisionPreviaRepository } from './emision-previa.repository.js';
import { previaQuery, previaResponse } from './emision-previa.schema.js';
export function emisionPreviaRoutes(route: GuardedRoute) {
  route({ method: 'GET', url: '/juntas/:juntaId/mensualidades/previa', permission: 'cobros.ver', tag: 'Cargos', summary: 'Previa de emisión, solo lectura',
    query: previaQuery, response: previaResponse, work: ({ juntaId,tx }, _b,q) => new EmisionPreviaRepository(tx.connection).list(juntaId,q) });
}
