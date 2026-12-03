import { z } from 'zod';
import { AppError } from '../../errors/app-error.js';
import { errorResponseSchema } from '../../errors/error-schema.js';
import type { SecurityService } from '../../security/service.js';
import type { GuardedRoute } from '../operacion/operacion.route.js';
import { AsistenteIaRepository } from './asistente-ia.repository.js';
import {
  consultaIaRespuestaSchema, consultaIaSchema, conversacionIaParamsSchema, detalleConversacionIaSchema,
  listaConversacionesIaQuerySchema, listaConversacionesIaSchema, respuestaIaSchema,
  type ConsultaIaRespuesta, type MotivoRechazo, type RespuestaIa, type TurnoIa,
} from './asistente-ia.schema.js';
import type { ClienteOpenAi } from './openai.js';

const mensajes = {
  fuera_de_alcance: 'No puedo responder eso. Pregúntame «¿qué puedo consultar?» para ver lo que tu rol puede consultar.',
  sin_permiso: 'Tu rol no tiene el permiso necesario para consultar estos datos.',
  argumentos_invalidos: 'No se pudo interpretar la consulta. Si indicas un período, usa fechas válidas en orden, hasta hoy y con un máximo de 366 días.',
} satisfies Record<MotivoRechazo, string>;

// Capacidades por módulo: cada rol solo ve y consulta las de los permisos que su junta le asignó (V23, V76).
const CAPACIDADES = [
  { codigo: 'IA-01', herramienta: 'ia01_resumen_abonados', permiso: 'abonados.ver', nombre: 'Abonados', ejemplo: '«¿Cuántos abonados activos hay?»' },
  { codigo: 'IA-02', herramienta: 'ia02_estado_cuentas', permiso: 'cobros.ver', nombre: 'Estado de cuentas', ejemplo: '«¿Cuántos abonados están en mora?»' },
  { codigo: 'IA-03', herramienta: 'ia03_recaudacion', permiso: 'cobros.ver', nombre: 'Recaudación', ejemplo: '«¿Cuánto se recaudó este mes?»' },
  { codigo: 'IA-04', herramienta: 'ia04_reclamos', permiso: 'reclamos.ver', nombre: 'Reclamos', ejemplo: '«¿Cuántos reclamos están abiertos?»' },
  { codigo: 'IA-05', herramienta: 'ia05_servicio', permiso: 'servicio.ver', nombre: 'Servicio', ejemplo: '«¿Hay interrupciones o mantenimientos pendientes?»' },
] as const;

// Texto para la persona: fecha civil dd/mm/aaaa y dinero con separador de miles, sin aritmética con Number (RULES §7.2).
const fechaCivil = (iso: string) => iso.split('-').reverse().join('/');
const lempiras = (monto: string) => {
  const [enteros, decimales] = monto.replace('-', '').split('.');
  return `${monto.startsWith('-') ? '-' : ''}L ${enteros!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${decimales}`;
};

function rechazo(motivo: MotivoRechazo, mensaje = mensajes[motivo]): TurnoIa {
  return { texto: mensaje, respuesta: { tipo: 'rechazo', motivo, mensaje } };
}

function verificarSuperadmin(superadmin: boolean) {
  if (superadmin) throw new AppError('FORBIDDEN', 'El superadministrador no tiene acceso al asistente de IA');
}

async function resolverTurno(repo: AsistenteIaRepository, juntaId: number, permisos: readonly string[],
  seleccion: Awaited<ReturnType<ClienteOpenAi['seleccionar']>>): Promise<TurnoIa> {
  if (seleccion.nombre === 'fuera_de_alcance' || seleccion.nombre === 'argumentos_invalidos') {
    return rechazo(seleccion.nombre);
  }
  if (seleccion.nombre === 'ia00_ayuda') {
    const capacidades = CAPACIDADES.filter(c => permisos.includes(c.permiso));
    const texto = capacidades.length
      ? `Según los permisos de tu rol, puedo ayudarte con:\n${capacidades.map(c => `• ${c.nombre}: ${c.ejemplo}`).join('\n')}`
      : 'Tu rol aún no tiene permisos de consulta en ningún módulo. Pide al administrador de tu junta que te los asigne.';
    return { texto, respuesta: { tipo: 'ayuda', codigo: 'IA-00', capacidades: capacidades.map(c => c.codigo) } };
  }
  const permiso = CAPACIDADES.find(c => c.herramienta === seleccion.nombre)!.permiso;
  if (!permisos.includes(permiso)) return rechazo('sin_permiso');

  switch (seleccion.nombre) {
    case 'ia01_resumen_abonados': {
      const resumen = await repo.abonados(juntaId);
      const { total, activos, inactivos, fechaConsulta } = resumen;
      return {
        texto: `Al ${fechaCivil(fechaConsulta)}, hay ${total} abonados registrados (${activos} activos y ${inactivos} inactivos).`,
        respuesta: { tipo: 'abonados', codigo: 'IA-01', ...resumen },
      };
    }
    case 'ia02_estado_cuentas': {
      const resumen = await repo.cuentas(juntaId);
      const { alDia, enMora, poblacion, fechaCorte } = resumen;
      return {
        texto: `Al ${fechaCivil(fechaCorte)}, de ${poblacion} abonados activos, ${alDia} están al día y ${enMora} en mora.`,
        respuesta: { tipo: 'cuentas', codigo: 'IA-02', ...resumen },
      };
    }
    case 'ia04_reclamos': {
      const resumen = await repo.reclamos(juntaId);
      const { abiertos, enProceso, resueltos, rechazados, fechaConsulta } = resumen;
      return {
        texto: `Al ${fechaCivil(fechaConsulta)}, entre reclamos, solicitudes y consultas hay ${abiertos} abiertos y ${enProceso} en proceso; ${resueltos} resueltos y ${rechazados} rechazados en total.`,
        respuesta: { tipo: 'reclamos', codigo: 'IA-04', ...resumen },
      };
    }
    case 'ia05_servicio': {
      const resumen = await repo.servicio(juntaId);
      const { mantenimientosPendientes, mantenimientosEnProceso, interrupcionesActivas, fechaConsulta } = resumen;
      return {
        texto: `Al ${fechaCivil(fechaConsulta)}, hay ${mantenimientosPendientes} mantenimientos pendientes, ${mantenimientosEnProceso} en proceso y ${interrupcionesActivas} interrupciones del servicio activas.`,
        respuesta: { tipo: 'servicio', codigo: 'IA-05', ...resumen },
      };
    }
    case 'ia03_recaudacion': {
      const { desde, hasta } = seleccion.argumentos;
      const resumen = await repo.recaudacion(juntaId, desde, hasta);
      return {
        texto: `Entre el ${fechaCivil(desde)} y el ${fechaCivil(hasta)} se recaudaron ${lempiras(resumen.monto)} en ${resumen.pagosValidos} pagos válidos.`,
        respuesta: { tipo: 'recaudacion', codigo: 'IA-03', desde, hasta, moneda: 'HNL', ...resumen },
      };
    }
  }
}

const permisosPorRespuesta = {
  abonados: 'abonados.ver',
  cuentas: 'cobros.ver',
  recaudacion: 'cobros.ver',
  reclamos: 'reclamos.ver',
  servicio: 'servicio.ver',
} satisfies Record<Exclude<RespuestaIa['tipo'], 'rechazo' | 'ayuda'>, string>;

export function asistenteIaRoutes(route: GuardedRoute, service: SecurityService, openAi?: ClienteOpenAi) {
  const opciones = { permission: 'ia.consultar', tag: 'Asistente IA', forbidInactiveAccount: true };
  const conversaciones = '/juntas/:juntaId/asistente-ia/conversaciones';
  route({
    ...opciones,
    method: 'POST', url: '/juntas/:juntaId/asistente-ia/consultas',
    summary: 'Consultar indicadores de la junta en lenguaje natural',
    body: consultaIaSchema, response: consultaIaRespuestaSchema,
    rateLimitPerUser: { max: 20, timeWindow: 60_000 },
    serviceErrors: { 502: errorResponseSchema, 503: errorResponseSchema },
    work: async ({ actor, juntaId, tx }, { pregunta, conversacionId }) => {
      verificarSuperadmin(actor.superadmin);
      const repo = new AsistenteIaRepository(tx.connection);
      if (conversacionId) await repo.verificarConversacion({ juntaId, usuarioId: actor.id }, conversacionId);
      if (!openAi) throw new AppError('ASISTENTE_IA_NO_CONFIGURADO', 'El asistente de IA no está configurado');
      const hoy = await repo.hoy();
      return { openAi, juntaId, pregunta, hoy, conversacionId };
    },
    // La llamada al proveedor no mantiene abierta una transacción ni conserva los permisos de la primera.
    afterCommit: async ({ openAi: cliente, juntaId, pregunta, hoy, conversacionId }, identity): Promise<ConsultaIaRespuesta> => {
      const seleccion = await cliente.seleccionar(pregunta, hoy);
      return service.withActor(identity, async (tx, actor) => {
        await tx.authorize(actor, juntaId, 'ia.consultar');
        verificarSuperadmin(actor.superadmin);
        const repo = new AsistenteIaRepository(tx.connection);
        const propietario = { juntaId, usuarioId: actor.id };
        // Mantiene la conversación bloqueada frente a DELETE y la purga hasta guardar el turno.
        if (conversacionId) await repo.verificarConversacion(propietario, conversacionId, true);
        const membresia = (await tx.memberships(actor.id)).find(junta => junta.id === juntaId);
        const turno = await resolverTurno(repo, juntaId, membresia?.permissions ?? [], seleccion);
        return { conversacionId: await repo.guardarTurno(propietario, conversacionId, pregunta, turno), ...turno };
      }, false, { forbidInactiveAccount: true });
    },
  });

  route({
    ...opciones, method: 'GET', url: conversaciones, summary: 'Listar mis conversaciones del asistente de IA',
    query: listaConversacionesIaQuerySchema, response: listaConversacionesIaSchema,
    work: async ({ actor, juntaId, tx }, _body, { limit, offset }) => {
      verificarSuperadmin(actor.superadmin);
      return new AsistenteIaRepository(tx.connection).listar({ juntaId, usuarioId: actor.id }, limit, offset);
    },
  });

  route({
    ...opciones, method: 'GET', url: `${conversaciones}/:conversacionId`, summary: 'Leer mi conversación del asistente de IA',
    params: conversacionIaParamsSchema, response: detalleConversacionIaSchema,
    work: async ({ actor, juntaId, tx }, _body, _query, { conversacionId }) => {
      verificarSuperadmin(actor.superadmin);
      const chat = await new AsistenteIaRepository(tx.connection).detalle({ juntaId, usuarioId: actor.id }, conversacionId);
      const membresia = (await tx.memberships(actor.id)).find(junta => junta.id === juntaId);
      const mensajes = chat.mensajes.map(mensaje => {
        if (mensaje.rol === 'usuario') return { ...mensaje, respuesta: null };
        const validacion = respuestaIaSchema.safeParse(mensaje.respuesta);
        if (!validacion.success) throw new AppError('INTERNAL_ERROR', 'No se pudo leer la respuesta del asistente de IA');
        const respuesta = validacion.data;
        if (respuesta.tipo !== 'rechazo' && respuesta.tipo !== 'ayuda' && !membresia?.permissions.includes(permisosPorRespuesta[respuesta.tipo])) {
          return { ...mensaje, ...rechazo('sin_permiso', 'Ya no tienes permiso para ver este dato.') };
        }
        return { ...mensaje, respuesta };
      });
      return { ...chat, mensajes };
    },
  });

  route({
    ...opciones, method: 'DELETE', url: `${conversaciones}/:conversacionId`, summary: 'Borrar mi conversación del asistente de IA',
    params: conversacionIaParamsSchema, response: z.null(), status: 204,
    work: async ({ actor, juntaId, tx }, _body, _query, { conversacionId }) => {
      verificarSuperadmin(actor.superadmin);
      await new AsistenteIaRepository(tx.connection).borrar({ juntaId, usuarioId: actor.id }, conversacionId);
    },
  });
}
