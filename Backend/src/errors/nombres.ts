import { AppError } from './app-error.js';

/** Nombre sin distinguir mayúsculas, acentos ni espacios repetidos: «Brisas», «brisas» y « BRISAS » son el mismo. */
export const normalizarNombre = (texto: string): string =>
  texto.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').toLowerCase();

/** ¿Algún elemento de `lista` (distinto de `excluirId`) tiene el mismo nombre normalizado? */
export function hayNombreRepetido<T>(lista: T[], nombre: string, nombreDe: (item: T) => string, idDe: (item: T) => number, excluirId?: number): boolean {
  const buscado = normalizarNombre(nombre);
  return buscado !== '' && lista.some((item) => idDe(item) !== excluirId && normalizarNombre(nombreDe(item)) === buscado);
}

/** 409 de nombre repetido, con el campo señalado para que el cliente lo marque junto a su entrada (misma forma que `conflictoDuplicado`). */
export const nombreRepetidoError = (mensaje: string, campo: string) => new AppError('CONFLICT', mensaje, { campo });
