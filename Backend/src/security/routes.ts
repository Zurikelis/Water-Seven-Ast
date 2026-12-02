import { registerOperacion } from '../modules/operacion/index.js';
import { registerSprint1 } from '../modules/juntas/integrated.routes.js';
import { registerFinanzasRoutes } from '../modules/finanzas/finanzas.routes.js';
import { registerConciliaciones } from '../modules/conciliaciones/index.js';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { AppError } from '../errors/app-error.js';
import { errorResponseSchema } from '../errors/error-schema.js';
import type { SecurityService } from './service.js';
import { knownPermissions } from './policy.js';
import type { ClienteOpenAi } from '../modules/asistente-ia/openai.js';

export type SecurityRuntime = {
  service: SecurityService; secureCookie: boolean; sameSite: 'lax' | 'strict' | 'none';
  allowedOrigins: string[]; rateLimitMax?: number;
};
const id = z.coerce.number().int().positive().max(2147483647);
const dni = z.string().trim().regex(/^\d{13}$/, "El DNI debe contener 13 dígitos");
const password = z.string().min(12).max(128);
const uniqueIds = z.array(z.number().int().positive().max(2147483647)).max(100)
  .refine((ids) => new Set(ids).size === ids.length, 'No se permiten identificadores repetidos');
const message = z.object({ message: z.string() });
const nameFields = { firstName: z.string().trim().min(1).max(150), middleName: z.string().trim().max(150).nullable().optional(), lastName: z.string().trim().min(1).max(150), secondLastName: z.string().trim().max(150).nullable().optional() };
const user = z.object({
  ...nameFields, dni: z.string(), juntaId: z.number(),
  id: z.number(), username: z.string(), email: z.string(), name: z.string(),
  active: z.boolean(), superadmin: z.boolean(), mustChangePassword: z.boolean(),
});
const membership = z.object({
  id: z.number(), name: z.string(), roles: z.array(z.object({ id: z.number(), name: z.string() })), permissions: z.array(z.string()),
});
const sessionResponse = z.object({ accessToken: z.string(), expiresIn: z.number(), user, juntas: z.array(membership) });
const role = z.object({ id: z.number(), code: z.string(), name: z.string(), description: z.string().nullable(), permissions: z.array(z.string()), juntaId: z.number(), active: z.boolean() });
const roleInput = z.strictObject({ juntaId: id, code: z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_.-]{0,29}$/).optional().describe('Opcional: si se omite, se deriva del nombre (slug_j<N>)'), name: z.string().trim().min(1).max(60), description: z.string().trim().max(200).nullable().optional() });
const errors = { 400: errorResponseSchema, 401: errorResponseSchema, 403: errorResponseSchema, 404: errorResponseSchema, 409: errorResponseSchema, 429: errorResponseSchema, 500: errorResponseSchema };
const juntaParams = z.object({ juntaId: id });
const memberParams = z.object({ juntaId: id, usuarioId: id });
const bearerSecurity = [{ bearerAuth: [] }];
const cookieName = 'water7_refresh';

export async function registerSecurity(app: FastifyInstance, runtime: SecurityRuntime, apiPrefix = '', openAi?: ClienteOpenAi) {
  await app.register(cookie);
  await app.register(rateLimit, {
    global: false,
  });
  const service = runtime.service;
  const authLimit = { rateLimit: { max: runtime.rateLimitMax ?? 10, timeWindow: 60_000 } };
  const checkOrigin = (request: FastifyRequest, required: boolean) => {
    const origin = request.headers.origin;
    if ((required && !origin) || (origin && !runtime.allowedOrigins.includes(origin))) {
      throw new AppError('FORBIDDEN', 'Origen no autorizado');
    }
  };
  const identity = async (request: FastifyRequest) => {
    const header = request.headers.authorization;
    if (!header || !/^Bearer [^\s]+$/.test(header)) throw new AppError('UNAUTHORIZED', 'Se requiere un token de acceso');
    return { ...await service.identity(header.slice(7)), ip: request.ip };
  };
  const cookiePath = `${apiPrefix}/auth`;
  const clear = (reply: FastifyReply) => reply.clearCookie(cookieName, { path: cookiePath, httpOnly: true, secure: runtime.secureCookie, sameSite: runtime.sameSite });
  const sessionReply = (reply: FastifyReply, session: Awaited<ReturnType<SecurityService['login']>>) => {
    reply.setCookie(cookieName, session.refreshToken, {
      path: cookiePath, httpOnly: true, secure: runtime.secureCookie,
      sameSite: runtime.sameSite, maxAge: service.settings.sessionSeconds,
    });
    const { refreshToken: _private, ...body } = session;
    return body;
  };
  const routes: FastifyPluginAsyncZod = async (api) => {
    api.addHook('onSend', async (_request, reply) => { reply.header('Cache-Control', 'no-store'); });
    api.post('/auth/login', {
      config: authLimit,
      schema: { tags: ['Autenticación'], summary: 'Iniciar sesión con usuario o correo',
        body: z.strictObject({ login: z.string().trim().min(1).max(120), password: z.string().min(1).max(128) }),
        response: { 200: sessionResponse, ...errors } },
    }, async (request, reply) => {
      checkOrigin(request, false);
      return sessionReply(reply, await service.login(request.body.login, request.body.password, request.ip));
    });
    api.post('/auth/refresh', {
      config: authLimit,
      schema: { tags: ['Autenticación'], summary: 'Rotar refresh cookie; requiere Origin permitido', response: { 200: sessionResponse, ...errors } },
    }, async (request, reply) => {
      checkOrigin(request, true);
      try { return sessionReply(reply, await service.refresh(request.cookies[cookieName] ?? '', request.ip)); }
      catch (error) { clear(reply); throw error; }
    });
    api.post('/auth/logout', {
      schema: { tags: ['Autenticación'], summary: 'Revocar la sesión actual', security: bearerSecurity, response: { 200: message, ...errors } },
    }, async (request, reply) => {
      checkOrigin(request, true);
      clear(reply);
      await service.logout(await identity(request));
      return { message: 'Sesión cerrada' };
    });
    api.get('/auth/me', {
      schema: { tags: ['Autenticación'], summary: 'Cuenta y junta activa', security: bearerSecurity,
        response: { 200: z.object({ user, juntas: z.array(membership) }), ...errors } },
    }, async (request) => service.me(await identity(request)));
    api.patch('/auth/me', {
      schema: { tags: ['Usuarios'], summary: 'Actualizar nombre del perfil propio', security: bearerSecurity,
        body: z.strictObject(nameFields), response: { 200: user, ...errors } },
    }, async (request) => service.updateOwnName(await identity(request), request.body));
    api.post('/auth/change-password', {
      config: authLimit,
      schema: { tags: ['Autenticación'], summary: 'Cambiar contraseña y cerrar todas las sesiones', security: bearerSecurity,
        body: z.strictObject({ currentPassword: z.string().min(1).max(128), newPassword: password }), response: { 200: message, ...errors } },
    }, async (request, reply) => {
      await service.changePassword(await identity(request), request.body.currentPassword, request.body.newPassword);
      clear(reply);
      return { message: 'Contraseña actualizada. Inicie sesión nuevamente.' };
    });
    api.post('/auth/forgot-password', {
      config: authLimit,
      schema: { tags: ['Autenticación'], summary: 'Solicitar recuperación; siempre devuelve el mismo mensaje',
        body: z.strictObject({ email: z.email().max(120) }), response: { 202: message, ...errors } },
    }, async (request, reply) => {
      await service.forgotPassword(request.body.email, request.ip);
      return reply.code(202).send({ message: 'Si la cuenta está disponible, recibirá instrucciones para recuperar el acceso.' });
    });
    api.post('/auth/reset-password', {
      config: authLimit,
      schema: { tags: ['Autenticación'], summary: 'Consumir token de recuperación y cerrar todas las sesiones',
        body: z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/), newPassword: password }), response: { 200: message, ...errors } },
    }, async (request, reply) => {
      await service.resetPassword(request.body.token, request.body.newPassword, request.ip);
      clear(reply);
      return { message: 'Contraseña actualizada. Inicie sesión nuevamente.' };
    });
    api.get('/juntas', {
      schema: { tags: ['Seguridad'], summary: 'Listar juntas accesibles', security: bearerSecurity,
        response: { 200: z.array(z.object({ id: z.number(), name: z.string(), active: z.boolean() })), ...errors } },
    }, async (request) => service.juntas(await identity(request)));
    api.get('/juntas/:juntaId/usuarios', {
      schema: { tags: ['Usuarios'], security: bearerSecurity, params: juntaParams,
        querystring: z.object({ limit: z.coerce.number().int().min(1).max(100).default(25), offset: z.coerce.number().int().min(0).max(1_000_000).default(0) }),
        response: { 200: z.array(user.extend({ roleIds: z.array(z.number()) })), ...errors } },
    }, async (request) => service.listUsers(await identity(request), request.params.juntaId, request.query.limit, request.query.offset));
    api.get('/juntas/:juntaId/usuarios/:usuarioId', {
      schema: { tags: ['Usuarios'], summary: 'Detalle de una cuenta de la junta', security: bearerSecurity, params: memberParams,
        response: { 200: user.extend({ roleIds: z.array(z.number()) }), ...errors } },
    }, async (request) => service.getJuntaUser(await identity(request), request.params.juntaId, request.params.usuarioId));
    api.post('/juntas/:juntaId/usuarios', {
      schema: { tags: ['Usuarios'], summary: 'Crear cuenta en esta junta con contraseña temporal', security: bearerSecurity, params: juntaParams,
        body: z.strictObject({ username: z.string().trim().regex(/^[A-Za-z0-9_.-]{3,50}$/), email: z.email().max(120), ...nameFields,
          dni, password, roleIds: uniqueIds.refine((ids) => ids.length > 0, 'Debe asignar al menos un rol') }), response: { 201: user, ...errors } },
    }, async (request, reply) => reply.code(201).send(await service.createUser(await identity(request), request.params.juntaId, request.body)));
    api.patch('/juntas/:juntaId/usuarios/:usuarioId/estado', {
      schema: { tags: ['Usuarios'], summary: 'Activar/desactivar la cuenta de la junta', security: bearerSecurity, params: memberParams,
        body: z.strictObject({ active: z.boolean() }), response: { 200: message, ...errors } },
    }, async (request) => {
      await service.setAccountState(await identity(request), request.params.juntaId, request.params.usuarioId, request.body.active);
      return { message: 'Estado de cuenta actualizado' };
    });
    api.post('/juntas/:juntaId/usuarios/:usuarioId/reset-password', {
      config: authLimit,
      schema: { tags: ['Usuarios'], summary: 'Asignar contraseña temporal; la cuenta debe cambiarla al ingresar', security: bearerSecurity, params: memberParams,
        body: z.strictObject({ password }), response: { 200: message, ...errors } },
    }, async (request) => {
      await service.resetJuntaUserPassword(await identity(request), request.params.juntaId, request.params.usuarioId, request.body.password);
      return { message: 'Contraseña temporal asignada. La cuenta deberá cambiarla al ingresar.' };
    });
    api.put('/juntas/:juntaId/usuarios/:usuarioId/roles', {
      schema: { tags: ['Usuarios'], summary: 'Reemplazar roles de una cuenta de esta junta', security: bearerSecurity,
        params: memberParams, body: z.strictObject({ roleIds: uniqueIds.refine((ids) => ids.length > 0, 'Debe asignar al menos un rol') }), response: { 200: message, ...errors } },
    }, async (request) => {
      await service.setRoles(await identity(request), request.params.juntaId, request.params.usuarioId, request.body.roleIds);
      return { message: 'Roles actualizados' };
    });
    api.get('/juntas/:juntaId/roles', {
      schema: { tags: ['Roles'], summary: 'Roles de esta junta y capacidades de la política', security: bearerSecurity, params: juntaParams, response: { 200: z.array(role), ...errors } },
    }, async (request) => service.listRoles(await identity(request), request.params.juntaId));
    api.get('/roles', {
      schema: { tags: ['Roles'], summary: 'Superadmin: roles por junta', security: bearerSecurity, response: { 200: z.array(role), ...errors } },
    }, async (request) => service.listRoles(await identity(request)));
    api.post('/roles', {
      schema: { tags: ['Roles'], summary: 'Superadmin: crear rol en una junta', security: bearerSecurity, body: roleInput, response: { 201: z.object({ id: z.number(), code: z.string() }), ...errors } },
    }, async (request, reply) => reply.code(201).send(await service.saveRole(await identity(request), request.body)));
    api.put('/roles/:rolId', {
      schema: { tags: ['Roles'], summary: 'Superadmin: editar nombre y descripción del rol', security: bearerSecurity, params: z.object({ rolId: id }), body: roleInput,
        response: { 200: z.object({ id: z.number(), code: z.string() }), ...errors } },
    }, async (request) => service.saveRole(await identity(request), request.body, request.params.rolId));
    api.patch('/roles/:rolId/estado', {
      schema: { tags: ['Roles'], summary: 'Superadmin: activar o desactivar un rol', security: bearerSecurity, params: z.object({ rolId: id }),
        body: z.strictObject({ active: z.boolean() }), response: { 200: message, ...errors } },
    }, async (request) => {
      await service.setRoleState(await identity(request), request.params.rolId, request.body.active);
      return { message: 'Estado del rol actualizado' };
    });
    api.get('/permisos', {
      schema: { tags: ['Roles'], summary: 'Superadmin: política de permisos de solo lectura', security: bearerSecurity,
        response: { 200: z.array(z.object({ id: z.number(), code: z.string(), description: z.string().nullable() })), ...errors } },
    }, async (request) => service.permissions(await identity(request)));
    api.put('/roles/:rolId/permisos', {
      schema:{tags:['Roles'],summary:'Reemplazar permisos sin escalada; invalida sesiones del rol',security:bearerSecurity,
        params:z.strictObject({rolId:id}),body:z.strictObject({permisos:z.array(z.string().regex(/^[a-z]+\.[a-z_]+$/)).max(knownPermissions.length)}),response:{200:message,...errors}},
    },async request => {
      await service.setRolePermissions(await identity(request),request.params.rolId,request.body.permisos);
      return {message:'Permisos actualizados. Los usuarios con este rol deberán iniciar sesión de nuevo'};
    });
    api.get('/usuarios', {
      schema: { tags: ['Usuarios'], summary: 'Superadmin: cuentas globales', security: bearerSecurity,
        querystring: z.object({ limit: z.coerce.number().int().min(1).max(100).default(25), offset: z.coerce.number().int().min(0).max(1_000_000).default(0) }),
        response: { 200: z.array(user), ...errors } },
    }, async (request) => service.listAccounts(await identity(request), request.query.limit, request.query.offset));
    api.patch('/usuarios/:usuarioId', {
      schema: { tags: ['Usuarios'], summary: 'Superadmin: editar cuenta global y revocar sus sesiones', security: bearerSecurity, params: z.object({ usuarioId: id }),
        body: z.strictObject({ username: z.string().trim().regex(/^[A-Za-z0-9_.-]{3,50}$/).optional(), email: z.email().max(120).optional(),
          dni: dni.optional(), firstName: nameFields.firstName.optional(), middleName: nameFields.middleName, lastName: nameFields.lastName.optional(), secondLastName: nameFields.secondLastName, active: z.boolean().optional() })
          .refine((body) => Object.keys(body).length > 0, 'Debe indicar al menos un cambio'), response: { 200: user, ...errors } },
    }, async (request) => service.updateAccount(await identity(request), request.params.usuarioId, request.body));
    api.patch('/juntas/:juntaId/usuarios/:usuarioId', {
      schema: { tags: ['Usuarios'], summary: 'Editar cuenta de la junta y revocar sus sesiones', security: bearerSecurity, params: memberParams,
        body: z.strictObject({ username: z.string().trim().regex(/^[A-Za-z0-9_.-]{3,50}$/).optional(), email: z.email().max(120).optional(),
          dni: dni.optional(), firstName: nameFields.firstName.optional(), middleName: nameFields.middleName, lastName: nameFields.lastName.optional(), secondLastName: nameFields.secondLastName, active: z.boolean().optional() })
          .refine((body) => Object.keys(body).length > 0, 'Debe indicar al menos un cambio'), response: { 200: user, ...errors } },
    }, async (request) => service.updateJuntaUser(await identity(request), request.params.juntaId, request.params.usuarioId, request.body));
  };
await app.register(routes);
await registerSprint1(app, service);
await registerOperacion(app, service, openAi);
await registerFinanzasRoutes(app, service);
registerConciliaciones(app, service);
}
