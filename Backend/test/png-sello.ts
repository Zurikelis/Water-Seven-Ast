import { crc32, deflateSync } from 'node:zlib';

const FIRMA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function bloque(tipo: string, datos: Buffer) {
  const cabecera = Buffer.alloc(8);
  cabecera.writeUInt32BE(datos.length, 0);
  cabecera.write(tipo, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([cabecera.subarray(4), datos])), 0);
  return Buffer.concat([cabecera, datos, crc]);
}

type Pixel = [number, number, number, number];
type Opciones = { color?: number; profundidad?: number; entrelazado?: number; filtro?: 0 | 1 | 2 | 3 | 4; crcMalo?: boolean };

/** PNG RGBA de 8 bits con la imagen que devuelva `pixel(x, y)`; solo para pruebas, sin dependencias. */
export function crearPng(ancho: number, alto: number, pixel: (x: number, y: number) => Pixel, opciones: Opciones = {}) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(ancho, 0); ihdr.writeUInt32BE(alto, 4);
  ihdr[8] = opciones.profundidad ?? 8; ihdr[9] = opciones.color ?? 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = opciones.entrelazado ?? 0;
  const columna = ancho * 4, tipoFiltro = opciones.filtro ?? 0;
  const lineas: Buffer[] = [];
  const anterior = Buffer.alloc(columna);
  const actual = Buffer.alloc(columna);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) pixel(x, y).forEach((v, i) => { actual[x * 4 + i] = v; });
    const fila = Buffer.alloc(columna + 1);
    fila[0] = tipoFiltro;
    for (let i = 0; i < columna; i++) {
      const izquierda = i >= 4 ? actual[i - 4]! : 0, arriba = y > 0 ? anterior[i]! : 0, arribaIzquierda = y > 0 && i >= 4 ? anterior[i - 4]! : 0;
      const p = izquierda + arriba - arribaIzquierda;
      const paeth = Math.abs(p - izquierda) <= Math.abs(p - arriba) && Math.abs(p - izquierda) <= Math.abs(p - arribaIzquierda) ? izquierda : Math.abs(p - arriba) <= Math.abs(p - arribaIzquierda) ? arriba : arribaIzquierda;
      const prediccion = tipoFiltro === 0 ? 0 : tipoFiltro === 1 ? izquierda : tipoFiltro === 2 ? arriba : tipoFiltro === 3 ? (izquierda + arriba) >> 1 : paeth;
      fila[i + 1] = (actual[i]! - prediccion) & 255;
    }
    lineas.push(fila);
    actual.copy(anterior);
  }
  const idat = bloque('IDAT', deflateSync(Buffer.concat(lineas)));
  if (opciones.crcMalo) idat[idat.length - 1] ^= 0xff;
  return Buffer.concat([FIRMA, bloque('IHDR', ihdr), idat, bloque('IEND', Buffer.alloc(0))]);
}

/** Sello válido: transparente salvo un cuadro opaco al centro (esquinas libres y más de 0,2 % visible). */
export const selloValido = (ancho = 40, alto = 20, color: [number, number, number] = [10, 40, 160], filtro: Opciones['filtro'] = 0) =>
  crearPng(ancho, alto, (x, y) => (x > ancho / 4 && x < (3 * ancho) / 4 && y > alto / 4 && y < (3 * alto) / 4 ? [...color, 255] : [0, 0, 0, 0]), { filtro });

/** Imagen sin transparencia: se rechaza por tener fondo. */
export const selloConFondo = () => crearPng(30, 30, () => [255, 255, 255, 255]);
/** Imagen totalmente transparente: se rechaza por estar vacía. */
export const selloVacio = () => crearPng(30, 30, () => [0, 0, 0, 0]);

export class AlmacenamientoSellosMemoria {
  readonly bucket = 'sellos-juntas';
  readonly objetos = new Map<string, Buffer>();
  falloSubir = false; falloBorrar = false; falloObtener = false;
  alBorrar?: (clave: string) => Promise<void>;
  async subir(clave: string, bytes: Buffer) {
    if (this.falloSubir) throw new Error('credencial privada');
    this.objetos.set(clave, Buffer.from(bytes));
  }
  async borrar(clave: string) {
    await this.alBorrar?.(clave);
    if (this.falloBorrar) throw new Error('endpoint privado');
    this.objetos.delete(clave);
  }
  async obtener(clave: string) {
    if (this.falloObtener) throw new Error('endpoint privado');
    const bytes = this.objetos.get(clave);
    if (!bytes) throw new Error('objeto inexistente');
    return Buffer.from(bytes);
  }
  reset() { this.objetos.clear(); this.falloSubir = this.falloBorrar = this.falloObtener = false; this.alBorrar = undefined; }
}
