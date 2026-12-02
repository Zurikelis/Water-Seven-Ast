import { describe, expect, it } from 'vitest';
import { hayNombreRepetido, normalizarNombre } from '../src/errors/nombres.js';

describe('nombres: comparación sin distinguir mayúsculas, acentos ni espacios', () => {
  it('normaliza mayúsculas, acentos y espacios repetidos', () => {
    expect(normalizarNombre('  BRISÓN   Norte ')).toBe('brison norte');
    expect(normalizarNombre('Brisas')).toBe(normalizarNombre('brisas'));
    expect(normalizarNombre('Calle Éxito')).toBe(normalizarNombre('calle exito'));
  });

  it('detecta el repetido y excluye al propio elemento', () => {
    const lista = [{ id: 1, nombre: 'Brisas' }, { id: 2, nombre: 'Centro' }];
    const nombreDe = (x: { nombre: string }) => x.nombre;
    const idDe = (x: { id: number }) => x.id;
    expect(hayNombreRepetido(lista, ' BRISAS ', nombreDe, idDe)).toBe(true);
    expect(hayNombreRepetido(lista, 'brisas', nombreDe, idDe, 1)).toBe(false);
    expect(hayNombreRepetido(lista, 'Brisas Norte', nombreDe, idDe)).toBe(false);
    expect(hayNombreRepetido(lista, '   ', nombreDe, idDe)).toBe(false);
  });
});
