import { expect,it } from 'vitest';
import { AlmacenamientoFotosS3 } from '../src/modules/foto-perfil/almacenamiento.js';
it('V66: firma local S3 con credenciales explícitas, bucket privado y TTL de 300 segundos; sin petición de red',async()=>{
  const storage=new AlmacenamientoFotosS3({endpoint:'https://storage.example.test',region:'us-east-2',bucket:'fotos-perfil',accessKeyId:'ID_FICTICIO',secretAccessKey:'secreto-falso-solo-prueba'});
  const signed=new URL(await storage.urlFirmada('usuarios/2/foto.png',300));
  expect(signed.hostname).toBe('storage.example.test');expect(signed.pathname).toBe('/fotos-perfil/usuarios/2/foto.png');
  expect(signed.searchParams.get('X-Amz-Expires')).toBe('300');expect(signed.searchParams.get('X-Amz-Credential')).toContain('ID_FICTICIO/');
  expect(signed.href).not.toContain('secreto-falso-solo-prueba');
  expect(new URL(await storage.urlFirmada('usuarios/2/anterior.png',300,'bucket-anterior')).pathname).toBe('/bucket-anterior/usuarios/2/anterior.png');
});
