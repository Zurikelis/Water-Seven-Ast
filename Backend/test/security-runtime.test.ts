import { describe, expect, it } from 'vitest';
import { createSecurityRuntime } from '../src/security/runtime.js';

describe('configuración de seguridad', () => {
  it('producción no inicia sin autenticación configurada', async () => {
    await expect(createSecurityRuntime({ NODE_ENV: 'production' }, ['https://app.example.test'])).rejects.toThrow('requiere DATABASE_URL_PROD y JWT_SECRET');
  });
  it('una configuración parcial falla sin exponer la cadena de conexión', async () => {
    const privateUrl = 'postgresql://usuario:valor-privado@localhost/db';
    try {
      await createSecurityRuntime({ DATABASE_URL_DEV: privateUrl }, ['http://localhost:5173']);
      throw new Error('Debió rechazar configuración parcial');
    } catch (error) {
      expect((error as Error).message).toContain('JWT_SECRET');
      expect((error as Error).message).not.toContain('valor-privado');
    }
  });
  it('producción exige HTTPS para el frontend y SMTP antes de conectarse', async () => {
    const env = { NODE_ENV: 'production', DATABASE_URL_PROD: 'postgresql://u:p@localhost/db', JWT_SECRET: 'a'.repeat(48) };
    await expect(createSecurityRuntime(env, ['http://localhost:5173'])).rejects.toThrow('HTTPS');
    await expect(createSecurityRuntime({ ...env, AUTH_FRONTEND_URL: 'https://app.example.test' }, ['https://app.example.test'])).rejects.toThrow('SMTP');
  });
  it('D4: runtime exige las variables del destino QA sin conectar ni revelar valores', async () => {
    await expect(createSecurityRuntime({ NODE_ENV: 'production', DB_TARGET: 'qa' },[])).rejects.toThrow('requiere DATABASE_URL_QA y JWT_SECRET');
    await expect(createSecurityRuntime({ DB_TARGET: 'qa', DATABASE_URL_QA: 'postgres://localhost/qa' },[])).rejects.toThrow('JWT_SECRET');
    await expect(createSecurityRuntime({ DB_TARGET: 'qa', JWT_SECRET: 'x'.repeat(48), DATABASE_URL_PROD: 'postgres://localhost/prod' },[])).rejects.toThrow('Falta DATABASE_URL_QA');
    await expect(createSecurityRuntime({ DB_TARGET: 'qa' },[])).rejects.toThrow('Falta DATABASE_URL_QA');
  });
});
