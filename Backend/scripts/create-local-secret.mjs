import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const path = new URL('../.env', import.meta.url);
let source = await readFile(path, 'utf8');
const line = source.match(/^JWT_SECRET=(.*)$/m);
if (line && line[1].trim().replace(/^["']|["']$/g, '')) {
  console.log('JWT_SECRET ya está configurado; se conserva su valor.');
} else {
  const entry = `JWT_SECRET="${randomBytes(48).toString('base64url')}"`;
  source = line ? source.replace(/^JWT_SECRET=.*$/m, entry) : source.trimEnd() + '\n' + entry + '\n';
  await writeFile(path, source, { mode: 0o600 });
  console.log('JWT_SECRET generado en Backend/.env (valor privado, no impreso).');
}
