import { describe, it, expect } from 'vitest';
import { databaseTarget, databaseUrl } from '../scripts/database-target.mjs';
describe('V22: conexiones por entorno', () => {
  const env = { DATABASE_URL_DEV: 'postgresql://dev:private@localhost/development', DATABASE_URL_PROD: 'postgresql://prod:private@localhost/production', DATABASE_URL_DIRECT_DEV: 'postgresql://dev:private@localhost/direct_dev', DATABASE_URL_DIRECT_PROD: 'postgresql://prod:private@localhost/direct_prod' };
  it('desarrollo y test seleccionan solo DEV', () => {
    expect(databaseUrl(env)).toBe(env.DATABASE_URL_DEV);
    expect(databaseUrl({ ...env, NODE_ENV: 'test' }, true)).toBe(env.DATABASE_URL_DIRECT_DEV);
  });
  it('producción selecciona solo PROD', () => {
    expect(databaseUrl({ ...env, NODE_ENV: 'production' })).toBe(env.DATABASE_URL_PROD);
    expect(databaseUrl({ ...env, NODE_ENV: 'production' }, true)).toBe(env.DATABASE_URL_DIRECT_PROD);
  });
  it('no sustituye destinos ausentes ni acepta variables anteriores', () => {
    expect(() => databaseUrl({ DATABASE_URL_PROD: env.DATABASE_URL_PROD })).toThrow('Falta DATABASE_URL_DEV');
    expect(() => databaseUrl({ DATABASE_URL_DEV: env.DATABASE_URL_DEV, NODE_ENV: 'production' })).toThrow('Falta DATABASE_URL_PROD');
    expect(() => databaseUrl({ DATABASE_URL: env.DATABASE_URL_DEV })).toThrow('Falta DATABASE_URL_DEV');
    expect(databaseUrl({}, false, false)).toBeUndefined();
    expect(databaseTarget({}).environment).toBe('development');
  });
  it('rechaza configuración inválida sin mostrar secretos', () => {
    expect(() => databaseUrl({ DATABASE_URL_DEV: 'https://secret.invalid/db' })).toThrow('DATABASE_URL_DEV debe ser');
    expect(() => databaseUrl({ NODE_ENV: 'otro' })).toThrow('NODE_ENV inválido');
  });
  it('D4: DB_TARGET separa destino de NODE_ENV para conexiones agrupadas y directas', () => {
    const synthetic = { NODE_ENV: 'production', DATABASE_URL_DEV: 'postgres://localhost/dev', DATABASE_URL_DIRECT_DEV: 'postgres://localhost/direct_dev',
      DATABASE_URL_QA: 'postgres://localhost/qa', DATABASE_URL_DIRECT_QA: 'postgres://localhost/direct_qa', DATABASE_URL_PROD: 'postgres://localhost/prod', DATABASE_URL_DIRECT_PROD: 'postgres://localhost/direct_prod' };
    for (const target of ['dev','qa','prod']) {
      const key = target.toUpperCase();
      expect(databaseUrl({ ...synthetic, DB_TARGET: target })).toBe(synthetic[`DATABASE_URL_${key}` as keyof typeof synthetic]);
      expect(databaseUrl({ ...synthetic, DB_TARGET: target },true)).toBe(synthetic[`DATABASE_URL_DIRECT_${key}` as keyof typeof synthetic]);
    }
    expect(databaseTarget({ NODE_ENV: 'production', DB_TARGET: 'qa' })).toEqual({ environment: 'qa', pooledKey: 'DATABASE_URL_QA', directKey: 'DATABASE_URL_DIRECT_QA' });
  });
  it('D4: QA ausente o inválido nunca toma DEV, PROD ni conexión directa como respaldo', () => {
    const synthetic = { ...env, DB_TARGET: 'qa', DATABASE_URL_DIRECT_QA: 'postgres://localhost/qa' };
    expect(() => databaseUrl(synthetic)).toThrow('Falta DATABASE_URL_QA');
    expect(() => databaseUrl({ ...synthetic,DATABASE_URL_QA: 'https://private.invalid/secret' })).toThrow('DATABASE_URL_QA debe ser');
    expect(() => databaseTarget({ DB_TARGET: 'otro' })).toThrow('DB_TARGET inválido');
  });
});
