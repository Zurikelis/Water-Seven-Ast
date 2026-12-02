// Compartido por la API, Drizzle y herramientas; nunca mezcla destinos.
import { z } from 'zod';
export function databaseTarget(env) {
  const mode = env.NODE_ENV || 'development';
  if (!['development', 'test', 'production'].includes(mode)) throw new Error('NODE_ENV inválido');
  const target = z.enum(['dev','qa','prod']).safeParse(env.DB_TARGET || (mode === 'production' ? 'prod' : 'dev'));
  if (!target.success) throw new Error('DB_TARGET inválido');
  const suffix = target.data.toUpperCase();
  return { environment: { dev: 'development', qa: 'qa', prod: 'production' }[target.data],
    pooledKey: `DATABASE_URL_${suffix}`, directKey: `DATABASE_URL_DIRECT_${suffix}` };
}
export function databaseUrl(env, direct = false, required = true) {
  const target = databaseTarget(env);
  const key = direct ? target.directKey : target.pooledKey;
  const value = env[key]?.trim();
  if (!value) {
    if (!required) return undefined;
    throw new Error(`Falta ${key}`);
  }
  try {
    const url = new URL(value);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) throw new Error();
  } catch { throw new Error(`${key} debe ser una URL PostgreSQL válida`); }
  return value;
}
