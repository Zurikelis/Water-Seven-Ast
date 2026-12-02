import { expect, it } from 'vitest';
import { administrationPermissions, knownPermissions, operationPermissions } from '../src/security/policy.js';

it('S2: los permisos operativos se suman a los de administración sin duplicados', () => {
  expect(knownPermissions).toEqual([...administrationPermissions, ...operationPermissions]);
  expect(new Set(knownPermissions).size).toBe(knownPermissions.length);
  expect(operationPermissions).toEqual(expect.arrayContaining([
    'abonados.ver', 'abonados.crear', 'abonados.editar',
    'conexiones.ver', 'conexiones.crear', 'conexiones.editar', 'conexiones.estado',
    'cobros.ver', 'cobros.editar', 'cobros.verificar', 'cobros.anular', 'cobros.suspender',
    'finanzas.ver', 'finanzas.editar', 'servicio.ver', 'servicio.editar',
  ]));
});

it('S2: todo permiso sigue el formato modulo.accion', () => {
  for (const permission of knownPermissions) expect(permission).toMatch(/^[a-z]+\.[a-z_]+$/);
});

it('E1: catálogo de 35 permisos, sin grupos retirados', () => {
  expect(knownPermissions).toHaveLength(35);
  expect(knownPermissions.some(code => /^(cargos|pagos|mensualidades)\./.test(code))).toBe(false);
});
