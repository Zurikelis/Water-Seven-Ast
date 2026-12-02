import { readFileSync } from 'node:fs';

/**
 * Versión del sistema que emite los recibos y responde `/health`. Sale de `package.json` (una sola fuente), que queda
 * una carpeta arriba tanto desde `src/` como desde `dist/`. El commit lo publica Render en `RENDER_GIT_COMMIT`.
 */
function leerVersion(): string {
  try {
    const paquete = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version?: unknown };
    return typeof paquete.version === 'string' && paquete.version ? paquete.version : 'desconocida';
  } catch { return 'desconocida'; }
}

export const appVersion = leerVersion();
export const appCommit = (process.env.RENDER_GIT_COMMIT ?? '').slice(0, 7) || null;
