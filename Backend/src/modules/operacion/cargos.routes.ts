import { z } from 'zod';
import { PostgresCargosRepository } from './cargos.repository.js';
import { CargosService } from './cargos.service.js';
import { anticipadosResponse, anticipadosSchema, anularCargoSchema, cargoQuerySchema, cargoResponse, cargoDetailResponse, cargosListResponse, generarMensualidadesSchema, mensualidadesResponse, pegueSchema } from './cargos.schema.js';
import type { GuardedRoute } from './operacion.route.js';

const service = (tx: { connection: ConstructorParameters<typeof PostgresCargosRepository>[0] }) => new CargosService(new PostgresCargosRepository(tx.connection));

export function cargosRoutes(route: GuardedRoute) {
  const tag = 'Cargos';
  route({ method: 'GET', url: '/juntas/:juntaId/cargos', permission: 'cobros.ver', tag, summary: 'Cargos con filtros y resumen de la junta',
    query: cargoQuerySchema, response: cargosListResponse, work: ({ juntaId, tx }, _b, q) => service(tx).list(juntaId, q) });
  route({ method: 'GET', url: '/juntas/:juntaId/cargos/:registroId', permission: 'cobros.ver', tag, summary: 'Cargo y aplicaciones registradas',
    response: cargoDetailResponse, work: ({ juntaId, registroId, tx }) => service(tx).detail(juntaId, registroId!) });
  route({ method: 'POST', url: '/juntas/:juntaId/mensualidades/generar', permission: 'cobros.editar', tag, summary: 'Generar mensualidades del periodo para toda la junta (idempotente)',
    body: generarMensualidadesSchema, response: mensualidadesResponse,
    work: ({ juntaId, tx, actor }, body) => service(tx).generarMensualidades(juntaId, body.periodo, actor.id) });
  route({ method: 'POST', url: '/juntas/:juntaId/conexiones/:registroId/cargos-anticipados', permission: 'cobros.editar', tag, summary: 'Generar de 1 a 24 mensualidades futuras',
    body: anticipadosSchema, response: anticipadosResponse, audit: { action: 'GENERAR_CARGOS_ANTICIPADOS', table: 'conexiones' },
    work: ({ juntaId, registroId, tx, actor }, body) => service(tx).anticipados(juntaId, registroId!, body.meses, actor.id) });
  route({ method: 'POST', url: '/juntas/:juntaId/conexiones/:registroId/cargo-pegue', permission: 'cobros.editar', tag, summary: 'Crear el cargo de pegue (uno por conexión)',
    body: pegueSchema, response: cargoResponse, status: 201, audit: { action: 'CREAR_CARGO_PEGUE', table: 'cargos', idKey: 'cargoId' },
    work: ({ juntaId, registroId, tx, actor }, body) => service(tx).crearPegue(juntaId, registroId!, actor.id, body) });
  route({ method: 'POST', url: '/juntas/:juntaId/cargos/:registroId/anulacion', permission: 'cobros.anular', tag, summary: 'Anular cargo sin pagos aplicados',
    body: anularCargoSchema, response: cargoResponse, audit: { action: 'ANULAR_CARGO', table: 'cargos' },
    work: ({ juntaId, registroId, tx, actor }, body) => service(tx).anular(juntaId, registroId!, actor.id, body.motivo) });
}
