import { z } from 'zod';
import { PostgresAbonadosRepository } from './abonados.repository.js';
import { abonadoDetalleResponse, abonadoEstadoSchema, abonadoQuerySchema, abonadosListaResponse, abonadoResponse, createAbonadoSchema, updateAbonadoSchema } from './abonados.schema.js';
import { AbonadosService } from './abonados.service.js';
import type { GuardedRoute } from './operacion.route.js';

const service = (tx: { connection: ConstructorParameters<typeof PostgresAbonadosRepository>[0] }) => new AbonadosService(new PostgresAbonadosRepository(tx.connection));

// Solo datos no personales: nombres, DNI, teléfono y correo no se copian a la bitácora (basta `fields`).
const cambios = {
  campos: ['estado', 'tipoTarifaId', 'terceraEdad'],
  leer: ({ juntaId, registroId, tx }: { juntaId: number; registroId: number | undefined; tx: Parameters<typeof service>[0] }) => service(tx).get(juntaId, registroId!),
};

export function abonadosRoutes(route: GuardedRoute) {
  const tag = 'Abonados';
  route({ method: 'GET', url: '/juntas/:juntaId/abonados', permission: 'abonados.ver', tag, summary: 'Listar abonados con búsqueda y filtros',
    query: abonadoQuerySchema, response: abonadosListaResponse, work: ({ juntaId, tx }, _b, q) => service(tx).list(juntaId, q) });
  route({ method: 'POST', url: '/juntas/:juntaId/abonados', permission: 'abonados.crear', tag, summary: 'Crear abonado',
    body: createAbonadoSchema, response: abonadoResponse, status: 201, audit: { action: 'CREAR_ABONADO', table: 'abonados', idKey: 'abonadoId' },
    work: ({ juntaId, tx }, body) => service(tx).create(juntaId, body) });
  route({ method: 'GET', url: '/juntas/:juntaId/abonados/:registroId', permission: 'abonados.ver', tag, summary: 'Detalle de abonado con sus conexiones',
    response: abonadoDetalleResponse, work: ({ juntaId, registroId, tx }) => service(tx).get(juntaId, registroId!) });
  route({ method: 'PATCH', url: '/juntas/:juntaId/abonados/:registroId', permission: 'abonados.editar', tag, summary: 'Editar datos del abonado',
    body: updateAbonadoSchema, response: abonadoResponse, audit: { action: 'EDITAR_ABONADO', table: 'abonados', cambios },
    work: ({ juntaId, registroId, tx }, body) => service(tx).update(juntaId, registroId!, body) });
  route({ method: 'PATCH', url: '/juntas/:juntaId/abonados/:registroId/estado', permission: 'abonados.editar', tag, summary: 'Activar o desactivar abonado',
    body: abonadoEstadoSchema, response: z.null(), status: 204, audit: { action: 'ESTADO_ABONADO', table: 'abonados', cambios },
    work: async ({ juntaId, registroId, tx }, body) => { await service(tx).setActive(juntaId, registroId!, body.activo); return null; } });
}
