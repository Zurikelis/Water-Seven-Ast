import { describe, expect, it } from 'vitest';
import { createJuntaSchema } from '../src/modules/juntas/juntas.schema.js';
import { configuracionJuntaSchema } from '../src/modules/juntas/configuracion.schema.js';
import {
  sectorSchema,
  calleSchema,
  tipoTarifaSchema,
} from '../src/modules/juntas/catalogos.schema.js';

describe('Validaciones del m¾dulo Juntas', () => {
  it('acepta los datos generales de una Junta', () => {
    const result = createJuntaSchema.safeParse({
      nombre: 'Junta de Agua El Mirador',


    });

    expect(result.success).toBe(true);
  });

  it('rechaza una Junta sin nombre', () => {
    const result = createJuntaSchema.safeParse({
      nombre: '',


    });

    expect(result.success).toBe(false);
  });

  it('acepta una configuraci¾n vßlida', () => {
    const result = configuracionJuntaSchema.safeParse({
      mesesMora: '3',
      diaVencimiento: '28',
      moneda: 'HNL',
      costoReconexion: '200.00',
      costoPegue: '6800.00',
    });

    expect(result.success).toBe(true);
  });

  it('rechaza un dÝa de vencimiento fuera del rango', () => {
    const result = configuracionJuntaSchema.safeParse({
      mesesMora: '3',
      diaVencimiento: '35',
      moneda: 'HNL',
      costoReconexion: '200.00',
      costoPegue: '6800.00',
    });

    expect(result.success).toBe(false);
  });

  it('acepta un sector con nombre', () => {
    expect(sectorSchema.safeParse({ nombre: 'Sector Norte' }).success).toBe(true);
  });

  it('acepta una calle con su sector', () => {
    expect(calleSchema.safeParse({
      nombre: 'Calle Principal',
      sectorId: '1',
      activa: true,
    }).success).toBe(true);
  });

  it('acepta un tipo de tarifa', () => {
    expect(tipoTarifaSchema.safeParse({
      nombre: 'General',
    }).success).toBe(true);
  });
});
