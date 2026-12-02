import { z } from 'zod';
import { PostgresConexionesRepository } from './conexiones.repository.js';
import { activarSchema, cancelarSchema, conexionDetalleResponse, conexionQuerySchema, conexionesListaResponse, conexionResponse, createConexionSchema, reconexionResponse, suspensionResponse, suspenderSchema, updateConexionSchema } from './conexiones.schema.js';
import { ConexionesService } from './conexiones.service.js';
import type { GuardedRoute } from './operacion.route.js';

const service = (tx: { connection: ConstructorParameters<typeof PostgresConexionesRepository>[0] }) => new ConexionesService(new PostgresConexionesRepository(tx.connection));

// Solo datos operativos; la dirección escrita y las observaciones quedan fuera.
const cambios = {
  campos: ['estado', 'sectorId', 'calleId', 'tipoTarifaId', 'tieneCisterna', 'requisitosCompletos'],
  leer: ({ juntaId, registroId, tx }: { juntaId: number; registroId: number | undefined; tx: Parameters<typeof service>[0] }) => service(tx).get(juntaId, registroId!),
};

export function conexionesRoutes(route: GuardedRoute) {
  const tag = 'Conexiones';
  route({ method: 'GET', url: '/juntas/:juntaId/conexiones', permission: 'conexiones.ver', tag, summary: 'Listar conexiones con filtros',
    query: conexionQuerySchema, response: conexionesListaResponse, work: ({ juntaId, tx }, _b, q) => service(tx).list(juntaId, q) });
  route({ method: 'POST', url: '/juntas/:juntaId/conexiones', permission: 'conexiones.crear', tag, summary: 'Crear solicitud de conexión',
    body: createConexionSchema, response: conexionResponse, status: 201, audit: { action: 'CREAR_CONEXION', table: 'conexiones', idKey: 'conexionId' },
    work: ({ juntaId, tx }, body) => service(tx).create(juntaId, body) });
  route({ method: 'GET', url: '/juntas/:juntaId/conexiones/:registroId', permission: 'conexiones.ver', tag, summary: 'Detalle con meses adeudados, saldo y suspensión abierta',
    response: conexionDetalleResponse, work: ({ juntaId, registroId, tx }) => service(tx).get(juntaId, registroId!) });
  route({ method: 'PATCH', url: '/juntas/:juntaId/conexiones/:registroId', permission: 'conexiones.editar', tag, summary: 'Editar datos de la conexión (no su estado)',
    body: updateConexionSchema, response: conexionResponse, audit: { action: 'EDITAR_CONEXION', table: 'conexiones', cambios },
    work: ({ juntaId, registroId, tx }, body) => service(tx).update(juntaId, registroId!, body) });
  route({ method: 'POST', url: '/juntas/:juntaId/conexiones/:registroId/activar', permission: 'conexiones.estado', tag, summary: 'Activar una conexión solicitada',
    body: activarSchema, response: conexionResponse, audit: { action: 'ACTIVAR_CONEXION', table: 'conexiones', cambios },
    work: ({ juntaId, registroId, tx }) => service(tx).activar(juntaId, registroId!) });
  route({ method: 'POST', url: '/juntas/:juntaId/conexiones/:registroId/suspension', permission: 'cobros.suspender', tag, summary: 'Suspender conexión (regla de mora del DBA)',
    body: suspenderSchema, response: suspensionResponse,
    work: ({ juntaId, registroId, tx, actor }, body) => service(tx).suspender(juntaId, registroId!, actor.id, body) });
  route({ method: 'POST', url: '/juntas/:juntaId/conexiones/:registroId/reconexion', permission: 'cobros.suspender', tag, summary: 'Intentar reconexión; informa deuda pendiente',
    body: activarSchema.nullish(), response: reconexionResponse,
    work: async ({ juntaId, registroId, tx, actor }) => {
      const result = await service(tx).reconectar(juntaId, registroId!, actor.id);
      // La función DBA solo audita una reconexión exitosa; el intento puede crear un cargo.
      if (!result.reconectada) await tx.audit(actor.id, juntaId, 'INTENTAR_RECONEXION', 'conexiones', registroId!,
        { cargoReconexionId: result.cargoReconexionId }, 'operacion');
      return result;
    } });
  route({ method: 'POST', url: '/juntas/:juntaId/conexiones/:registroId/cancelar', permission: 'conexiones.estado', tag, summary: 'Cancelar conexión (terminal)',
    body: cancelarSchema, response: conexionResponse, audit: { action: 'CANCELAR_CONEXION', table: 'conexiones', cambios },
    work: ({ juntaId, registroId, tx }, body) => service(tx).cancelar(juntaId, registroId!, body.motivo) });
}
