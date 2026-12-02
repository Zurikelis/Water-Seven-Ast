import type { SqlConnection } from '../../security/repository.js';
import type { GuardedRoute } from '../operacion/operacion.route.js';
import { PostgresInterrupcionesRepository } from './interrupciones.repository.js';
import { InterrupcionesService } from './interrupciones.service.js';
import { PostgresMantenimientosRepository } from './mantenimientos.repository.js';
import { MantenimientosService } from './mantenimientos.service.js';
import {
  crearInterrupcionBody, crearMantenimientoBody, editarInterrupcionBody, editarMantenimientoBody, interrupcionItem, interrupcionesQuery,
  interrupcionesResponse, mantenimientoItem, mantenimientosQuery, mantenimientosResponse,
} from './servicio.schema.js';

type Tx = { connection: SqlConnection };
const interrupciones = (tx: Tx) => new InterrupcionesService(new PostgresInterrupcionesRepository(tx.connection));
export const mantenimientos = (tx: Tx) => new MantenimientosService(new PostgresMantenimientosRepository(tx.connection));

type Contexto = { juntaId: number; registroId: number | undefined; tx: Tx };
// Solo datos no personales: sin descripción ni responsable del mantenimiento.
const cambiosInterrupcion = {
  campos: ['calleId', 'motivo', 'programada', 'fechaInicio', 'fechaFin', 'notificada', 'medioNotificacion'],
  leer: ({ juntaId, registroId, tx }: Contexto) => new PostgresInterrupcionesRepository(tx.connection).obtener(juntaId, registroId!),
};
const cambiosMantenimiento = {
  campos: ['estado', 'tipo', 'titulo', 'sectorId', 'fechaReporte', 'fechaResolucion', 'costo'],
  leer: ({ juntaId, registroId, tx }: Contexto) => mantenimientos(tx).obtener(juntaId, registroId!),
};

/** Servicio: interrupciones y mantenimientos (rutas JSON). Contrato Frontend contratos-servicio. */
export function servicioRoutes(route: GuardedRoute) {
  const tag = 'Servicio';
  route({ method: 'GET', url: '/juntas/:juntaId/interrupciones', permission: 'servicio.ver', tag,
    summary: 'Interrupciones del servicio de la junta, con resumen de abiertas', query: interrupcionesQuery, response: interrupcionesResponse,
    work: ({ juntaId, tx }, _b, q) => interrupciones(tx).listar(juntaId, q) });
  route({ method: 'POST', url: '/juntas/:juntaId/interrupciones', permission: 'servicio.editar', tag,
    summary: 'Registrar una interrupción en una calle de la junta', body: crearInterrupcionBody, response: interrupcionItem, status: 201,
    audit: { action: 'CREAR_INTERRUPCION', table: 'interrupciones', idKey: 'interrupcionId' },
    work: ({ juntaId, tx, actor }, b) => interrupciones(tx).crear(juntaId, b, actor.id) });
  route({ method: 'PATCH', url: '/juntas/:juntaId/interrupciones/:registroId', permission: 'servicio.editar', tag,
    summary: 'Editar o cerrar una interrupción (una cerrada solo admite correcciones)', body: editarInterrupcionBody, response: interrupcionItem,
    audit: { action: 'EDITAR_INTERRUPCION', table: 'interrupciones', cambios: cambiosInterrupcion },
    work: ({ juntaId, registroId, tx }, b) => interrupciones(tx).editar(juntaId, registroId!, b) });

  route({ method: 'GET', url: '/juntas/:juntaId/mantenimientos', permission: 'servicio.ver', tag,
    summary: 'Mantenimientos de la junta, con resumen por estado y costo', query: mantenimientosQuery, response: mantenimientosResponse,
    work: ({ juntaId, tx }, _b, q) => mantenimientos(tx).listar(juntaId, q) });
  route({ method: 'GET', url: '/juntas/:juntaId/mantenimientos/:registroId', permission: 'servicio.ver', tag,
    summary: 'Detalle de un mantenimiento (la foto se descarga aparte)', response: mantenimientoItem,
    work: ({ juntaId, registroId, tx }) => mantenimientos(tx).obtener(juntaId, registroId!) });
  route({ method: 'POST', url: '/juntas/:juntaId/mantenimientos', permission: 'servicio.editar', tag,
    summary: 'Registrar un mantenimiento (nace pendiente)', body: crearMantenimientoBody, response: mantenimientoItem, status: 201,
    audit: { action: 'CREAR_MANTENIMIENTO', table: 'mantenimientos', idKey: 'mantenimientoId' },
    work: ({ juntaId, tx, actor }, b) => mantenimientos(tx).crear(juntaId, b, actor.id) });
  route({ method: 'PATCH', url: '/juntas/:juntaId/mantenimientos/:registroId', permission: 'servicio.editar', tag,
    summary: 'Editar un mantenimiento o cambiar su estado (resuelto y cancelado son finales)', body: editarMantenimientoBody, response: mantenimientoItem,
    audit: { action: 'EDITAR_MANTENIMIENTO', table: 'mantenimientos', cambios: cambiosMantenimiento },
    work: ({ juntaId, registroId, tx }, b) => mantenimientos(tx).editar(juntaId, registroId!, b) });
}
