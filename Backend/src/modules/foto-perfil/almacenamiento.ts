import { S3Client,PutObjectCommand,DeleteObjectCommand,GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { FotosPerfilConfig } from '../../config/env.js';
import type { TipoFoto } from '../servicio/foto.js';
export interface AlmacenamientoFotos {
  readonly bucket?:string;
  subir(clave:string,bytes:Buffer,tipo:TipoFoto):Promise<void>;
  borrar(clave:string,bucket?:string):Promise<void>;
  urlFirmada(clave:string,segundos:number,bucket?:string):Promise<string>;
}
export class AlmacenamientoFotosS3 implements AlmacenamientoFotos {
  readonly bucket:string;
  private readonly client:S3Client;
  constructor(config:FotosPerfilConfig) {
    this.bucket=config.bucket;
    this.client=new S3Client({endpoint:config.endpoint,region:config.region,forcePathStyle:true,maxAttempts:3,retryMode:'standard',
      credentials:{accessKeyId:config.accessKeyId,secretAccessKey:config.secretAccessKey}});
  }
  async subir(clave:string,bytes:Buffer,tipo:TipoFoto) {await this.client.send(new PutObjectCommand({Bucket:this.bucket,Key:clave,Body:bytes,ContentType:tipo}));}
  async borrar(clave:string,bucket=this.bucket) {await this.client.send(new DeleteObjectCommand({Bucket:bucket,Key:clave}));}
  urlFirmada(clave:string,segundos:number,bucket=this.bucket) {return getSignedUrl(this.client,new GetObjectCommand({Bucket:bucket,Key:clave}),{expiresIn:segundos});}
}
