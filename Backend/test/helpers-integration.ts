import { expect } from 'vitest';
import type { FastifyInstance, HTTPMethods } from 'fastify';
import {
  initializeDevelopmentFixture,
  seedDevelopmentFixture,
  type DevelopmentDatabase,
} from '../scripts/development-fixture.js';import { createIntegrationDatabase, type IntegrationDatabase, type IntegrationOptions } from './integration-database.js';
import { buildApp } from '../src/app.js';
import { SecurityRepository } from '../src/security/repository.js';
import { SecurityService } from '../src/security/service.js';
import { hashPassword } from '../src/security/crypto.js';
import { testConfig } from './helpers.js';

export const password = 'Temporal.segura.2026!';
let syntheticAbonadoSequence=0;

export type Fixture = {
  db: IntegrationDatabase;
  mode: 'pglite' | 'postgres';
  app: FastifyInstance;
  reset: () => Promise<void>;
  token: (user?: string) => Promise<string>;
  req: (method: HTTPMethods, url: string, access: string, payload?: object, status?: number) => Promise<Awaited<ReturnType<FastifyInstance['inject']>>>;
  close: () => Promise<void>;
};

export async function startFixture(setup?: (app: FastifyInstance, service: SecurityService) => void | Promise<void>, extra: Omit<NonNullable<Parameters<typeof buildApp>[1]>, 'security'> = {}, options: IntegrationOptions = {}): Promise<Fixture> {
  const { db, pool, mode } = await createIntegrationDatabase(options);
  let app: FastifyInstance | undefined;
  try {
    const hash = await hashPassword(password);
    const service = await SecurityService.create(new SecurityRepository(pool),
      'testing-secret-with-at-least-thirty-two-bytes', { async sendReset() {} });
    const readyApp = await buildApp(testConfig(), { ...extra, security: { service, secureCookie: false, sameSite: 'lax',
      allowedOrigins: ['http://localhost:5173'], rateLimitMax: 1000 } });
    app = readyApp;
    await setup?.(readyApp, service);
    await readyApp.ready();
    return {
      db, app: readyApp, mode,
      reset: async () => {
        // Protección adicional para PostgreSQL local.
        if (mode === 'postgres') {
          const result = await db.query<{ name: string }>(
            'SELECT current_database() AS name'
          );

          const databaseName = result.rows[0]?.name ?? '';

          if (!/^water7_test_[a-f0-9]{32}$/.test(databaseName)) {
            throw new Error(
              'Reinicio rechazado: la base no es una base de pruebas desechable'
            );
          }
        }

        // Reconstruir el esquema de la base de pruebas.
        // Evita TRUNCATE CASCADE sobre el historial inmutable.
        await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');

        await initializeDevelopmentFixture(db);
        await seedDevelopmentFixture(db, hash);

        syntheticAbonadoSequence = 0;
      },
      token: async (user = 'demo.admin_a') => {
        const response = await readyApp.inject({ method: 'POST', url: '/auth/login', payload: { login: user, password } });
        expect(response.statusCode, response.body).toBe(200);
        return response.json().accessToken as string;
      },
      req: async (method, url, access, payload, status = 200) => {
        const response = await readyApp.inject({ method, url, headers: { authorization: `Bearer ${access}` }, ...(payload ? { payload } : {}) });
        expect(response.statusCode, response.body).toBe(status);
        return response;
      },
      close: async () => { try { await readyApp.close(); } finally { await db.close(); } },
    };
  } catch (error) { try { await app?.close(); } finally { await db.close(); } throw error; }
}

export type SeedIds = { generalId: number; terceraEdadId: number; sectorId: number };

export async function seedOperacion(db: DevelopmentDatabase): Promise<SeedIds> {
  await db.exec(`DELETE FROM public.mapeo_cargo_categoria;
    DELETE FROM public.categorias_financieras;
    UPDATE public.juntas SET meses_suspension=2, dia_vencimiento_mes=10, costo_reconexion=200, costo_pegue=1000, edad_tercera_edad=60 WHERE junta_id=1;
    INSERT INTO public.tipos_tarifa(junta_id,codigo,nombre,requiere_tercera_edad,requiere_cisterna)
      VALUES (1,'GEN','General',false,false),(1,'TER','Tercera edad',true,false);
    INSERT INTO public.tarifas(tipo_tarifa_id,monto_mensual,vigente_desde)
      SELECT tipo_tarifa_id, CASE codigo WHEN 'GEN' THEN 150.00 ELSE 75.00 END, DATE '2026-01-01' FROM public.tipos_tarifa WHERE junta_id=1;
    INSERT INTO public.sectores(junta_id,nombre) VALUES (1,'Centro');
    INSERT INTO public.cuentas_bancarias(junta_id,tipo,alias) VALUES (1,'caja','Caja');
    INSERT INTO public.categorias_financieras(nombre,tipo) VALUES ('Mensualidades','ingreso'),('Reconexiones','ingreso'),('Conexiones','ingreso');
    INSERT INTO public.mapeo_cargo_categoria(tipo_cargo,categoria_id) SELECT 'mensualidad',categoria_id FROM public.categorias_financieras WHERE nombre='Mensualidades';
    INSERT INTO public.mapeo_cargo_categoria(tipo_cargo,categoria_id) SELECT t,categoria_id FROM public.categorias_financieras, (VALUES ('reconexion'),('multa')) v(t) WHERE nombre='Reconexiones';
    INSERT INTO public.mapeo_cargo_categoria(tipo_cargo,categoria_id) SELECT 'pegue',categoria_id FROM public.categorias_financieras WHERE nombre='Conexiones';`);
  const general = (await db.query<{ id: number }>("SELECT tipo_tarifa_id AS id FROM public.tipos_tarifa WHERE junta_id=1 AND codigo='GEN'")).rows[0]!.id;
  const tercera = (await db.query<{ id: number }>("SELECT tipo_tarifa_id AS id FROM public.tipos_tarifa WHERE junta_id=1 AND codigo='TER'")).rows[0]!.id;
  const sector = (await db.query<{ id: number }>('SELECT sector_id AS id FROM public.sectores WHERE junta_id=1')).rows[0]!.id;
  return { generalId: general, terceraEdadId: tercera, sectorId: sector };
}

export const abonadoBody = (ids: SeedIds, overrides: Record<string, unknown> = {}) => ({
  primerNombre: 'Ana', primerApellido: 'Lopez', dni: String(801199012345n+BigInt(syntheticAbonadoSequence++)).padStart(13,'0'), telefono: '99990000',
  correo: 'ana@example.test', tipoTarifaId: ids.generalId, ...overrides,
});

export const conexionBody = (abonadoId: number, ids: SeedIds, overrides: Record<string, unknown> = {}) => ({
  abonadoId, sectorId: ids.sectorId, codigo: 'C-001', direccion: 'Barrio Centro, casa 1', requisitosCompletos: true, ...overrides,
});

export async function conexionActiva(f: Fixture, access: string, ids: SeedIds, overrides: { abonado?: Record<string, unknown>; conexion?: Record<string, unknown> } = {}) {
  const abonado = (await f.req('POST', '/juntas/1/abonados', access, abonadoBody(ids, overrides.abonado), 201)).json();
  const conexion = (await f.req('POST', '/juntas/1/conexiones', access, conexionBody(abonado.abonadoId, ids, overrides.conexion), 201)).json();
  await f.req('POST', `/juntas/1/conexiones/${conexion.conexionId}/activar`, access, {});
  return { abonadoId: abonado.abonadoId as number, conexionId: conexion.conexionId as number };
}

// Adelanta el alta para que existan meses vencidos (fn_crear_mensualidad ignora periodos anteriores al alta).
export async function adelantarAlta(db: DevelopmentDatabase, conexionId: number) {
  await db.query("UPDATE public.conexiones SET fecha_solicitud=DATE '2025-12-01', fecha_alta=DATE '2025-12-15' WHERE conexion_id=$1", [conexionId]);
}
