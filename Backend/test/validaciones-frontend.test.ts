import { expect, it } from 'vitest';
const v = await import(new URL('../../Frontend/src/lib/validaciones.ts', import.meta.url).href);

it('correo: mismo criterio que Backend (z.email), con dominio con punto y hasta 120', () => {
  for (const bueno of ['ana@correo.com', ' ana@correo.com ', 'a.b+c@sub.dominio.hn']) expect(v.errorCorreo(bueno), bueno).toBeNull();
  for (const malo of ['a@b', 'ana@', '@correo.com', 'ana correo@x.com', 'ana@@x.com', `${'a'.repeat(115)}@x.com`]) expect(v.errorCorreo(malo), malo).toMatch(/correo válido/);
  expect(v.errorCorreo('')).toBeNull(); // vacío lo reporta «obligatorio», no esta capa
  expect(v.errorCorreo('   ')).toBeNull();
});
it('DNI: exactamente 13 dígitos', () => {
  expect(v.errorDni('0801199901234')).toBeNull();
  expect(v.errorDni('')).toBeNull();
  for (const malo of ['0801-1999-01234', '080119990123', '08011999012345', '08011999O1234', ' 0801199901234']) expect(v.errorDni(malo), malo).toMatch(/13 dígitos/);
});
it('usuario: 3 a 50 caracteres de letras sin tilde, números, punto, guion y guion bajo', () => {
  for (const bueno of ['ana', 'ana.perez', 'a-b_c.9', 'x'.repeat(50)]) expect(v.errorUsuario(bueno), bueno).toBeNull();
  for (const malo of ['ab', 'ana perez', 'añá', 'ana@x', 'x'.repeat(51), 'ana/x']) expect(v.errorUsuario(malo), malo).toMatch(/3 a 50/);
  expect(v.errorUsuario('')).toBeNull();
});
it('texto vacío: solo espacios cuenta como vacío', () => {
  expect(v.esTextoVacio('   ')).toBe(true);
  expect(v.esTextoVacio(' a ')).toBe(false);
});
it('teléfono de Honduras: 8 dígitos que empiezan con 2, 3, 7, 8 o 9; guion y prefijo 504 opcionales; se guarda como 9999-9999', () => {
  for (const bueno of ['9999-9999', '99999999', '2234 5678', '3123-4567', '8765-4321', '+504 9999-9999', '504 99999999', '504-9999-9999', ' 9999-9999 ']) expect(v.errorTelefono(bueno), bueno).toBeNull();
  for (const malo of ['1234-5678', '4123-4567', '5123-4567', '6123-4567', '0123-4567', '9999-999', '9999-99999', '99-999-999', 'abcd-efgh', '9999 99 99', '+1 9999-9999', '9999--9999']) expect(v.errorTelefono(malo), malo).toMatch(/Honduras/);
  expect(v.errorTelefono('')).toBeNull();
  expect(v.normalizarTelefono('+504 9999 9999')).toBe('9999-9999');
  expect(v.normalizarTelefono('99999999')).toBe('9999-9999');
  expect(v.normalizarTelefono('2234-5678')).toBe('2234-5678');
  expect(v.normalizarTelefono('  abc ')).toBe('abc');
});
