import { mkdtemp, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import type { TestProject } from 'vitest/node';
import { initializeDevelopmentFixture } from '../scripts/development-fixture.js';

declare module 'vitest' {
  export interface ProvidedContext { pgliteTemplatePath?: string }
}

export default async function setup(project: TestProject) {
  if (process.env.TEST_DATABASE_URL !== undefined) return;
  const directory = await mkdtemp(join(tmpdir(), 'water7-pglite-'));
  const path = join(directory, 'schema.tar');
  const cleanup = async () => {
    try { await unlink(path); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    await rmdir(directory);
  };
  try {
    const db = new PGlite({ extensions: { btree_gist } });
    try {
      await initializeDevelopmentFixture(db);
      const snapshot = await db.dumpDataDir('none');
      await writeFile(path, Buffer.from(await snapshot.arrayBuffer()));
    } finally { await db.close(); }
    project.provide('pgliteTemplatePath', path);
    return cleanup;
  } catch (error) { await cleanup(); throw error; }
}
