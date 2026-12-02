import { afterEach, expect, it, vi } from 'vitest';
import { startIpPurge } from '../src/modules/registro/ip-purge.js';
afterEach(() => vi.useRealTimers());
it('purga al arrancar y diariamente, sin solapamiento y espera al apagar', async () => {
  vi.useFakeTimers();
  let resolve!: () => void;
  const work=vi.fn(() => new Promise<void>(done => { resolve=done; }));
  const stop=startIpPurge(work,vi.fn());
  expect(work).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(86_400_000);
  expect(work).toHaveBeenCalledTimes(1);
  resolve(); await Promise.resolve();
  await vi.advanceTimersByTimeAsync(86_400_000);
  expect(work).toHaveBeenCalledTimes(2);
  let stopped=false; const closing=stop().then(() => { stopped=true; });
  await Promise.resolve(); expect(stopped).toBe(false);
  resolve(); await closing;
  await vi.advanceTimersByTimeAsync(86_400_000);
  expect(work).toHaveBeenCalledTimes(2);
});
it('un fallo se registra sin detalles y permite el siguiente ciclo', async () => {
  vi.useFakeTimers();
  const work=vi.fn().mockRejectedValueOnce(new Error('secreto')).mockResolvedValue(undefined);
  const log=vi.fn(); const stop=startIpPurge(work,log);
  await Promise.resolve(); await Promise.resolve();
  expect(log).toHaveBeenCalledWith('No se pudo purgar la IP de solicitudes');
  await vi.advanceTimersByTimeAsync(86_400_000);
  expect(work).toHaveBeenCalledTimes(2); await stop();
});
