import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import type { FotosPerfilConfig } from '../../config/env.js';

/**
 * Almacenamiento de objetos del sello de la junta. A diferencia de las fotos de perfil no hay URL firmada: la imagen se
 * lee en el servidor y se entrega por el propio API, porque Frontend la dibuja en un lienzo y una imagen de otro origen
 * sin CORS lo marcaría como contaminado e impediría exportar el recibo.
 */
export interface AlmacenamientoSellos {
  readonly bucket?: string;
  subir(clave: string, bytes: Buffer, tipo: 'image/png'): Promise<void>;
  borrar(clave: string, bucket?: string): Promise<void>;
  obtener(clave: string, bucket?: string): Promise<Buffer>;
}

export class AlmacenamientoSellosS3 implements AlmacenamientoSellos {
  readonly bucket: string;
  private readonly client: S3Client;
  constructor(config: FotosPerfilConfig) {
    this.bucket = config.bucket;
    this.client = new S3Client({ endpoint: config.endpoint, region: config.region, forcePathStyle: true, maxAttempts: 3, retryMode: 'standard',
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey } });
  }
  async subir(clave: string, bytes: Buffer, tipo: 'image/png') { await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: clave, Body: bytes, ContentType: tipo })); }
  async borrar(clave: string, bucket = this.bucket) { await this.client.send(new DeleteObjectCommand({ Bucket: bucket, Key: clave })); }
  async obtener(clave: string, bucket = this.bucket) {
    const respuesta = await this.client.send(new GetObjectCommand({ Bucket: bucket, Key: clave }));
    if (!respuesta.Body) throw new Error('Objeto sin contenido');
    return Buffer.from(await respuesta.Body.transformToByteArray());
  }
}
