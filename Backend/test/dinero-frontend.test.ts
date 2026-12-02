import { expect, it } from 'vitest';
const dinero = await import(new URL('../../Frontend/src/lib/modulos/dinero.ts', import.meta.url).href);
it('dinero Frontend conserva centavos por encima del límite seguro de Number', () => {
  expect(dinero.centavosATexto(dinero.sumarDinero(['90071992547409.92', '0.01']))).toBe('90071992547409.93');
  expect(dinero.centavosATexto(dinero.sumarDinero(['-12.34', '12.33']))).toBe('-0.01');
  expect(dinero.centavosATexto(dinero.sumarDinero([]))).toBe('0.00');
});
it('entrada monetaria y presentación conservan texto decimal sin redondeos binarios', () => {
  expect(dinero.aDinero('001,500.5')).toBe('1500.50');
  expect(dinero.aDinero('0.001')).toBeNull();
  expect(dinero.lempiras('-90071992547409.93')).toBe('-L 90,071,992,547,409.93');
});
it('regla única de dinero: la coma solo separa miles y en su sitio; «150,50» no es 15050', () => {
  expect(dinero.aDinero('1,500')).toBe('1500.00');
  expect(dinero.aDinero('1,500.5')).toBe('1500.50');
  expect(dinero.aDinero('12,345,678.90')).toBe('12345678.90');
  for (const malo of ['150,50', '1,50', '12,34', '1,5000', ',500', '1,,500', '1.5.0', '', ' ', 'abc', '1e3', '0.001', '1500.', '.5', '+5']) expect(dinero.aDinero(malo), malo).toBeNull();
});
it('regla única de dinero: signo solo cuando se permite, y tope de enteros de la columna', () => {
  expect(dinero.aDinero('-5')).toBeNull();
  expect(dinero.aDinero('-5.5', { negativo: true })).toBe('-5.50');
  expect(dinero.aDinero('-0', { negativo: true })).toBe('0.00');
  expect(dinero.aDinero('--5', { negativo: true })).toBeNull();
  expect(dinero.aDinero('9999999999.99')).toBe('9999999999.99');
  expect(dinero.aDinero('10000000000')).toBeNull();
  expect(dinero.aDinero('999999999999.99', { negativo: true, enteros: dinero.ENTEROS_SALDO })).toBe('999999999999.99');
  expect(dinero.aDinero('1000000000000', { negativo: true, enteros: dinero.ENTEROS_SALDO })).toBeNull();
});
