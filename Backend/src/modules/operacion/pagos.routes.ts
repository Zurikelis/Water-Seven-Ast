import type { GuardedRoute } from './operacion.route.js';
import { PostgresPagosRepository } from './pagos.repository.js';
import { anularPagoSchema, pagoDetalleResponse, pagoQuerySchema, pagosListaResponse, pagosPendientesQuery, pagosPendientesResponse, registrarPagoSchema, verificarPagoSchema } from './pagos.schema.js';
import { PagosService } from './pagos.service.js';

const service = (tx: { connection: ConstructorParameters<typeof PostgresPagosRepository>[0] }) => new PagosService(new PostgresPagosRepository(tx.connection));

export function pagosRoutes(route: GuardedRoute) {
  const tag = 'Pagos';
  route({ method: 'GET', url: '/juntas/:juntaId/pagos/por-verificar', permission: 'cobros.ver', tag, summary: 'Pagos pendientes de verificación',
    query: pagosPendientesQuery, response: pagosPendientesResponse, work: ({ juntaId,tx }, _b,q) => service(tx).pendientes(juntaId,q) });
  route({ method: 'GET', url: '/juntas/:juntaId/pagos', permission: 'cobros.ver', tag, summary: 'Pagos de la junta con filtros',
    query: pagoQuerySchema, response: pagosListaResponse, work: ({ juntaId, tx }, _b, q) => service(tx).list(juntaId, q) });
  route({ method: 'GET', url: '/juntas/:juntaId/pagos/:registroId', permission: 'cobros.ver', tag, summary: 'Detalle del pago con los cargos que cubrió',
    response: pagoDetalleResponse, work: ({ juntaId, registroId, tx }) => service(tx).get(juntaId, registroId!) });
  route({ method: 'POST', url: '/juntas/:juntaId/pagos', permission: 'cobros.editar', tag, summary: 'Registrar pago (aplica a los cargos más antiguos primero)',
    body: registrarPagoSchema, response: pagoDetalleResponse, status: 201, idempotency: true,
    work: async ({ juntaId, tx, actor, idempotencyKey, markIdempotentReplay }, body) => {
      const result = await service(tx).registrar(juntaId, body.conexionId, actor.id, body, idempotencyKey);
      if (result.replayed) markIdempotentReplay();
      return result.pago;
    } });
  route({ method: 'POST', url: '/juntas/:juntaId/pagos/:registroId/anulacion', permission: 'cobros.anular', tag, summary: 'Anular pago y devolver los cargos a su saldo',
    body: anularPagoSchema, response: pagoDetalleResponse,
    work: ({ juntaId, registroId, tx, actor }, body) => service(tx).anular(juntaId, registroId!, actor.id, body.motivo) });
  route({ method: 'POST', url: '/juntas/:juntaId/pagos/:registroId/verificacion', permission: 'cobros.verificar', tag, summary: 'Aprobar o rechazar un pago pendiente de verificación',
    body: verificarPagoSchema, response: pagoDetalleResponse,
    work: ({ juntaId, registroId, tx, actor }, body) => service(tx).verificar(juntaId, registroId!, actor.id, body.aprobado) });
}
