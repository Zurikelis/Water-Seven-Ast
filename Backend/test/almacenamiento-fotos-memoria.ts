import type { TipoFoto } from '../src/modules/servicio/foto.js';
export class AlmacenamientoFotosMemoria {
  readonly bucket='fotos-perfil';
  readonly objetos=new Map<string,{bytes:Buffer;tipo:TipoFoto}>();
  falloSubir=false; falloBorrar=false; falloFirmar=false;
  alBorrar?: (clave:string)=>Promise<void>;
  async subir(clave:string,bytes:Buffer,tipo:TipoFoto) {
    if(this.falloSubir) throw new Error('credencial privada');
    this.objetos.set(clave,{bytes:Buffer.from(bytes),tipo});
  }
  async borrar(clave:string) {
    await this.alBorrar?.(clave);
    if(this.falloBorrar) throw new Error('endpoint privado');
    this.objetos.delete(clave);
  }
  async urlFirmada(clave:string,segundos:number) {
    if(this.falloFirmar) throw new Error('firma privada');
    return `https://memoria.example.test/${clave}?segundos=${segundos}&firma=privada`;
  }
  reset() {this.objetos.clear();this.falloSubir=this.falloBorrar=this.falloFirmar=false;this.alBorrar=undefined;}
}
