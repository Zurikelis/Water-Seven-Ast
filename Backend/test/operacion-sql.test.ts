import { expect, it } from 'vitest';
import { AppError } from '../src/errors/app-error.js';
import { dbCall, setClause } from '../src/modules/operacion/operacion.sql.js';

const columns = { primerNombre: 'primer_nombre', dni: 'dni' } as const;

it('setClause arma SET parametrizado solo con columnas del mapa y omite undefined', () => {
  const result = setClause(columns, { primerNombre: 'Ana', dni: null, ajeno: 'x', otro: undefined }, 3);
  expect(result.sql).toBe('primer_nombre=$3,dni=$4');
  expect(result.values).toEqual(['Ana', null]);
});

it('setClause con parche vacío devuelve SQL vacío', () => {
  expect(setClause(columns, { ajeno: 1 }, 2)).toEqual({ sql: '', values: [] });
});

it('setClause jamás interpola valores ni claves ajenas al mapa', () => {
  const result = setClause(columns, { 'dni; DROP TABLE abonados': 'x', dni: "1' OR '1'='1" }, 1);
  expect(result.sql).toBe('dni=$1');
  expect(result.values).toEqual(["1' OR '1'='1"]);
});

it('dbCall traduce RAISE EXCEPTION (P0001) a AppError con el código pedido', async () => {
  const failure = Object.assign(new Error('La conexion C-001 no esta suspendida'), { code: 'P0001' });
  await expect(dbCall(async () => { throw failure; })).rejects.toMatchObject({ code: 'CONFLICT', statusCode: 409, message: 'La conexion C-001 no esta suspendida' });
  await expect(dbCall(async () => { throw failure; }, 'BAD_REQUEST')).rejects.toMatchObject({ code: 'BAD_REQUEST', statusCode: 400 });
});

it('dbCall deja pasar cualquier otro error y devuelve el valor normal', async () => {
  const other = Object.assign(new Error('boom'), { code: '08006' });
  await expect(dbCall(async () => { throw other; })).rejects.toBe(other);
  await expect(dbCall(async () => 7)).resolves.toBe(7);
  expect(AppError).toBeDefined();
});

it('dbCall conserva rechazos no Error y P0001 sin mensaje de negocio', async () => {
  for (const failure of [null, undefined, 'fallo', 0, { code: 'P0001', message: '' }, { code: 'P0001', message: 1 }]) {
    await expect(dbCall(async () => { throw failure; })).rejects.toBe(failure);
  }
});

it('setClause ignora claves heredadas del mapa y valores undefined', () => {
  expect(setClause(columns, { constructor: 'x', toString: 'x', primerNombre: undefined, dni: '0801' }, 2))
    .toEqual({ sql: 'dni=$2', values: ['0801'] });
});