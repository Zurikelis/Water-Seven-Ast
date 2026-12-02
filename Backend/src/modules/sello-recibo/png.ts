import { crc32, inflateSync } from 'node:zlib';

/** Tamaño máximo del archivo del sello: 1 MiB. */
export const MAX_SELLO = 1_048_576;
/** Lado máximo en píxeles. Frontend reduce el sello a 800 px; se admite hasta 2000 por si lo sube otro cliente. */
const MAX_LADO = 2000;
const FIRMA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Error de validación del archivo, con un mensaje que se puede mostrar tal cual. */
export class SelloInvalido extends Error {}

export type SelloPng = { ancho: number; alto: number };

function paeth(a: number, b: number, c: number) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/**
 * Valida un PNG de sello sin dependencias: firma de 8 bytes, CRC de cada bloque, IHDR en RGBA de 8 bits sin entrelazado
 * (el formato que exporta la aplicación), datos que se decodifican completos, y las mismas reglas de «sin fondo» que
 * `prepararSello` en Frontend: esquinas transparentes, al menos 10 % de píxeles con alfa menor que 10 y 0,2 % visibles.
 */
export function validarSelloPng(bytes: Buffer): SelloPng {
  const noEsPng = () => new SelloInvalido('El archivo no es un PNG válido');
  if (bytes.length < 8 + 25 || !bytes.subarray(0, 8).equals(FIRMA)) throw noEsPng();

  let offset = 8, ihdr: Buffer | undefined, terminado = false;
  const datos: Buffer[] = [];
  for (let bloques = 0; offset + 12 <= bytes.length && bloques < 10_000; bloques++) {
    const largo = bytes.readUInt32BE(offset);
    const fin = offset + 8 + largo + 4;
    if (fin > bytes.length) throw noEsPng();
    const tipo = bytes.toString('latin1', offset + 4, offset + 8);
    const cuerpo = bytes.subarray(offset + 8, offset + 8 + largo);
    if (crc32(bytes.subarray(offset + 4, offset + 8 + largo)) !== bytes.readUInt32BE(offset + 8 + largo)) throw noEsPng();
    if (bloques === 0 && (tipo !== 'IHDR' || largo !== 13)) throw noEsPng();
    if (tipo === 'IHDR' && bloques > 0) throw noEsPng();
    if (tipo === 'IHDR') ihdr = cuerpo;
    else if (tipo === 'IDAT') datos.push(cuerpo);
    else if (tipo === 'IEND') { terminado = true; break; }
    offset = fin;
  }
  if (!ihdr || !terminado || datos.length === 0) throw noEsPng();

  const ancho = ihdr.readUInt32BE(0), alto = ihdr.readUInt32BE(4);
  const [profundidad, color, compresion, filtro, entrelazado] = [ihdr[8], ihdr[9], ihdr[10], ihdr[11], ihdr[12]];
  if (ancho < 1 || alto < 1 || ancho > MAX_LADO || alto > MAX_LADO) throw new SelloInvalido(`Las dimensiones deben estar entre 1 y ${MAX_LADO} píxeles por lado`);
  if (profundidad !== 8 || color !== 6 || compresion !== 0 || filtro !== 0 || entrelazado !== 0) {
    throw new SelloInvalido('Solo se acepta un PNG con transparencia (RGBA de 8 bits, sin entrelazado)');
  }

  const columna = ancho * 4, esperado = alto * (columna + 1);
  let crudo: Buffer;
  try { crudo = inflateSync(Buffer.concat(datos), { maxOutputLength: esperado + 1 }); } catch { throw noEsPng(); }
  if (crudo.length !== esperado) throw noEsPng();

  const pixeles = Buffer.alloc(alto * columna);
  for (let y = 0; y < alto; y++) {
    const tipoFiltro = crudo[y * (columna + 1)]!;
    if (tipoFiltro > 4) throw noEsPng();
    const origen = y * (columna + 1) + 1, destino = y * columna;
    for (let i = 0; i < columna; i++) {
      const x = crudo[origen + i]!;
      const izquierda = i >= 4 ? pixeles[destino + i - 4]! : 0;
      const arriba = y > 0 ? pixeles[destino - columna + i]! : 0;
      const arribaIzquierda = y > 0 && i >= 4 ? pixeles[destino - columna + i - 4]! : 0;
      const suma = tipoFiltro === 0 ? 0 : tipoFiltro === 1 ? izquierda : tipoFiltro === 2 ? arriba
        : tipoFiltro === 3 ? (izquierda + arriba) >> 1 : paeth(izquierda, arriba, arribaIzquierda);
      pixeles[destino + i] = (x + suma) & 255;
    }
  }

  let transparentes = 0, visibles = 0;
  for (let i = 3; i < pixeles.length; i += 4) {
    if (pixeles[i]! < 10) transparentes++;
    else if (pixeles[i]! >= 128) visibles++;
  }
  const total = ancho * alto;
  const alfa = (x: number, y: number) => pixeles[(y * ancho + x) * 4 + 3]!;
  const esquinasLibres = [alfa(0, 0), alfa(ancho - 1, 0), alfa(0, alto - 1), alfa(ancho - 1, alto - 1)].every((a) => a < 10);
  if (!esquinasLibres || transparentes / total < 0.1) throw new SelloInvalido('La imagen tiene fondo. Cargá un PNG sin fondo (transparente)');
  if (visibles / total < 0.002) throw new SelloInvalido('La imagen está vacía: no se ve ninguna firma ni sello');
  return { ancho, alto };
}
