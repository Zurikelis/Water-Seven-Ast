import type { GuardedRoute } from './operacion.route.js';
import { CajaConexionesRepository } from './caja-conexiones.repository.js';
import { cajaQuery,cajaResponse } from './caja-conexiones.schema.js';
export function cajaConexionesRoutes(route: GuardedRoute) {
  route({ method: 'GET', url: '/juntas/:juntaId/cobros/conexiones', permission: 'cobros.ver', tag: 'Cobros', summary: 'Buscar conexiones para caja con DNI enmascarado',
    query: cajaQuery, response: cajaResponse, work: ({ juntaId,tx }, _b,q) => new CajaConexionesRepository(tx.connection).search(juntaId,q) });
}
