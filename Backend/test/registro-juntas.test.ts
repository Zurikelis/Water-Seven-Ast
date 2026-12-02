import { afterAll, afterEach, beforeAll, beforeEach, expect, it,vi } from 'vitest';
import type { FastifyInstance,HTTPMethods } from 'fastify';
import type { SecurityService } from '../src/security/service.js';
import { buildApp } from '../src/app.js';
import { testConfig } from './helpers.js';
import { createRegistroMailer,RegistroService,type ApprovalMail } from '../src/modules/registro/registro.service.js';
import nodemailer from 'nodemailer';
import { loadConfig } from '../src/config/env.js';
import { startFixture, type Fixture } from './helpers-integration.js';
let f: Fixture;
let active: FastifyInstance;
let security: SecurityService;
let delivered: ApprovalMail[];
let mailFails: boolean;
beforeAll(async () => { f = await startFixture((_app,service) => { security=service; }); },60000);
beforeEach(async () => {
  await f.reset();
  delivered=[];
  mailFails=false;
  const runtime = { service: security, secureCookie: false, sameSite: 'lax' as const, allowedOrigins: ['http://localhost:5173'], rateLimitMax: 1000 };
  const mailer={ async sendApproval(message: ApprovalMail) {
    await security.repository.transaction(async tx => {
      const row=(await tx.rows<{ estado: string }>('SELECT estado FROM solicitudes_registro_junta WHERE correo=$1',[message.correo]))[0]!;
      expect(row.estado).toBe('aprobada');
    });
    if (mailFails) throw new Error('Transporte simulado no disponible');
    delivered.push(message);
  } };
  active=await buildApp(testConfig(),{ security: runtime,registroMailer: mailer });
  await active.ready();
});
afterEach(async () => { await active?.close(); });
afterAll(async () => { await f?.close(); });

it('E4: disponibilidad pública siempre activa con seguridad y no revela solicitudes',async()=>{
  const response=await active.inject('/registro-juntas/disponibilidad');
  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({disponible:true});
  const sinSeguridad=await buildApp(testConfig());
  try { expect((await sinSeguridad.inject('/registro-juntas/disponibilidad')).statusCode).toBe(404); } finally { await sinSeguridad.close(); }
});

it('T1: sin interruptor de entorno, rutas y OpenAPI siempre presentes y tabla del DBA en el snapshot', async () => {
  expect('registroJuntasHabilitado' in loadConfig({ REGISTRO_JUNTAS_HABILITADO: 'false' })).toBe(false);
  const spec = (await active.inject('/docs/json')).json();
  expect(spec.paths['/registro-juntas']?.post).toBeDefined();
  expect((await active.inject({ method: 'POST', url: '/registro-juntas', payload: {} })).statusCode).toBe(400);
  expect((await f.db.query<{ tabla: string }>("SELECT to_regclass('public.solicitudes_registro_junta')::text AS tabla")).rows[0]!.tabla).toBe('solicitudes_registro_junta');
});

const input = () => ({ junta: { nombre: 'Agua Nueva', direccion: 'Centro', telefono: '99990000', correo: 'junta@example.test' },
  solicitante: { primerNombre: 'Ana', primerApellido: 'Lopez', correo: 'ana.nueva@example.test' } });
const submit = (body = input(), remoteAddress = '192.0.2.1') => active.inject({ method: 'POST', url: '/registro-juntas', payload: body, remoteAddress });

it('T2: solicitud pública genérica, duplica sin crear nada y nunca crea cuentas/juntas', async () => {
  const first=await submit();
  expect(first.statusCode,first.body).toBe(202);
  expect(first.headers['cache-control']).toBe('no-store');
  const duplicates=[input(),{ ...input(),solicitante: { ...input().solicitante,correo: 'ANA.NUEVA@example.test' } }];
  const existing=(await f.db.query<{ correo: string; nombre: string }>('SELECT u.correo,j.nombre FROM usuarios u JOIN juntas j USING(junta_id) WHERE usuario_id=2')).rows[0]!;
  duplicates.push({ ...input(),solicitante: { ...input().solicitante,correo: existing.correo } });
  duplicates.push({ ...input(),junta: { ...input().junta,nombre: existing.nombre },solicitante: { ...input().solicitante,correo: 'otra@example.test' } });
  for (const [index,body] of duplicates.entries()) {
    const result=await submit(body,`192.0.2.${index+2}`);
    expect(result.statusCode).toBe(202);
    expect(result.json()).toEqual(first.json());
  }
  expect((await f.db.query('SELECT count(*)::int AS n FROM solicitudes_registro_junta')).rows).toEqual([{ n: 1 }]);
  expect((await f.db.query("SELECT 1 FROM juntas WHERE nombre='Agua Nueva'")).rows).toEqual([]);
  expect((await f.db.query("SELECT 1 FROM usuarios WHERE correo='ana.nueva@example.test'")).rows).toEqual([]);
});

it('T2: límite público de tres por hora y cuarta petición 429 estándar', async () => {
  for (let index=0;index<3;index++) expect((await submit(input(),'192.0.2.50')).statusCode).toBe(202);
  const limited=await submit(input(),'192.0.2.50');
  expect(limited.statusCode).toBe(429);
  expect(limited.json().error.code).toBe('TOO_MANY_REQUESTS');
});

it('T2: entradas estrictas y sin eco de correo ni contraseña', async () => {
  const body={ ...input(),password: 'dato-que-no-se-acepta',solicitante: { ...input().solicitante,correo: 'privado-invalido' } };
  const result=await active.inject({ method: 'POST',url: '/registro-juntas',payload: body });
  expect(result.statusCode).toBe(400);
  expect(result.body).not.toContain(body.password);
  expect(result.body).not.toContain(body.solicitante.correo);
});

const get = (url: string, token?: string) => active.inject({ url,headers: token ? { authorization: `Bearer ${token}` } : {} });
it('T3: lista y detalle globales solo de superadmin, filtros, total y pendientes antiguas primero', async () => {
  await submit();
  await submit({ ...input(),junta: { ...input().junta,nombre: 'Otra' },solicitante: { ...input().solicitante,correo: 'otra@example.test' } });
  await f.db.exec("UPDATE solicitudes_registro_junta SET estado='rechazada',motivo_rechazo='Prueba',resuelto_por=1,resuelto_en=now() WHERE solicitud_id=1");
  const root=await f.token('demo.root');
  const list=await get('/solicitudes-registro',root);
  expect(list.statusCode,list.body).toBe(200);
  expect(list.json().items.map((s: { solicitudId: number }) => s.solicitudId)).toEqual([2,1]);
  expect((await get('/solicitudes-registro?estado=pendiente&q=otra&offset=99',root)).json()).toEqual({ items: [],total: 1 });
  const detail=await get('/solicitudes-registro/2',root);
  expect(detail.json()).toMatchObject({ solicitudId: 2,junta: { nombre: 'Otra' },solicitante: { correo: 'otra@example.test' },estado: 'pendiente',juntaId: null,resueltoPor: null,resueltoEn: null,motivoRechazo: null });
  expect((await get('/solicitudes-registro/9999',root)).statusCode).toBe(404);
  expect((await get('/solicitudes-registro?estado=otro',root)).statusCode).toBe(400);
});

it('T3: lecturas sin sesión 401, admin/otra junta/rol desconocido 403 y cuenta inactiva 401', async () => {
  for (const url of ['/solicitudes-registro','/solicitudes-registro/1']) {
    expect((await get(url)).statusCode).toBe(401);
    for (const user of ['demo.admin_a','demo.admin_b','demo.tesorero']) expect((await get(url,await f.token(user))).statusCode).toBe(403);
  }
  const root=await f.token('demo.root');
  await f.db.query("UPDATE usuarios SET estado='inactivo' WHERE usuario='demo.root'");
  expect((await get('/solicitudes-registro',root)).statusCode).toBe(401);
});

const resolveRequest = (action: 'aprobacion' | 'rechazo',token: string,id=1,payload: object=action==='aprobacion' ? {dni:'0801199900099'} : {}) => active.inject({ method: 'POST',url: `/solicitudes-registro/${id}/${action}`,headers: { authorization: `Bearer ${token}` },payload });

it('T4: aprobación única crea junta/administrador, correo tras commit, cambio obligatorio y aislamiento', async () => {
  await submit();
  const root=await f.token('demo.root');
  const response=await resolveRequest('aprobacion',root);
  expect(response.statusCode,response.body).toBe(200);
  const { juntaId }=response.json();
  expect(response.json()).toMatchObject({ correoEnviado: true,solicitud: { estado: 'aprobada',juntaId,resueltoPor: 1 } });
  expect(delivered).toHaveLength(1);
  const mail=delivered[0]!;
  expect(response.body).not.toContain(mail.passwordTemporal);
  const saved=(await f.db.query<{ contrasena_hash: string; debe_cambiar_password: boolean; junta_id: number }>('SELECT contrasena_hash,debe_cambiar_password,junta_id FROM usuarios WHERE correo=$1',[mail.correo])).rows[0]!;
  expect(saved.debe_cambiar_password).toBe(true);
  expect(saved.junta_id).toBe(juntaId);
  const audit=JSON.stringify((await f.db.query("SELECT detalle FROM bitacora WHERE accion='APROBAR_REGISTRO_JUNTA'")).rows);
  expect(audit).not.toContain(mail.passwordTemporal);
  expect(audit).not.toContain(saved.contrasena_hash);
  const login=await active.inject({ method: 'POST',url: '/auth/login',payload: { login: mail.usuario,password: mail.passwordTemporal } });
  expect(login.statusCode,login.body).toBe(200);
  expect(login.json().user).toMatchObject({ mustChangePassword: true,superadmin: false,juntaId });
  expect(login.json().juntas.map((j: { id: number }) => j.id)).toEqual([juntaId]);
  expect((await get('/juntas',login.json().accessToken)).statusCode).toBe(403);
  const change=await active.inject({ method: 'POST',url: '/auth/change-password',headers: { authorization: `Bearer ${login.json().accessToken}` },payload: { currentPassword: mail.passwordTemporal,newPassword: 'Nueva.segura.Prueba.2026!' } });
  expect(change.statusCode).toBe(200);
  const again=await active.inject({ method: 'POST',url: '/auth/login',payload: { login: mail.usuario,password: 'Nueva.segura.Prueba.2026!' } });
  expect(again.statusCode).toBe(200);
  expect((await get('/juntas',again.json().accessToken)).json()).toEqual([expect.objectContaining({ id: juntaId })]);
  expect((await get('/juntas/1/usuarios',again.json().accessToken)).statusCode).toBe(403);
  expect((await resolveRequest('aprobacion',root)).statusCode).toBe(409);
  expect(delivered).toHaveLength(1);
});

it('T4: fallo de usuario o auditoría revierte todo; fallo de correo conserva aprobación y avisa', async () => {
  await submit();
  const root=await f.token('demo.root');
  for (const table of ['usuarios','bitacora']) {
    await f.db.exec(`CREATE FUNCTION reject_registration_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      ${table === 'bitacora' ? "IF NEW.accion='APROBAR_REGISTRO_JUNTA' THEN RAISE EXCEPTION 'audit unavailable'; END IF;" : "RAISE EXCEPTION 'user unavailable';"} RETURN NEW; END; $$;
      CREATE TRIGGER reject_registration_test BEFORE INSERT ON ${table} FOR EACH ROW EXECUTE FUNCTION reject_registration_test();`);
    try { expect((await resolveRequest('aprobacion',root)).statusCode).toBe(500); }
    finally { await f.db.exec(`DROP TRIGGER reject_registration_test ON ${table}; DROP FUNCTION reject_registration_test();`); }
    expect((await f.db.query("SELECT 1 FROM juntas WHERE nombre='Agua Nueva'")).rows).toEqual([]);
    expect((await f.db.query("SELECT 1 FROM usuarios WHERE correo='ana.nueva@example.test'")).rows).toEqual([]);
    expect((await f.db.query('SELECT estado FROM solicitudes_registro_junta')).rows).toEqual([{ estado: 'pendiente' }]);
    expect(delivered).toHaveLength(0);
  }
  mailFails=true;
  const approved=await resolveRequest('aprobacion',root);
  expect(approved.statusCode,approved.body).toBe(200);
  expect(approved.json()).toMatchObject({ correoEnviado: false,solicitud: { estado: 'aprobada' },aviso: expect.stringContaining('correo pendiente') });
});

it('T4: conflicto de correo, nombre o usuario deja la solicitud pendiente y ningún estado parcial', async () => {
  for (const conflict of ['correo','nombre','usuario']) {
    await f.reset();
    await submit(input(),`192.0.2.${30+['correo','nombre','usuario'].indexOf(conflict)}`);
    if (conflict === 'correo') await f.db.exec("UPDATE usuarios SET correo='ana.nueva@example.test' WHERE usuario_id=2");
    if (conflict === 'nombre') await f.db.exec("INSERT INTO juntas(nombre) VALUES('Agua Nueva')");
    if (conflict === 'usuario') await f.db.exec("INSERT INTO usuarios(junta_id,usuario,correo,primer_nombre,primer_apellido,contrasena_hash,dni) SELECT 1,'ADMIN_J'||(SELECT CASE WHEN is_called THEN last_value+1 ELSE last_value END FROM juntas_junta_id_seq)::text,'conflict@example.test','Prueba','Conflicto',contrasena_hash,'0801199900098' FROM usuarios WHERE usuario_id=2");
    const before=(await f.db.query('SELECT count(*)::int AS n FROM juntas')).rows;
    const result=await resolveRequest('aprobacion',await f.token('demo.root'));
    expect(result.statusCode,result.body).toBe(409);
    expect((await f.db.query('SELECT count(*)::int AS n FROM juntas')).rows).toEqual(before);
    expect((await f.db.query('SELECT estado FROM solicitudes_registro_junta')).rows).toEqual([{ estado: 'pendiente' }]);
  }
});

it('T4: dos superadmins distintos aprueban simultáneamente una sola vez', async () => {
  await submit();
  const other=(await f.db.query<{ id: number }>("INSERT INTO usuarios(junta_id,usuario,correo,primer_nombre,primer_apellido,contrasena_hash,debe_cambiar_password,dni) SELECT 1,'race.root','race.root@example.test','Otro','Root',contrasena_hash,false,'0801199900097' FROM usuarios WHERE usuario_id=1 RETURNING usuario_id AS id")).rows[0]!.id;
  await f.db.query('INSERT INTO usuarios_roles(usuario_id,junta_id,rol_id) VALUES($1,1,1)',[other]);
  const tokens=await Promise.all([f.token('demo.root'),f.token('race.root')]);
  const results=await Promise.all(tokens.map(token => resolveRequest('aprobacion',token)));
  expect(results.map(r => r.statusCode).sort()).toEqual([200,409]);
  expect((await f.db.query("SELECT count(*)::int AS n FROM juntas WHERE nombre='Agua Nueva'")).rows).toEqual([{ n: 1 }]);
  expect((await f.db.query("SELECT count(*)::int AS n FROM bitacora WHERE accion='APROBAR_REGISTRO_JUNTA'")).rows).toEqual([{ n: 1 }]);
  expect(delivered).toHaveLength(1);
});

it('T5: rechazo exige motivo, solo pendiente, audita y no crea cuentas ni juntas', async () => {
  await submit();
  const root=await f.token('demo.root');
  expect((await resolveRequest('rechazo',root,1,{})).statusCode).toBe(400);
  const result=await resolveRequest('rechazo',root,1,{ motivo: 'Datos incompletos' });
  expect(result.statusCode,result.body).toBe(200);
  expect(result.json()).toMatchObject({ estado: 'rechazada',motivoRechazo: 'Datos incompletos',resueltoPor: 1,juntaId: null });
  expect((await resolveRequest('rechazo',root,1,{ motivo: 'Otra vez' })).statusCode).toBe(409);
  expect((await resolveRequest('aprobacion',root)).statusCode).toBe(409);
  expect((await f.db.query("SELECT 1 FROM juntas WHERE nombre='Agua Nueva'")).rows).toEqual([]);
  expect((await f.db.query("SELECT count(*)::int AS n FROM bitacora WHERE accion='RECHAZAR_REGISTRO_JUNTA' AND junta_id IS NULL")).rows).toEqual([{ n: 1 }]);
  expect(delivered).toHaveLength(0);
  expect((await submit()).statusCode).toBe(202);
  expect((await f.db.query('SELECT estado FROM solicitudes_registro_junta ORDER BY solicitud_id')).rows).toEqual([{ estado: 'rechazada' },{ estado: 'pendiente' }]);
});

it('T5: fallo de auditoría revierte el rechazo y conserva pendiente', async () => {
  await submit();
  const root=await f.token('demo.root');
  await f.db.exec(`CREATE FUNCTION reject_registration_rejection() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.accion='RECHAZAR_REGISTRO_JUNTA' THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_registration_rejection BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_registration_rejection();`);
  try { expect((await resolveRequest('rechazo',root,1,{ motivo: 'Prueba' })).statusCode).toBe(500); }
  finally { await f.db.exec('DROP TRIGGER reject_registration_rejection ON bitacora; DROP FUNCTION reject_registration_rejection();'); }
  expect((await f.db.query('SELECT estado,resuelto_por,resuelto_en,motivo_rechazo FROM solicitudes_registro_junta')).rows).toEqual([{ estado: 'pendiente',resuelto_por: null,resuelto_en: null,motivo_rechazo: null }]);
});

it('T6: matriz negativa de cuatro rutas privadas, sin privilegios por junta ni rol desconocido', async () => {
  const routes: [HTTPMethods,string,object?][]=[['GET','/solicitudes-registro'],['GET','/solicitudes-registro/1'],['POST','/solicitudes-registro/1/aprobacion',{dni:'0801199900099'}],['POST','/solicitudes-registro/1/rechazo',{ motivo: 'Prueba' }]];
  const root=await f.token('demo.root');
  const other=await Promise.all(['demo.admin_a','demo.admin_b','demo.tesorero'].map(user => f.token(user)));
  for (const [method,url,payload] of routes) {
    const call=(token?: string,path=url,body=payload) => active.inject({ method,url: path,...(body ? { payload: body } : {}),headers: token ? { authorization: `Bearer ${token}` } : {} });
    expect((await call()).statusCode).toBe(401);
    for (const token of other) expect((await call(token)).statusCode).toBe(403);
    const invalid=url.includes('/1') ? url.replace('/1','/0') : url+'?offset=-1';
    expect((await call(root,invalid)).statusCode).toBe(400);
    if (payload) expect((await call(root,url,{ ...payload,ajeno: true })).statusCode).toBe(400);
    if (url.includes('/1')) expect((await call(root,url.replace('/1','/9999'))).statusCode).toBe(404);
  }
  await f.db.exec("UPDATE usuarios SET estado='inactivo' WHERE usuario='demo.root'");
  for (const [method,url,payload] of routes) expect((await active.inject({ method,url,headers: { authorization: `Bearer ${root}` },...(payload ? { payload } : {}) })).statusCode).toBe(401);
});

it('T6: registra exactamente seis operaciones con seguridad, con prefijo, y ninguna sin ella', async () => {
  const count=(spec: { paths: Record<string,object> }) => Object.values(spec.paths).flatMap(methods => Object.keys(methods).filter(m => ['get','post','put','patch','delete','head','options'].includes(m))).length;
  const runtime={ service: security,secureCookie: false,sameSite: 'lax' as const,allowedOrigins: ['http://localhost:5173'] };
  const rutas=[['/registro-juntas/disponibilidad','get'],['/registro-juntas','post'],['/solicitudes-registro','get'],['/solicitudes-registro/{solicitudId}','get'],['/solicitudes-registro/{solicitudId}/aprobacion','post'],['/solicitudes-registro/{solicitudId}/rechazo','post']] as const;
  const sinSeguridad=await buildApp(testConfig());
  const conSeguridad=await buildApp(testConfig(),{ security: runtime });
  const prefixed=await buildApp({ ...testConfig(),apiPrefix: '/api' },{ security: runtime });
  try {
    const sin=(await sinSeguridad.inject('/docs/json')).json();
    const con=(await conSeguridad.inject('/docs/json')).json();
    const pref=(await prefixed.inject('/api/docs/json')).json();
    for (const [url,method] of rutas) {
      expect(sin.paths[url]).toBeUndefined();
      expect(con.paths[url]?.[method]).toBeDefined();
      expect(pref.paths['/api'+url]?.[method]).toBeDefined();
      expect(con.paths[url][method].security ?? null).toEqual(url.startsWith('/solicitudes-registro') ? [{ bearerAuth: [] }] : null);
    }
    expect(count(pref)).toBe(count(con));
    expect((await prefixed.inject({ method: 'POST',url: '/api/registro-juntas',payload: input() })).statusCode).toBe(202);
    expect((await prefixed.inject({ method: 'POST',url: '/registro-juntas',payload: input() })).statusCode).toBe(404);
    expect((await prefixed.inject('/health')).statusCode).toBe(200);
  } finally { await sinSeguridad.close();await conSeguridad.close();await prefixed.close(); }
});

it('T6: datos mínimos y aprobación sin cuerpo, sin aceptar query ajeno ni cuerpo excesivo', async () => {
  const body={ junta: { nombre: 'Mínima' },solicitante: { primerNombre: 'Ana',primerApellido: 'Lopez',correo: 'minima@example.test' } };
  expect((await active.inject({ method: 'POST',url: '/registro-juntas',payload: body })).statusCode).toBe(202);
  const root=await f.token('demo.root');
  const approved=await active.inject({ method: 'POST',url: '/solicitudes-registro/1/aprobacion',headers: { authorization: `Bearer ${root}` } });
  expect(approved.statusCode,approved.body).toBe(400);
  expect((await resolveRequest('aprobacion',root)).statusCode).toBe(200);
  expect((await active.inject({ method: 'POST',url: '/registro-juntas?admin=true',payload: body,remoteAddress: '192.0.2.90' })).statusCode).toBe(400);
  expect((await active.inject({ method: 'POST',url: '/registro-juntas',payload: { texto: 'x'.repeat(5000) },remoteAddress: '192.0.2.91' })).statusCode).toBe(413);
});

it('T6: adaptador de correo usa SMTP existente y texto español sin tokens; transporte simulado', async () => {
  let sent: { text?: string } | undefined;
  const close=vi.fn();
  const spy=vi.spyOn(nodemailer,'createTransport').mockReturnValue({ sendMail: async (message: { text: string }) => { sent=message; },close } as unknown as ReturnType<typeof nodemailer.createTransport>);
  try {
    await createRegistroMailer({ SMTP_HOST: 'smtp.example.test',SMTP_FROM: 'no-reply@example.test',AUTH_FRONTEND_URL: 'https://qa.water-7.site' })
      .sendApproval({ correo: 'solicitante@example.test',usuario: 'admin_j3',passwordTemporal: 'Temporal.sintetica.2026!' });
    expect(sent?.text).toContain('https://qa.water-7.site/login');
    expect(sent?.text).toContain('Debes cambiar');
    expect(sent?.text).not.toContain('token=');
    expect(close).toHaveBeenCalledOnce();
  } finally { spy.mockRestore(); }
});

it('T6: fallos inesperados se convierten a error seguro antes del manejador de logs', async () => {
  const error=new Error('detalle privado de almacenamiento');
  const service=new RegistroService(security,{ async sendApproval() {} });
  const storage=vi.spyOn(security.repository,'transaction').mockRejectedValueOnce(error);
  try { await expect(service.request(input(),'192.0.2.1')).rejects.toMatchObject({ name: 'AppError',code: 'INTERNAL_ERROR',message: 'No se pudo completar el registro' }); }
  finally { storage.mockRestore(); }
  const actor=vi.spyOn(security,'withActor').mockRejectedValueOnce(error);
  try { await expect(service.detail({ userId: 1,sessionId: 'no-usado' },1)).rejects.toMatchObject({ name: 'AppError',code: 'INTERNAL_ERROR',message: 'No se pudo completar el registro' }); }
  finally { actor.mockRestore(); }
});

it.skipIf(!process.env.TEST_DATABASE_URL)('T6 real: dos solicitudes de mismo nombre no crean juntas duplicadas entre conexiones', async () => {
  expect(f.mode).toBe('postgres');
  await submit();
  await submit({ ...input(),solicitante: { ...input().solicitante,correo: 'segunda@example.test' } });
  const other=(await f.db.query<{ id: number }>("INSERT INTO usuarios(junta_id,usuario,correo,primer_nombre,primer_apellido,contrasena_hash,debe_cambiar_password,dni) SELECT 1,'race.root','race.root@example.test','Otro','Root',contrasena_hash,false,'0801199900097' FROM usuarios WHERE usuario_id=1 RETURNING usuario_id AS id")).rows[0]!.id;
  await f.db.query('INSERT INTO usuarios_roles(usuario_id,junta_id,rol_id) VALUES($1,1,1)',[other]);
  const tokens=await Promise.all([f.token('demo.root'),f.token('race.root')]);
  const results=await Promise.all(tokens.map((token,index) => resolveRequest('aprobacion',token,index+1)));
  expect(results.map(result => result.statusCode).sort()).toEqual([200,409]);
  expect((await f.db.query("SELECT count(*)::int AS n FROM juntas WHERE nombre='Agua Nueva'")).rows).toEqual([{ n: 1 }]);
  expect(delivered).toHaveLength(1);
});


it('E1: aprobación valida DNI, oculta titular y crea los cinco roles con 35 permisos', async () => {
  await submit(); const root=await f.token('demo.root');
  for(const dni of ['', '123', 'abcdefghijklm']) expect((await resolveRequest('aprobacion',root,1,{dni})).statusCode).toBe(400);
  const duplicate=await resolveRequest('aprobacion',root,1,{dni:'0801199900002'});
  expect(duplicate.statusCode).toBe(409); expect(duplicate.body).not.toContain('demo.admin');
  expect((await f.db.query("SELECT estado FROM solicitudes_registro_junta")).rows[0]).toEqual({estado:'pendiente'});
  expect((await f.db.query('SELECT count(*)::int AS n FROM juntas')).rows[0]).toEqual({n:3});
  const approved=await resolveRequest('aprobacion',root);
  expect(approved.statusCode,approved.body).toBe(200);
  const junta=approved.json().juntaId;
  expect((await f.db.query('SELECT count(*)::int AS n FROM roles WHERE junta_id=$1',[junta])).rows[0]).toEqual({n:5});
  expect((await f.db.query('SELECT count(*)::int AS n FROM roles_permisos rp JOIN roles r USING(rol_id) WHERE r.junta_id=$1',[junta])).rows[0]).toEqual({n:35});
});

it('E1: la purga solo borra IP de solicitudes resueltas antiguas', async () => {
  for(let i=0;i<4;i++) await active.inject({method:'POST',url:'/registro-juntas',payload:{...input(),junta:{nombre:`Purga ${i}`},solicitante:{...input().solicitante,correo:`purga${i}@example.test`}},remoteAddress:`192.0.2.${i+10}`});
  await f.db.exec("UPDATE solicitudes_registro_junta SET estado='rechazada',motivo_rechazo='Prueba',resuelto_por=1,resuelto_en=now()-interval '31 days' WHERE solicitud_id IN(1,2); UPDATE solicitudes_registro_junta SET resuelto_en=now()-interval '29 days' WHERE solicitud_id=2; UPDATE solicitudes_registro_junta SET fecha_solicitud=now()-interval '60 days' WHERE solicitud_id=3");
  expect((await f.db.query('SELECT sp_purgar_ip_solicitudes(30) AS n')).rows[0]).toEqual({n:1});
  expect((await f.db.query('SELECT solicitud_id FROM solicitudes_registro_junta WHERE ip_solicitud IS NOT NULL ORDER BY solicitud_id')).rows).toEqual([{solicitud_id:2},{solicitud_id:3},{solicitud_id:4}]);
  expect((await f.db.query('SELECT sp_purgar_ip_solicitudes(30) AS n')).rows[0]).toEqual({n:0});
});
