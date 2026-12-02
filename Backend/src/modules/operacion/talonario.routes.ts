import type { GuardedRoute } from './operacion.route.js';
import { TalonarioRepository } from './talonario.repository.js';
import { talonarioQuery, talonarioResponse } from './talonario.schema.js';

export function talonarioRoutes(route: GuardedRoute) {
  route({ method: 'GET', url: '/juntas/:juntaId/conexiones/:registroId/talonario', permission: 'cobros.ver', tag: 'Cobros',
    summary: 'Talonario virtual anual de la conexión', query: talonarioQuery, response: talonarioResponse,
    work: ({ juntaId, registroId, tx }, _body, query) => new TalonarioRepository(tx.connection).get(juntaId, registroId!, query.anio) });
}
