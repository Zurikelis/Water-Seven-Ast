import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

// El recibo muestra quién registró el cobro: nombre, apellido y rol vigente en la junta del pago (solicitud de Frontend
// 2026-11-18T09-27-39). Nunca usuario, DNI, correo ni hash.
let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f.close(); });

const nombreDe = async (usuario: string) => (await f.db.query<{ primerNombre: string; primerApellido: string }>(
  'SELECT primer_nombre AS "primerNombre",primer_apellido AS "primerApellido" FROM public.usuarios WHERE usuario=$1', [usuario])).rows[0]!;

async function conDeuda(admin: string) {
  const { conexionId } = await conexionActiva(f, admin, ids);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2026-01-01' });
  return conexionId;
}
const cobrar = async (access: string, conexionId: number) =>
  (await f.req('POST', '/juntas/1/pagos', access, { conexionId, monto: '50.00', metodo: 'efectivo' }, 201)).json();

it('devuelve nombre, apellido y rol vigente de quien registró, solo esos tres campos, en alta, detalle y lista', async () => {
  const admin = await f.token();
  const pago = await cobrar(admin, await conDeuda(admin));
  const esperado = { ...(await nombreDe('demo.admin_a')), rol: 'Administrador demo' };
  expect(pago.registradoPor).toEqual(esperado);
  expect(Object.keys(pago.registradoPor).sort()).toEqual(['primerApellido', 'primerNombre', 'rol']);
  expect((await f.req('GET', `/juntas/1/pagos/${pago.pagoId}`, admin)).json().registradoPor).toEqual(esperado);
  const lista = (await f.req('GET', '/juntas/1/pagos', admin)).json().items as { pagoId: number; registradoPor: unknown }[];
  expect(lista.find((p) => p.pagoId === pago.pagoId)?.registradoPor).toEqual(esperado);
  const cuenta = (await f.db.query<{ dni: string; correo: string }>("SELECT dni,correo FROM public.usuarios WHERE usuario='demo.admin_a'")).rows[0]!;
  const texto = JSON.stringify(pago.registradoPor);
  // El nombre del fixture coincide con el usuario, así que solo se comprueban DNI, correo y hash.
  for (const secreto of [cuenta.dni, cuenta.correo, 'passwordHash', 'usuario']) expect(texto).not.toContain(secreto);
});

it('una cuenta con solo cobros.ver lo recibe sin necesitar usuarios.ver ni roles.ver', async () => {
  const admin = await f.token();
  const pago = await cobrar(admin, await conDeuda(admin));
  await f.db.exec(`INSERT INTO public.roles_permisos(rol_id,permiso_id) SELECT r.rol_id,p.permiso_id FROM public.roles r, public.permisos p
    WHERE r.codigo='tesorero_j1' AND p.codigo='cobros.ver'`);
  const lector = await f.token('demo.tesorero');
  const detalle = (await f.req('GET', `/juntas/1/pagos/${pago.pagoId}`, lector)).json();
  expect(detalle.registradoPor).toEqual({ ...(await nombreDe('demo.admin_a')), rol: 'Administrador demo' });
  await f.req('GET', '/juntas/1/usuarios', lector, undefined, 403);
});

it('el superadmin figura como Superadministrador y un pago de otra junta sigue sin verse (404)', async () => {
  const admin = await f.token(), root = await f.token('demo.root');
  const conexionId = await conDeuda(admin);
  const pago = await cobrar(root, conexionId);
  expect(pago.registradoPor).toEqual({ ...(await nombreDe('demo.root')), rol: 'Superadministrador' });
  await f.req('GET', `/juntas/2/pagos/${pago.pagoId}`, root, undefined, 404);
});

it('usa el rol vigente: sin rol activo en la junta queda null y un pago anulado conserva el dato', async () => {
  const admin = await f.token(), root = await f.token('demo.root');
  const pago = await cobrar(admin, await conDeuda(admin));
  await f.req('POST', `/juntas/1/pagos/${pago.pagoId}/anulacion`, admin, { motivo: 'Prueba de anulación' });
  await f.db.exec("UPDATE public.roles SET estado='inactivo' WHERE codigo='admin_j1'");
  const detalle = (await f.req('GET', `/juntas/1/pagos/${pago.pagoId}`, root)).json();
  expect(detalle.estado).toBe('anulado');
  expect(detalle.registradoPor).toEqual({ ...(await nombreDe('demo.admin_a')), rol: null });
});
