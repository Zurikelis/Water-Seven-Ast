import type { QueryResultRow } from 'pg';
import type { SqlConnection, SqlPool } from '../src/security/repository.js';

// Adaptador exclusivo de pruebas/demo: serializa transacciones sobre una sola conexión embebida.
export class LocalSecurityPool implements SqlPool {
  private tail = Promise.resolve();
  constructor(readonly database: SqlConnection) {}
  async query<T extends QueryResultRow>(text: string, values?: unknown[]) {
    return this.database.query<T>(text, values);
  }
  async connect() {
    const previous = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    return { query: this.query.bind(this), release };
  }
}
