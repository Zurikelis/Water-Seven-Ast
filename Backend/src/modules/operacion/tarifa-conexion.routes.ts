import type { GuardedRoute } from './operacion.route.js';
import { calcularCambios } from '../../audit/cambios.js';
import { TarifaConexionRepository } from './tarifa-conexion.repository.js';
import { TarifaConexionService } from './tarifa-conexion.service.js';
import { tarifaConexionQuery,tarifaConexionResponse,tarifaConexionDetail,excepcionTarifaInput } from './tarifa-conexion.schema.js';
const service = (tx: { connection: ConstructorParameters<typeof TarifaConexionRepository>[0] }) => new TarifaConexionService(new TarifaConexionRepository(tx.connection));
export function tarifaConexionRoutes(route: GuardedRoute) {
  route({ method: 'GET', url: '/juntas/:juntaId/conexiones-tarifa', permission: 'catalogos.ver', tag: 'Tarifa por conexión', summary: 'Tarifas aplicadas y proyección de activas',
    query: tarifaConexionQuery, response: tarifaConexionResponse, work: ({ juntaId,tx },_b,q) => service(tx).list(juntaId,q) });
  route({ method: 'GET', url: '/juntas/:juntaId/conexiones-tarifa/:registroId', permission: 'catalogos.ver', tag: 'Tarifa por conexión', summary: 'Detalle de tarifa aplicada',
    response: tarifaConexionDetail, work: ({ juntaId,registroId,tx }) => service(tx).detail(juntaId,registroId!) });
  route({ method: 'PATCH', url: '/juntas/:juntaId/conexiones/:registroId/excepcion-tarifa', permission: 'catalogos.editar', tag: 'Tarifa por conexión', summary: 'Fijar o retirar excepción de tarifa',
    body: excepcionTarifaInput, response: tarifaConexionDetail, work: async ({ juntaId,registroId,tx,actor }, body) => {
      const result = await service(tx).update(juntaId,registroId!,body.tipoTarifaId);
      await tx.audit(actor.id,juntaId,'EDITAR_EXCEPCION_TARIFA','conexiones',registroId!,{ tipoTarifaAnterior: result.previous, tipoTarifaNueva: body.tipoTarifaId,
        cambios: calcularCambios({ excepcionTarifaId: result.previous ?? null }, { excepcionTarifaId: body.tipoTarifaId }, ['excepcionTarifaId']) },'catalogos');
      return result.detail;
    } });
}
