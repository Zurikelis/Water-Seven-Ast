import staticFiles from '@fastify/static';
import type { FastifyInstance } from 'fastify';
import { stat } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { AppError } from '../errors/app-error.js';

function decodedPath(url: string) {
  let path = url.split('?')[0]!;
  for (let pass = 0; pass < 3; pass++) {
    let decoded: string;
    try { decoded = decodeURIComponent(path); } catch { throw new AppError('BAD_REQUEST','Ruta inválida'); }
    if (decoded === path) break;
    path = decoded;
  }
  if (path.includes('\\') || /(^|\/)\.{1,2}(\/|$)/.test(path)) throw new AppError('BAD_REQUEST','Ruta inválida');
  return path;
}
const under = (path: string, prefix: string) => path === prefix || path.startsWith(prefix + '/');
const acceptsHtml = (accept = '') => accept.split(',').some(part => {
  const [media,...parameters] = part.trim().toLowerCase().split(';');
  return media?.trim() === 'text/html' && !parameters.some(parameter => /^\s*q\s*=\s*0(?:\.0*)?\s*$/.test(parameter));
});

export async function registerFrontend(app: FastifyInstance, directory?: string, apiPrefix = '') {
  if (!directory) return;
  const root = resolve(directory);
  if (!(await stat(root).catch(() => undefined))?.isDirectory()) return;
  const hasIndex = (await stat(join(root,'index.html')).catch(() => undefined))?.isFile() ?? false;
  const reserved = (path: string) => (Boolean(apiPrefix) && under(path,apiPrefix)) || path === '/health' || under(path,'/docs');
  app.addHook('onRequest',async (request,reply) => {
    const path = decodedPath(request.raw.url ?? '/');
    if (request.is404 && hasIndex && (request.method === 'GET' || request.method === 'HEAD') && !reserved(path) && acceptsHtml(request.headers.accept)) {
      return reply.code(200).sendFile('index.html',{ cacheControl: false });
    }
  });
  await app.register(staticFiles, { root, wildcard: false, cacheControl: false, redirect: false,
    allowedPath: path => !reserved('/' + path.replace(/^\//,'')),
    setHeaders: (reply,path) => {
      const file = relative(root,path).replaceAll('\\','/');
      reply.header('X-Content-Type-Options','nosniff');
      reply.header('Cache-Control',file.startsWith('assets/') ? 'public, max-age=31536000, immutable' : file === 'index.html' ? 'no-store' : 'no-cache');
    },
  });
}
