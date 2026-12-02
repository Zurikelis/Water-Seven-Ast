import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { startFixture, type Fixture } from './helpers-integration.js';

// Fase 1 del rediseño de la bitácora: cada evento trae quién lo hizo (nombre, correo y roles activos en esa junta), el
// nombre de la junta y una categoría de acción; y se filtra por persona (nombre o correo) y por categoría.
let f: Fixture;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); });
afterAll(async () => { await f?.close(); });

const persona = async (usuario: string) => (await f.db.query<{ id: number; nombre: string; correo: string; dni: string }>(
  "SELECT usuario_id AS id,primer_nombre||' '||primer_apellido AS nombre,correo,dni FROM public.usuarios WHERE usuario=$1", [usuario])).rows[0]!;
const evento = (junta: number | null, usuario: number | null, accion: string, tabla = 'pagos') =>
  f.db.exec(`INSERT INTO public.bitacora(junta_id,usuario_id,accion,tabla,registro_id,detalle) VALUES(${junta ?? 'NULL'},${usuario ?? 'NULL'},'${accion}','${tabla}',1,'{}')`);

it('cada evento trae nombre, correo y roles de quien lo hizo, y el nombre de la junta, sin datos privados', async () => {
  const admin = await persona('demo.admin_a');
  await evento(1, admin.id, 'EDITAR_TARIFA');
  const [fila] = (await f.req('GET', '/juntas/1/bitacora?accion=EDITAR_TARIFA', await f.token())).json();
  expect(fila.usuario).toEqual({ nombre: admin.nombre, correo: admin.correo, roles: ['Administrador demo'] });
  expect(fila.junta).toEqual({ nombre: 'Demo Junta A' });
  expect(fila.usuarioId).toBe(admin.id);
  expect(Object.keys(fila.usuario).sort()).toEqual(['correo', 'nombre', 'roles']);
  const texto = JSON.stringify(fila);
  for (const privado of [admin.dni, 'password', 'hash']) expect(texto.toLowerCase()).not.toContain(privado.toLowerCase());
});

it('evento del sistema sin usuario: usuario null; con varios roles se listan solo los activos de esa junta', async () => {
  const admin = await persona('demo.admin_a');
  await evento(1, null, 'GENERAR_MENSUALIDADES', 'cargos');
  await evento(1, admin.id, 'CREAR_ABONADO', 'abonados');
  await f.db.exec(`INSERT INTO public.usuarios_roles(usuario_id,rol_id,junta_id) SELECT ${admin.id},rol_id,junta_id FROM public.roles WHERE codigo='tesorero_j1'`);
  const token = await f.token();
  const filas = (await f.req('GET', '/juntas/1/bitacora', token)).json() as { accion: string; usuario: { roles: string[] } | null }[];
  expect(filas.find((r) => r.accion === 'GENERAR_MENSUALIDADES')!.usuario).toBeNull();
  expect(filas.find((r) => r.accion === 'CREAR_ABONADO')!.usuario!.roles).toEqual(['Administrador demo', 'Tesorero demo']);
  await f.db.exec("UPDATE public.roles SET estado='inactivo' WHERE codigo='tesorero_j1'");
  expect((await f.req('GET', '/juntas/1/bitacora?accion=CREAR_ABONADO', token)).json()[0].usuario.roles).toEqual(['Administrador demo']);
});

it('el superadmin figura como Superadministrador y la bitácora global trae la junta de cada evento', async () => {
  const root = await persona('demo.root'), admin = await persona('demo.admin_b');
  await evento(1, root.id, 'EDITAR_JUNTA', 'juntas');
  await evento(2, admin.id, 'EDITAR_JUNTA', 'juntas');
  const filas = (await f.req('GET', '/bitacora?accion=EDITAR_JUNTA', await f.token('demo.root'))).json() as { juntaId: number; usuario: { roles: string[] }; junta: { nombre: string } }[];
  expect(filas.find((r) => r.juntaId === 1)!.usuario.roles).toEqual(['Superadministrador']);
  expect(filas.find((r) => r.juntaId === 2)!.junta).toEqual({ nombre: 'Demo Junta B' });
});

it.each([
  ['LOGIN', 'sesion'], ['LOGOUT', 'sesion'], ['REFRESH', 'sesion'], ['CAMBIO_PASSWORD', 'sesion'],
  ['CREAR_USUARIO', 'creacion'], ['PAGO_REGISTRADO', 'creacion'], ['ACTIVAR_CONEXION', 'creacion'], ['GENERAR_MENSUALIDADES', 'creacion'], ['CARGAR_SELLO_JUNTA', 'creacion'],
  ['EDITAR_TARIFA', 'edicion'], ['ESTADO_USUARIO', 'edicion'], ['ASIGNAR_PERMISOS_ROL', 'edicion'], ['PAGO_VERIFICADO', 'edicion'], ['CONEXION_RECONECTADA', 'edicion'],
  ['PAGO_ANULADO', 'anulacion'], ['ANULAR_MOVIMIENTO', 'anulacion'], ['CANCELAR_TARIFA', 'anulacion'], ['QUITAR_SELLO_JUNTA', 'anulacion'], ['FOTO_PERFIL_ELIMINAR', 'anulacion'], ['PAGO_RECHAZADO', 'anulacion'], ['CONEXION_SUSPENDIDA', 'anulacion'], ['REVOCAR_INVITACION', 'anulacion'],
])('la acción %s se clasifica como %s', async (accion, categoria) => {
  await evento(1, null, accion);
  const token = await f.token();
  expect((await f.req('GET', `/juntas/1/bitacora?accion=${accion}`, token)).json()[0].categoria).toBe(categoria);
  // Iniciar sesión para el token también crea eventos reales (LOGIN): se comprueba que todo lo devuelto es de esa categoría.
  const filtrados = (await f.req('GET', `/juntas/1/bitacora?categoria=${categoria}&accion=${accion}`, token)).json() as { accion: string; categoria: string }[];
  expect(filtrados.length).toBeGreaterThanOrEqual(1);
  expect(filtrados.every((r) => r.accion === accion && r.categoria === categoria)).toBe(true);
});

it('el filtro por categoría solo devuelve esa categoría y el resumen respeta el mismo filtro', async () => {
  for (const accion of ['LOGIN', 'CREAR_USUARIO', 'EDITAR_TARIFA', 'PAGO_ANULADO', 'ANULAR_CARGO']) await evento(1, null, accion);
  const token = await f.token();
  const anulaciones = (await f.req('GET', '/juntas/1/bitacora?categoria=anulacion', token)).json() as { accion: string }[];
  expect(anulaciones.map((r) => r.accion).sort()).toEqual(['ANULAR_CARGO', 'PAGO_ANULADO']);
  expect((await f.req('GET', '/juntas/1/bitacora/resumen?categoria=anulacion', token)).json().totalEventos).toBe(2);
});

it('el filtro por persona busca nombre o correo sin distinguir mayúsculas, es literal y no cruza juntas', async () => {
  const admin = await persona('demo.admin_a'), otra = await persona('demo.admin_b');
  await evento(1, admin.id, 'EDITAR_TARIFA'); await evento(1, null, 'LOGIN'); await evento(2, otra.id, 'EDITAR_TARIFA');
  const token = await f.token();
  const porNombre = (await f.req('GET', `/juntas/1/bitacora?persona=${encodeURIComponent(admin.nombre.slice(2, 9).toUpperCase())}`, token)).json();
  expect(new Set(porNombre.map((r: { usuarioId: number }) => r.usuarioId))).toEqual(new Set([admin.id]));
  const arroba = admin.correo.split('@')[0]!;
  const porCorreo = (await f.req('GET', `/juntas/1/bitacora?persona=${encodeURIComponent(arroba)}`, token)).json() as { usuarioId: number }[];
  expect(porCorreo.length).toBeGreaterThanOrEqual(1);
  expect(porCorreo.every((r) => r.usuarioId === admin.id)).toBe(true);
  for (const literal of ['%', 'd_m', 'd%o']) expect((await f.req('GET', `/juntas/1/bitacora?persona=${encodeURIComponent(literal)}`, token)).json()).toEqual([]);
  expect((await f.req('GET', `/juntas/1/bitacora?persona=${encodeURIComponent(otra.nombre)}`, token)).json()).toEqual([]);
  expect((await f.req('GET', `/juntas/1/bitacora/resumen?persona=${encodeURIComponent(arroba)}`, token)).json().totalEventos).toBe(porCorreo.length);
  expect((await f.req('GET', '/juntas/1/bitacora?persona=inexistente', token)).json()).toEqual([]);
});

it('rechaza persona vacía o demasiado larga y categoría desconocida, en lista y resumen', async () => {
  const token = await f.token();
  for (const base of ['/juntas/1/bitacora', '/juntas/1/bitacora/resumen'])
    for (const query of ['persona=', `persona=${'a'.repeat(81)}`, 'categoria=otra', 'categoria='])
      await f.req('GET', `${base}?${query}`, token, undefined, 400);
});

it('sin permiso o con otra junta la respuesta sigue siendo 403, también con los filtros nuevos', async () => {
  const tesorero = await f.token('demo.tesorero'), admin = await f.token();
  await f.req('GET', '/juntas/1/bitacora?persona=a&categoria=edicion', tesorero, undefined, 403);
  await f.req('GET', '/juntas/2/bitacora?persona=a', admin, undefined, 403);
  expect((await f.app.inject('/juntas/1/bitacora?persona=a')).statusCode).toBe(401);
});
