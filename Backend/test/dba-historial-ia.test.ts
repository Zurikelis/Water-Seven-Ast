import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { startFixture, type Fixture } from './helpers-integration.js';

// Script DBA del historial de Mizu: se prueba tal como está en la solicitud, contra la referencia development.
const doc = await readFile(new URL('../../docs/solicitudes/dba/2026-12-02T03-24-37-historial-asistente-ia.md', import.meta.url), 'utf8');
const script = doc.split('```sql')[1]!.split('```')[0]!;

let f: Fixture;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); await f.db.exec(script); await f.db.exec('DELETE FROM ia_conversaciones'); });
afterAll(async () => { await f.close(); });

const ids = async () => (await f.db.query<{ junta: number; usuario: number }>(
  "SELECT junta_id junta, usuario_id usuario FROM usuarios WHERE usuario='demo.admin_a'")).rows[0]!;
async function conversacion(dias = 0) {
  const { junta, usuario } = await ids();
  return (await f.db.query<{ id: string }>(`INSERT INTO ia_conversaciones(junta_id,usuario_id,titulo,actualizada_en)
    VALUES($1,$2,'Chat',now() - make_interval(days => $3)) RETURNING conversacion_id::text id`, [junta, usuario, dias])).rows[0]!.id;
}
const contar = async (tabla: string) => Number((await f.db.query<{ n: string }>(`SELECT count(*)::text n FROM ${tabla}`)).rows[0]!.n);

it('es idempotente y crea tablas, índices y función', async () => {
  await f.db.exec(script);
  const tablas = (await f.db.query<{ t: string }>("SELECT table_name t FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('ia_conversaciones','ia_mensajes') ORDER BY 1")).rows.map(r => r.t);
  expect(tablas).toEqual(['ia_conversaciones', 'ia_mensajes']);
  const indices = (await f.db.query<{ i: string }>("SELECT indexname i FROM pg_indexes WHERE indexname LIKE 'ix_ia_%' ORDER BY 1")).rows.map(r => r.i);
  expect(indices).toEqual(['ix_ia_conversaciones_actualizada', 'ix_ia_conversaciones_usuario', 'ix_ia_mensajes_conversacion']);
});

it('exige respuesta solo en mensajes del asistente y título no vacío', async () => {
  const id = await conversacion();
  await f.db.query("INSERT INTO ia_mensajes(conversacion_id,rol,texto) VALUES($1,'usuario','¿Cuántos abonados?')", [id]);
  await f.db.query(`INSERT INTO ia_mensajes(conversacion_id,rol,texto,respuesta) VALUES($1,'asistente','Hay 3.','{"tipo":"rechazo"}')`, [id]);
  await expect(f.db.query("INSERT INTO ia_mensajes(conversacion_id,rol,texto) VALUES($1,'asistente','x')", [id])).rejects.toThrow();
  await expect(f.db.query(`INSERT INTO ia_mensajes(conversacion_id,rol,texto,respuesta) VALUES($1,'usuario','x','{}')`, [id])).rejects.toThrow();
  await expect(f.db.query("INSERT INTO ia_mensajes(conversacion_id,rol,texto) VALUES($1,'sistema','x')", [id])).rejects.toThrow();
  const { junta, usuario } = await ids();
  await expect(f.db.query("INSERT INTO ia_conversaciones(junta_id,usuario_id,titulo) VALUES($1,$2,'   ')", [junta, usuario])).rejects.toThrow();
});

it('borrar una conversación borra sus mensajes', async () => {
  const id = await conversacion();
  await f.db.query("INSERT INTO ia_mensajes(conversacion_id,rol,texto) VALUES($1,'usuario','hola')", [id]);
  await f.db.query('DELETE FROM ia_conversaciones WHERE conversacion_id=$1', [id]);
  expect(await contar('ia_mensajes')).toBe(0);
});

it('purga solo chats con más de 90 días sin actividad y exige al menos 30 días', async () => {
  const viejo = await conversacion(91);
  await conversacion(89);
  await f.db.query("INSERT INTO ia_mensajes(conversacion_id,rol,texto) VALUES($1,'usuario','viejo')", [viejo]);
  expect((await f.db.query<{ n: number }>('SELECT sp_purgar_conversaciones_ia(90) n')).rows[0]!.n).toBe(1);
  expect(await contar('ia_conversaciones')).toBe(1);
  expect(await contar('ia_mensajes')).toBe(0);
  await expect(f.db.query('SELECT sp_purgar_conversaciones_ia(0)')).rejects.toThrow(/30 o mayor/);
});
