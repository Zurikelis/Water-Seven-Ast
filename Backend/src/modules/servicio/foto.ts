export const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type TipoFoto = (typeof TIPOS_FOTO)[number];
/** Límite de la foto de un mantenimiento (contrato Servicio: ≤ 2 MB). */
export const MAX_FOTO = 2 * 1024 * 1024;

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const empieza = (b: Buffer, firma: number[], desde = 0) => b.length >= desde + firma.length && firma.every((x, i) => b[desde + i] === x);
const ascii = (s: string) => [...s].map(c => c.charCodeAt(0));

/** Tipo real de la imagen por su firma (primeros bytes); null si no es jpeg, png ni webp. */
export function tipoPorFirma(b: Buffer): TipoFoto | null {
  if (empieza(b, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (empieza(b, PNG)) return 'image/png';
  if (empieza(b, ascii('RIFF')) && empieza(b, ascii('WEBP'), 8)) return 'image/webp';
  return null;
}
