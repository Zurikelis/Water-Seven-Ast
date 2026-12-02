import type { SqlConnection } from '../../security/repository.js';
import type { GuardedRoute } from '../operacion/operacion.route.js';
import { PostgresReclamosRepository } from './reclamos.repository.js';
import { ReclamosService } from './reclamos.service.js';
import { crearReclamoBody, editarReclamoBody, responderReclamoBody, reclamosQuery, reclamoItem, reclamosResponse } from './reclamos.schema.js';

export const reclamos = (tx: { connection: SqlConnection }) => new ReclamosService(new PostgresReclamosRepository(tx.connection));
// Sin descripción, respuesta ni datos del formulario: texto libre del abonado; basta el estado y las clasificaciones.
const cambios = (campos: string[]) => ({
  campos,
  leer: ({ juntaId, registroId, tx }: { juntaId: number; registroId: number | undefined; tx: { connection: SqlConnection } }) => reclamos(tx).obtener(juntaId, registroId!),
});

export function reclamosRoutes(route: GuardedRoute) {
  const tag = 'Reclamos';
  route({ method: 'GET', url: '/juntas/:juntaId/reclamos', permission: 'reclamos.ver', tag,
    summary: 'Reclamos de la junta con filtros y resumen global', query: reclamosQuery, response: reclamosResponse,
    work: ({ juntaId,tx }, _body, query) => reclamos(tx).listar(juntaId,query) });
  route({ method: 'GET', url: '/juntas/:juntaId/reclamos/:registroId', permission: 'reclamos.ver', tag,
    summary: 'Detalle del reclamo sin foto binaria', response: reclamoItem,
    work: ({ juntaId,registroId,tx }) => reclamos(tx).obtener(juntaId,registroId!) });
  route({ method: 'POST', url: '/juntas/:juntaId/reclamos', permission: 'reclamos.crear', tag,
    summary: 'Registrar reclamo, solicitud o consulta', body: crearReclamoBody, response: reclamoItem, status: 201,
    audit: { action: 'CREAR_RECLAMO', table: 'reclamos', idKey: 'reclamoId' },
    work: ({ juntaId,tx,actor }, body) => reclamos(tx).crear(juntaId,body,actor.id) });
  route({ method: 'PATCH', url: '/juntas/:juntaId/reclamos/:registroId', permission: 'reclamos.crear', tag,
    summary: 'Editar un reclamo abierto', body: editarReclamoBody, response: reclamoItem,
    audit: { action: 'EDITAR_RECLAMO', table: 'reclamos', cambios: cambios(['categoria', 'tipo', 'conexionId']) },
    work: ({ juntaId,registroId,tx }, body) => reclamos(tx).editar(juntaId,registroId!,body) });
  route({ method: 'POST', url: '/juntas/:juntaId/reclamos/:registroId/respuesta', permission: 'reclamos.responder', tag,
    summary: 'Responder y avanzar el estado del reclamo', body: responderReclamoBody, response: reclamoItem,
    audit: { action: 'RESPONDER_RECLAMO', table: 'reclamos', cambios: cambios(['estado', 'respondidoPor']) },
    work: ({ juntaId,registroId,tx,actor }, body) => reclamos(tx).responder(juntaId,registroId!,body,actor.id) });
}
