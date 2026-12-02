import { describe, expect, it } from 'vitest';
import { errorStatus } from '../src/errors/app-error.js';
import { CLAVES_DETALLE_PERMITIDAS, CODIGOS_DBA, ERRORES_CONCILIACION } from '../src/modules/conciliaciones/conciliaciones.errores.js';

/** Tabla CO (028) → código de error HTTP. Contrato fijado en la guía de conciliaciones §4.9. */
const esperado = {
  CO001: ['CONCILIACION_PERIODO_INVALIDO', 400],
  CO002: ['CONCILIACION_SIN_CONTINUIDAD', 409],
  CO003: ['CONCILIACION_ORIGEN_NO_ENCONTRADO', 404],
  CO004: ['CONCILIACION_SALDOS_INVALIDOS', 400],
  CO006: ['CONCILIACION_PAGOS_PENDIENTES', 409],
  CO007: ['CONCILIACION_ORIGEN_INVALIDO', 400],
  CO008: ['FORBIDDEN', 403],
  CO009: ['CONCILIACION_HISTORIAL_INMUTABLE', 409],
  CO010: ['CONCILIACION_REQUIERE_REEMPLAZO', 409],
  CO011: ['CONCILIACION_REEMPLAZO_INVALIDO', 409],
  CO012: ['CUENTA_BANCO_CON_CONCILIACIONES', 409],
  CO013: ['CONCILIACION_CLAVE_REUTILIZADA', 409],
} as const;

describe('conciliaciones · tabla de errores CO', () => {
  it('cubre exactamente los códigos documentados del 028 (sin CO005)', () => {
    expect([...CODIGOS_DBA].sort()).toEqual(Object.keys(esperado).sort());
    expect(Object.keys(ERRORES_CONCILIACION).sort()).toEqual(Object.keys(esperado).sort());
  });

  it.each(Object.entries(esperado))('%s → %s', (co, [codigo, http]) => {
    const mapeado = ERRORES_CONCILIACION[co as keyof typeof ERRORES_CONCILIACION];
    expect(mapeado).toBe(codigo);
    expect(errorStatus[mapeado]).toBe(http);
  });

  it('expone los códigos propios de bloqueo y lectura en conflicto como 409', () => {
    expect(errorStatus.OPERACION_EN_CURSO).toBe(409);
    expect(errorStatus.LECTURA_EN_CONFLICTO).toBe(409);
  });

  it('limita details a la lista blanca acordada', () => {
    expect([...CLAVES_DETALLE_PERMITIDAS]).toEqual(['vigenteId', 'pagoIds', 'motivo']);
  });
});
