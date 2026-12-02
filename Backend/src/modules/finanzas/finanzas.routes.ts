import type { FastifyInstance, HTTPMethods } from 'fastify';
import { z } from 'zod';
import { calcularCambios, type CampoCambio, type Instantanea } from '../../audit/cambios.js';
import { AppError } from '../../errors/app-error.js';
import { errorResponseSchema } from '../../errors/error-schema.js';
import type { SecurityService } from '../../security/service.js';
import type { SecurityTx, User } from '../../security/repository.js';
import { FinanzasService } from './finanzas.service.js';
import { PostgresFinanzasRepository } from './finanzas.repository.js';
import {
  id,
  tipoCargoSchema,
  createCuentaSchema,
  updateCuentaSchema,
  estadoCuentaSchema,
  queryCuentasSchema,
  cuentaSchema,
  cuentasRespuestaSchema,
  createGastoManualSchema,
  anularMovimientoSchema,
  queryMovimientosSchema,
  movimientoSchema,
  movimientosRespuestaSchema,
  createSaldoBancarioSchema,
  querySaldosSchema,
  saldoBancarioSchema,
  saldosRespuestaSchema,
  queryConciliacionSchema,
  conciliacionRespuestaSchema,
  createCategoriaSchema,
  updateCategoriaSchema,
  estadoCategoriaSchema,
  queryCategoriasSchema,
  categoriaSchema,
  categoriasRespuestaSchema,
  updateMapeoCargoSchema,
  mapeoSchema,
  mapeoRespuestaSchema,
  queryRangoFechasSchema,
  queryTrimestralSchema,
  resumenesMensualesSchema,
  resumenesTrimestralesSchema,
  gastosCategoriaRespuestaSchema,
  recaudacionRespuestaSchema,
} from './finanzas.schema.js';

const empty = z.strictObject({});

type Params = { juntaId?: number; registroId?: number; tipoCargo?: string };
type CambiosFinanzas = { campos: readonly CampoCambio[]; leer: (finanzas: FinanzasService, p: Params) => Promise<Instantanea> };
// Sin número de cuenta ni datos personales: solo nombre, tipo, estado, banco, alias y montos.
const cambiosCuenta: CambiosFinanzas = {
  campos: ['banco', 'alias', 'tipo', 'estado', { campo: 'saldoInicial', dinero: true }],
  leer: (f, p) => f.consultarCuenta(p.juntaId!, p.registroId!),
};
const cambiosCategoria: CambiosFinanzas = {
  campos: ['nombre', 'tipo', 'estado'],
  leer: (f, p) => f.consultarCategoria(p.registroId!),
};
const cambiosMovimiento: CambiosFinanzas = { campos: ['estado'], leer: (f, p) => f.consultarMovimiento(p.juntaId!, p.registroId!) };
const cambiosMapeo: CambiosFinanzas = { campos: ['categoriaId'], leer: (f, p) => f.consultarMapeoCargo(p.tipoCargo!) };
const errors = {
  400: errorResponseSchema,
  401: errorResponseSchema,
  403: errorResponseSchema,
  404: errorResponseSchema,
  409: errorResponseSchema,
  429: errorResponseSchema,
  500: errorResponseSchema,
};

function parsed<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Datos invalidos',
      result.error.issues.map(i => ({ path: i.path.join('.'), message: i.message }))
    );
  }
  return result.data;
}

export async function registerFinanzasRoutes(app: FastifyInstance, service: SecurityService) {
  await app.register(async api => {
    api.addHook('onSend', async (_req, reply) => {
      reply.header('Cache-Control', 'no-store');
    });

    function route<B, Q, P = Record<string, unknown>>(options: {
      method: HTTPMethods;
      url: string;
      permission: string;
      summary: string;
      paramsSchema?: z.ZodType<P>;
      body?: z.ZodType<B>;
      query?: z.ZodType<Q>;
      response: z.ZodType;
      rootOnly?: boolean;
      status?: number;
      table?: string;
      action?: string;
      cambios?: CambiosFinanzas;
      work: (
        finanzas: FinanzasService,
        p: { juntaId?: number; registroId?: number; tipoCargo?: string },
        body: B,
        query: Q,
        tx: SecurityTx,
        actor: User
      ) => Promise<unknown>;
    }) {
      const status = options.status ?? 200;
      api.route({
        method: options.method,
        url: options.url,
        schema: {
          tags: ['Finanzas'],
          summary: options.summary,
          security: [{ bearerAuth: [] }],
          ...(options.paramsSchema ? { params: options.paramsSchema } : {}),
          querystring: options.query ?? empty,
          ...(options.body ? { body: options.body } : {}),
          response: { [status]: options.response, ...errors },
        },
        handler: async (request, reply) => {
          const auth = request.headers.authorization;
          if (!auth || !/^Bearer [^\s]+$/.test(auth)) {
            throw new AppError('UNAUTHORIZED', 'Se requiere un token de acceso');
          }
          const identity = { ...(await service.identity(auth.slice(7))), ip: request.ip };
          const p = (options.paramsSchema
            ? parsed(options.paramsSchema, request.params)
            : {}) as { juntaId?: number; registroId?: number; tipoCargo?: string };
          const body = options.body ? parsed(options.body, request.body) : (undefined as B);
          const query = (options.query ? parsed(options.query, request.query) : parsed(empty, request.query)) as Q;

          const result = await service.withActor(identity, async (tx, actor) => {
            if (options.rootOnly && !actor.superadmin) {
              throw new AppError('FORBIDDEN', 'Se requiere rol superadmin');
            }

            if (p.juntaId !== undefined) {
              await tx.authorize(actor, p.juntaId, options.permission);
              const target = (
                await tx.rows<{ id: number }>('SELECT junta_id AS id FROM public.juntas WHERE junta_id=$1 FOR UPDATE', [
                  p.juntaId,
                ])
              )[0];
              if (!target) throw new AppError('NOT_FOUND', 'La junta no existe');
            } else if (!options.rootOnly) {
              // Sin junta en la ruta, el permiso se evalúa en la junta de la cuenta (como /permisos): estar activo no basta (V4, V23).
              await tx.authorize(actor, actor.juntaId, options.permission);
            }

            const repo = new PostgresFinanzasRepository(tx.connection);
            const finanzas = new FinanzasService(repo);
            const antes = options.cambios
              ? await options.cambios.leer(finanzas, p).catch((error: unknown) => { if (error instanceof AppError) return null; throw error; })
              : null;
            const value = await options.work(finanzas, p, body as B, query, tx, actor);
            const cambios = options.cambios ? calcularCambios(antes, await options.cambios.leer(finanzas, p), options.cambios.campos) : [];

            if (options.action && options.table) {
              const record = value as Record<string, unknown> | undefined;
              const idKey = ({ categorias_financieras: 'categoriaId', cuentas_bancarias: 'cuentaId',
                movimientos: 'movimientoId', saldos_bancarios: 'saldoId' } as Record<string, string>)[options.table];
              // A foreign key in the response is not the ID of the audited entity.
              const entityId = p.registroId ?? (idKey ? record?.[idKey] as number | undefined : undefined);

              const auditJunta = p.juntaId ?? (record?.juntaId as number | null | undefined) ?? null;

              await tx.audit(
                actor.id,
                auditJunta,
                options.action,
                options.table,
                Number.isFinite(entityId) ? (entityId as number) : null,
                { fields: body && typeof body === 'object' ? Object.keys(body) : [],
                  ...(options.table === 'mapeo_cargo_categoria' ? { tipoCargo: p.tipoCargo! } : {}),
                  ...(cambios.length > 0 ? { cambios } : {}) },
                'finanzas',
                request.ip
              );
            }

            return value;
          });

          return status === 204 ? reply.code(status).send() : reply.code(status).send(result);
        },
      });
    }

    // ==========================================
    // 1. Cuentas Bancarias y Cajas
    // ==========================================
    route({
      method: 'GET',
      url: '/juntas/:juntaId/cuentas-bancarias',
      permission: 'finanzas.ver',
      summary: 'Listar cuentas bancarias y cajas con saldo calculado',
      paramsSchema: z.strictObject({ juntaId: id }),
      query: queryCuentasSchema,
      response: cuentasRespuestaSchema,
      work: (finanzas, p, _b, q) => finanzas.listarCuentas(p.juntaId!, q),
    });

    route({
      method: 'POST',
      url: '/juntas/:juntaId/cuentas-bancarias',
      permission: 'finanzas.editar',
      summary: 'Crear cuenta bancaria o caja',
      paramsSchema: z.strictObject({ juntaId: id }),
      body: createCuentaSchema,
      response: cuentaSchema,
      status: 201,
      table: 'cuentas_bancarias',
      action: 'CREAR_CUENTA_BANCARIA',
      work: (finanzas, p, b) => finanzas.crearCuenta(p.juntaId!, b),
    });

    route({
      method: 'PATCH',
      url: '/juntas/:juntaId/cuentas-bancarias/:registroId',
      permission: 'finanzas.editar',
      summary: 'Editar cuenta bancaria o caja',
      paramsSchema: z.strictObject({ juntaId: id, registroId: id }),
      body: updateCuentaSchema,
      response: cuentaSchema,
      table: 'cuentas_bancarias',
      action: 'EDITAR_CUENTA_BANCARIA',
      cambios: cambiosCuenta,
      work: (finanzas, p, b) => finanzas.actualizarCuenta(p.juntaId!, p.registroId!, b),
    });

    route({
      method: 'PATCH',
      url: '/juntas/:juntaId/cuentas-bancarias/:registroId/estado',
      permission: 'finanzas.editar',
      summary: 'Activar o desactivar cuenta bancaria o caja',
      paramsSchema: z.strictObject({ juntaId: id, registroId: id }),
      body: estadoCuentaSchema,
      response: z.null(),
      status: 204,
      table: 'cuentas_bancarias',
      action: 'ESTADO_CUENTA_BANCARIA',
      cambios: cambiosCuenta,
      work: (finanzas, p, b) => finanzas.cambiarEstadoCuenta(p.juntaId!, p.registroId!, b.activa),
    });

    // ==========================================
    // 2. Libro de Movimientos
    // ==========================================
    route({
      method: 'GET',
      url: '/juntas/:juntaId/movimientos',
      permission: 'finanzas.ver',
      summary: 'Listar movimientos con filtros, paginación y resumen financiero',
      paramsSchema: z.strictObject({ juntaId: id }),
      query: queryMovimientosSchema,
      response: movimientosRespuestaSchema,
      work: (finanzas, p, _b, q) => finanzas.listarMovimientos(p.juntaId!, q),
    });

    route({
      method: 'GET',
      url: '/juntas/:juntaId/movimientos/:registroId',
      permission: 'finanzas.ver',
      summary: 'Consultar detalle de un movimiento',
      paramsSchema: z.strictObject({ juntaId: id, registroId: id }),
      response: movimientoSchema,
      work: (finanzas, p) => finanzas.consultarMovimiento(p.juntaId!, p.registroId!),
    });

    route({
      method: 'POST',
      url: '/juntas/:juntaId/movimientos',
      permission: 'finanzas.editar',
      summary: 'Registrar gasto manual',
      paramsSchema: z.strictObject({ juntaId: id }),
      body: createGastoManualSchema,
      response: movimientoSchema,
      status: 201,
      table: 'movimientos',
      action: 'REGISTRAR_GASTO',
      work: (finanzas, p, b, _q, _tx, actor) => finanzas.registrarGastoManual(p.juntaId!, actor.id, b),
    });

    route({
      method: 'POST',
      url: '/juntas/:juntaId/movimientos/:registroId/anulacion',
      permission: 'finanzas.editar',
      summary: 'Anular movimiento de gasto manual con motivo',
      paramsSchema: z.strictObject({ juntaId: id, registroId: id }),
      body: anularMovimientoSchema,
      response: movimientoSchema,
      status: 200,
      table: 'movimientos',
      action: 'ANULAR_MOVIMIENTO',
      cambios: cambiosMovimiento,
      work: (finanzas, p, b, _q, _tx, actor) => finanzas.anularMovimiento(p.juntaId!, p.registroId!, actor.id, b),
    });

    // ==========================================
    // 3. Saldos de Corte y Conciliación
    // ==========================================
    route({
      method: 'GET',
      url: '/juntas/:juntaId/saldos-bancarios',
      permission: 'finanzas.ver',
      summary: 'Listar saldos bancarios de corte registrados',
      paramsSchema: z.strictObject({ juntaId: id }),
      query: querySaldosSchema,
      response: saldosRespuestaSchema,
      work: (finanzas, p, _b, q) => finanzas.listarSaldos(p.juntaId!, q),
    });

    route({
      method: 'POST',
      url: '/juntas/:juntaId/saldos-bancarios',
      permission: 'finanzas.editar',
      summary: 'Registrar saldo real de corte para una cuenta',
      paramsSchema: z.strictObject({ juntaId: id }),
      body: createSaldoBancarioSchema,
      response: saldoBancarioSchema,
      status: 201,
      table: 'saldos_bancarios',
      action: 'REGISTRAR_SALDO_CORTE',
      work: (finanzas, p, b, _q, _tx, actor) => finanzas.registrarSaldo(p.juntaId!, actor.id, b),
    });

    route({
      method: 'GET',
      url: '/juntas/:juntaId/saldos-bancarios/conciliacion',
      permission: 'finanzas.ver',
      summary: 'Conciliación de saldos por fecha de corte',
      paramsSchema: z.strictObject({ juntaId: id }),
      query: queryConciliacionSchema,
      response: conciliacionRespuestaSchema,
      work: (finanzas, p, _b, q) => finanzas.obtenerConciliacion(p.juntaId!, q),
    });

    // ==========================================
    // 4. Categorías Financieras y Mapeo Contable
    // ==========================================
    route({
      method: 'GET',
      url: '/juntas/:juntaId/categorias-financieras',
      permission: 'finanzas.ver',
      summary: 'Listar categorias financieras',
      paramsSchema: z.strictObject({ juntaId: id }),
      query: queryCategoriasSchema,
      response: categoriasRespuestaSchema,
      work: (finanzas, _p, _b, q) => finanzas.listarCategorias(q),
    });

    route({
      method: 'POST',
      url: '/juntas/:juntaId/categorias-financieras',
      permission: 'finanzas.editar',
      summary: 'Superadmin: Crear categoria financiera',
      rootOnly: true,
      paramsSchema: z.strictObject({ juntaId: id }),
      body: createCategoriaSchema,
      response: categoriaSchema,
      status: 201,
      table: 'categorias_financieras',
      action: 'CREAR_CATEGORIA_FINANCIERA',
      work: (finanzas, _p, b) => finanzas.crearCategoria(b),
    });

    route({
      method: 'PATCH',
      url: '/juntas/:juntaId/categorias-financieras/:registroId',
      permission: 'finanzas.editar',
      summary: 'Superadmin: Editar categoria financiera',
      rootOnly: true,
      paramsSchema: z.strictObject({ juntaId: id, registroId: id }),
      body: updateCategoriaSchema,
      response: categoriaSchema,
      table: 'categorias_financieras',
      action: 'EDITAR_CATEGORIA_FINANCIERA',
      cambios: cambiosCategoria,
      work: (finanzas, p, b) => finanzas.actualizarCategoria(p.registroId!, b),
    });

    route({
      method: 'PATCH',
      url: '/juntas/:juntaId/categorias-financieras/:registroId/estado',
      permission: 'finanzas.editar',
      summary: 'Superadmin: Activar o desactivar categoria financiera',
      rootOnly: true,
      paramsSchema: z.strictObject({ juntaId: id, registroId: id }),
      body: estadoCategoriaSchema,
      response: z.null(),
      status: 204,
      table: 'categorias_financieras',
      action: 'ESTADO_CATEGORIA_FINANCIERA',
      cambios: cambiosCategoria,
      work: (finanzas, p, b) => finanzas.cambiarEstadoCategoria(p.registroId!, b.activa),
    });

    route({
      method: 'GET',
      url: '/juntas/:juntaId/mapeo-cargo-categoria',
      permission: 'finanzas.ver',
      summary: 'Listar mapeo contable de cargos a categorias',
      paramsSchema: z.strictObject({ juntaId: id }),
      response: mapeoRespuestaSchema,
      work: (finanzas) => finanzas.listarMapeosCargos(),
    });

    route({
      method: 'PUT',
      url: '/juntas/:juntaId/mapeo-cargo-categoria/:tipoCargo',
      permission: 'finanzas.editar',
      summary: 'Superadmin: Actualizar mapeo de cargo a categoria',
      rootOnly: true,
      paramsSchema: z.strictObject({ juntaId: id, tipoCargo: tipoCargoSchema }),
      body: updateMapeoCargoSchema,
      response: mapeoSchema,
      table: 'mapeo_cargo_categoria',
      action: 'ACTUALIZAR_MAPEO_CARGO',
      cambios: cambiosMapeo,
      work: (finanzas, p, b) => finanzas.actualizarMapeoCargo(p.tipoCargo!, b.categoriaId),
    });

    // ==========================================
    // 5. Informes Financieros
    // ==========================================
    route({
      method: 'GET',
      url: '/juntas/:juntaId/informes/resumen-mensual',
      permission: 'finanzas.ver',
      summary: 'Informe financiero: resumen mensual',
      paramsSchema: z.strictObject({ juntaId: id }),
      query: queryRangoFechasSchema,
      response: resumenesMensualesSchema,
      work: (finanzas, p, _b, q) => finanzas.obtenerResumenMensual(p.juntaId!, q),
    });

    route({
      method: 'GET',
      url: '/juntas/:juntaId/informes/resumen-trimestral',
      permission: 'finanzas.ver',
      summary: 'Informe financiero: resumen trimestral',
      paramsSchema: z.strictObject({ juntaId: id }),
      query: queryTrimestralSchema,
      response: resumenesTrimestralesSchema,
      work: (finanzas, p, _b, q) => finanzas.obtenerResumenTrimestral(p.juntaId!, q),
    });

    route({
      method: 'GET',
      url: '/juntas/:juntaId/informes/gastos-por-categoria',
      permission: 'finanzas.ver',
      summary: 'Informe financiero: gastos agrupados por mes y categoria',
      paramsSchema: z.strictObject({ juntaId: id }),
      query: queryRangoFechasSchema,
      response: gastosCategoriaRespuestaSchema,
      work: (finanzas, p, _b, q) => finanzas.obtenerGastosPorCategoria(p.juntaId!, q),
    });

    route({
      method: 'GET',
      url: '/juntas/:juntaId/informes/recaudacion-por-concepto',
      permission: 'finanzas.ver',
      summary: 'Informe financiero: recaudación agrupada por concepto y fecha',
      paramsSchema: z.strictObject({ juntaId: id }),
      query: queryRangoFechasSchema,
      response: recaudacionRespuestaSchema,
      work: (finanzas, p, _b, q) => finanzas.obtenerRecaudacionPorConcepto(p.juntaId!, q),
    });

    // ==========================================
    // Alias globales (compatibilidad hacia atrás)
    // ==========================================
    route({
      method: 'GET',
      url: '/finanzas/categorias',
      permission: 'finanzas.ver',
      summary: 'Listar categorias financieras (global)',
      query: queryCategoriasSchema,
      response: categoriasRespuestaSchema,
      work: (finanzas, _p, _b, q) => finanzas.listarCategorias(q),
    });

    route({
      method: 'POST',
      url: '/finanzas/categorias',
      permission: 'finanzas.editar',
      summary: 'Superadmin: Crear categoria financiera (global)',
      rootOnly: true,
      body: createCategoriaSchema,
      response: categoriaSchema,
      status: 201,
      table: 'categorias_financieras',
      action: 'CREAR_CATEGORIA_FINANCIERA',
      work: (finanzas, _p, b) => finanzas.crearCategoria(b),
    });

    route({
      method: 'PATCH',
      url: '/finanzas/categorias/:registroId',
      permission: 'finanzas.editar',
      summary: 'Superadmin: Editar categoria financiera (global)',
      rootOnly: true,
      paramsSchema: z.strictObject({ registroId: id }),
      body: updateCategoriaSchema,
      response: categoriaSchema,
      table: 'categorias_financieras',
      action: 'EDITAR_CATEGORIA_FINANCIERA',
      cambios: cambiosCategoria,
      work: (finanzas, p, b) => finanzas.actualizarCategoria(p.registroId!, b),
    });

    route({
      method: 'PATCH',
      url: '/finanzas/categorias/:registroId/estado',
      permission: 'finanzas.editar',
      summary: 'Superadmin: Activar o desactivar categoria financiera (global)',
      rootOnly: true,
      paramsSchema: z.strictObject({ registroId: id }),
      body: estadoCategoriaSchema,
      response: z.null(),
      status: 204,
      table: 'categorias_financieras',
      action: 'ESTADO_CATEGORIA_FINANCIERA',
      cambios: cambiosCategoria,
      work: (finanzas, p, b) => finanzas.cambiarEstadoCategoria(p.registroId!, b.activa),
    });
  });
}
