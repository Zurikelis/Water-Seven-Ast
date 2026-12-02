import { describe, expect, it, vi } from 'vitest';
import { InterrupcionesService, type InterrupcionActual, type InterrupcionesRepository } from '../src/modules/servicio/interrupciones.service.js';
import { MantenimientosService, TRANSICIONES, type MantenimientoActual, type MantenimientosRepository } from '../src/modules/servicio/mantenimientos.service.js';
import { JPEG, PNG } from './servicio-fixture.js';

const INICIO = '2026-11-12T08:00:00-06:00';
const abierta: InterrupcionActual = { interrupcionId: 7, calleId: 3, fechaInicio: INICIO, fechaFin: null, notificada: true, medioNotificacion: 'Radio' };
const cerrada: InterrupcionActual = { ...abierta, fechaFin: '2026-11-12T12:00:00-06:00' };

function fakeInt(actual: InterrupcionActual | null = abierta, calle: { calleId: number; activa: boolean } | null = { calleId: 3, activa: true }): InterrupcionesRepository {
  return {
    calle: vi.fn(async (_j: number, calleId: number) => calle && { ...calle, calleId }),
    bloquear: vi.fn(async () => actual),
    crear: vi.fn(async () => 11),
    actualizar: vi.fn(async () => undefined),
    obtener: vi.fn(async (_j: number, id: number) => ({ interrupcionId: id }) as never),
    listar: vi.fn(async () => ({ items: [], total: 0, resumen: { enCurso: 0, programadas: 0, sinNotificar: 0 } })),
  };
}
const nueva = { calleId: 3, motivo: 'Fuga', programada: true, fechaInicio: INICIO, notificada: false };

describe('interrupciones', () => {
  it('calle ajena → 404; calle inactiva → 409; nada se crea', async () => {
    const ajena = fakeInt(abierta, null);
    await expect(new InterrupcionesService(ajena).crear(1, nueva, 2)).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'La calle no existe en esta junta' });
    const inactiva = fakeInt(abierta, { calleId: 3, activa: false });
    await expect(new InterrupcionesService(inactiva).crear(1, nueva, 2)).rejects.toMatchObject({ code: 'CONFLICT', message: 'La calle está inactiva' });
    expect(ajena.crear).not.toHaveBeenCalled(); expect(inactiva.crear).not.toHaveBeenCalled();
  });

  it('fechaFin igual o anterior al inicio → 400, también al editar contra lo guardado', async () => {
    const repo = fakeInt();
    for (const fechaFin of [INICIO, '2026-11-12T07:00:00-06:00', '2026-11-12T14:00:00Z']) {
      await expect(new InterrupcionesService(repo).crear(1, { ...nueva, fechaFin }, 2))
        .rejects.toMatchObject({ code: 'BAD_REQUEST', message: 'La fecha de fin debe ser posterior al inicio' });
    }
    await expect(new InterrupcionesService(repo).editar(1, 7, { fechaFin: '2026-11-12T07:59:00-06:00' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(repo.crear).not.toHaveBeenCalled(); expect(repo.actualizar).not.toHaveBeenCalled();
  });

  it('sin aviso el medio de notificación se guarda como null', async () => {
    const repo = fakeInt();
    await new InterrupcionesService(repo).crear(1, { ...nueva, notificada: false, medioNotificacion: 'Radio' }, 2);
    expect(repo.crear).toHaveBeenCalledWith(expect.objectContaining({ notificada: false, medioNotificacion: null }), 2);
    await new InterrupcionesService(repo).editar(1, 7, { notificada: false });
    expect(repo.actualizar).toHaveBeenLastCalledWith(7, { notificada: false, medioNotificacion: null });
    await new InterrupcionesService(repo).crear(1, { ...nueva, notificada: true }, 2);
    expect(repo.crear).toHaveBeenLastCalledWith(expect.objectContaining({ notificada: true, medioNotificacion: null }), 2);
  });

  it('cerrada: no cambia calle, inicio ni se reabre; sí se corrige el motivo', async () => {
    for (const cambio of [{ calleId: 4 }, { fechaInicio: '2026-11-12T09:00:00-06:00' }, { fechaFin: null }]) {
      await expect(new InterrupcionesService(fakeInt(cerrada)).editar(1, 7, cambio))
        .rejects.toMatchObject({ code: 'CONFLICT', message: 'La interrupción ya está cerrada' });
    }
    const repo = fakeInt(cerrada);
    await new InterrupcionesService(repo).editar(1, 7, { motivo: 'Corregido', calleId: 3, fechaInicio: '2026-11-12T14:00:00Z' });
    expect(repo.actualizar).toHaveBeenCalledWith(7, { motivo: 'Corregido' });
  });

  it('abierta: cambiar de calle repite la validación; PATCH vacío no actualiza; inexistente → 404', async () => {
    await expect(new InterrupcionesService(fakeInt(abierta, null)).editar(1, 7, { calleId: 9 })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const repo = fakeInt();
    await new InterrupcionesService(repo).editar(1, 7, {});
    expect(repo.actualizar).not.toHaveBeenCalled();
    expect(repo.obtener).toHaveBeenCalledWith(1, 7);
    await expect(new InterrupcionesService(fakeInt(null)).editar(1, 7, { motivo: 'x' }))
      .rejects.toMatchObject({ code: 'NOT_FOUND', message: 'La interrupción no existe en esta junta' });
  });
});

// ---------------- Mantenimientos ----------------

const HOY = '2026-11-12';
function fakeMant(actual: MantenimientoActual | null = { mantenimientoId: 5, estado: 'pendiente', fechaReporte: '2026-11-01', sectorId: null },
  sector: { activo: boolean } | null = { activo: true }, overrides: Partial<MantenimientosRepository> = {}): MantenimientosRepository {
  return {
    hoy: vi.fn(async () => HOY),
    sector: vi.fn(async () => sector),
    bloquear: vi.fn(async () => actual),
    crear: vi.fn(async () => 5),
    actualizar: vi.fn(async () => undefined),
    obtener: vi.fn(async (_j: number, id: number) => ({ mantenimientoId: id }) as never),
    listar: vi.fn(async () => ({ items: [], total: 0, resumen: { pendientes: 0, enProceso: 0, resueltos: 0, costoTotal: '0.00' } })),
    guardarFoto: vi.fn(async () => undefined),
    foto: vi.fn(async () => null),
    ...overrides,
  };
}
const con = (estado: MantenimientoActual['estado']) => fakeMant({ mantenimientoId: 5, estado, fechaReporte: '2026-11-01', sectorId: null });

describe('mantenimientos', () => {
  it('alta: sector ajeno 404, inactivo 409, fecha futura 400, por defecto hoy', async () => {
    const base = { titulo: 'Fuga', tipo: 'correctivo' as const };
    await expect(new MantenimientosService(fakeMant(undefined, null)).crear(1, { ...base, sectorId: 9 }, 2))
      .rejects.toMatchObject({ code: 'NOT_FOUND', message: 'El sector no existe en esta junta' });
    await expect(new MantenimientosService(fakeMant(undefined, { activo: false })).crear(1, { ...base, sectorId: 9 }, 2))
      .rejects.toMatchObject({ code: 'CONFLICT', message: 'El sector está inactivo' });
    await expect(new MantenimientosService(fakeMant()).crear(1, { ...base, fechaReporte: '2026-11-13' }, 2))
      .rejects.toMatchObject({ code: 'BAD_REQUEST', message: 'La fecha de reporte no puede ser futura' });
    const repo = fakeMant();
    await new MantenimientosService(repo).crear(1, base, 2);
    expect(repo.sector).not.toHaveBeenCalled();
    expect(repo.crear).toHaveBeenCalledWith(1, expect.objectContaining({ fechaReporte: HOY }), 2);
  });

  it('transiciones: tabla fija y estados finales', async () => {
    expect(TRANSICIONES).toEqual({ pendiente: ['en_proceso', 'cancelado'], en_proceso: ['resuelto', 'cancelado'], resuelto: [], cancelado: [] });
    await expect(new MantenimientosService(con('pendiente')).editar(1, 5, { estado: 'resuelto' }))
      .rejects.toMatchObject({ code: 'CONFLICT', message: 'Cambio de estado no permitido' });
    await expect(new MantenimientosService(con('en_proceso')).editar(1, 5, { estado: 'pendiente' })).rejects.toMatchObject({ code: 'CONFLICT' });
    for (const estado of ['resuelto', 'cancelado'] as const) {
      await expect(new MantenimientosService(con(estado)).editar(1, 5, { titulo: 'x' }))
        .rejects.toMatchObject({ code: 'CONFLICT', message: 'El mantenimiento ya está cerrado' });
    }
    const ok = con('pendiente');
    await new MantenimientosService(ok).editar(1, 5, { estado: 'cancelado' });
    expect(ok.actualizar).toHaveBeenCalledWith(5, { estado: 'cancelado' });
  });

  it('resolver: fecha automática; solo al resolver; no anterior al reporte ni futura', async () => {
    const repo = con('en_proceso');
    await new MantenimientosService(repo).editar(1, 5, { estado: 'resuelto' });
    expect(repo.actualizar).toHaveBeenCalledWith(5, { estado: 'resuelto', fechaResolucion: HOY });
    await expect(new MantenimientosService(con('en_proceso')).editar(1, 5, { fechaResolucion: '2026-11-05' }))
      .rejects.toMatchObject({ code: 'BAD_REQUEST', message: 'La fecha de resolución solo se indica al resolver' });
    await expect(new MantenimientosService(con('en_proceso')).editar(1, 5, { estado: 'resuelto', fechaResolucion: '2026-10-31' }))
      .rejects.toMatchObject({ code: 'BAD_REQUEST', message: 'La fecha de resolución no puede ser anterior al reporte' });
    await expect(new MantenimientosService(con('en_proceso')).editar(1, 5, { estado: 'resuelto', fechaResolucion: '2026-11-13' }))
      .rejects.toMatchObject({ code: 'BAD_REQUEST', message: 'La fecha de resolución no puede ser futura' });
  });

  it('editar: inexistente 404; PATCH vacío no actualiza; fecha de reporte futura 400', async () => {
    await expect(new MantenimientosService(fakeMant(null)).editar(1, 5, {}))
      .rejects.toMatchObject({ code: 'NOT_FOUND', message: 'El mantenimiento no existe en esta junta' });
    const repo = fakeMant();
    await new MantenimientosService(repo).editar(1, 5, {});
    expect(repo.actualizar).not.toHaveBeenCalled();
    await expect(new MantenimientosService(fakeMant()).editar(1, 5, { fechaReporte: '2026-11-13' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('foto: firma distinta al tipo declarado o vacía 400; cerrado 409; inexistente 404; sin foto 404', async () => {
    await expect(new MantenimientosService(fakeMant()).subirFoto(1, 5, JPEG, 'image/png'))
      .rejects.toMatchObject({ code: 'BAD_REQUEST', message: 'El archivo no es una imagen válida' });
    await expect(new MantenimientosService(fakeMant()).subirFoto(1, 5, Buffer.alloc(0), 'image/png')).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(new MantenimientosService(con('resuelto')).subirFoto(1, 5, PNG, 'image/png')).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(new MantenimientosService(fakeMant(null)).subirFoto(1, 5, PNG, 'image/png')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const repo = fakeMant();
    expect(await new MantenimientosService(repo).subirFoto(1, 5, PNG, 'image/png')).toEqual({ tipo: 'image/png', bytes: PNG.length });
    expect(repo.guardarFoto).toHaveBeenCalledWith(5, PNG);
    await expect(new MantenimientosService(fakeMant(undefined, undefined, { foto: vi.fn(async () => null) })).leerFoto(1, 5))
      .rejects.toMatchObject({ code: 'NOT_FOUND', message: 'El mantenimiento no tiene foto' });
    await expect(new MantenimientosService(fakeMant(undefined, undefined, { foto: vi.fn(async () => undefined) })).leerFoto(1, 5))
      .rejects.toMatchObject({ code: 'NOT_FOUND', message: 'El mantenimiento no existe en esta junta' });
    expect(await new MantenimientosService(fakeMant(undefined, undefined, { foto: vi.fn(async () => JPEG) })).leerFoto(1, 5))
      .toEqual({ foto: JPEG, tipo: 'image/jpeg' });
  });
});
