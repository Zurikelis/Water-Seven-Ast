import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config/env.js';

describe('loadConfig', () => {
  it('configura OpenAI solo con clave y exige un modelo explícito', () => {
    expect(loadConfig({ OPENAI_API_KEY: '', OPENAI_MODEL: '', OPENAI_BASE_URL: '' }).openAi).toBeUndefined();
    expect(() => loadConfig({ OPENAI_API_KEY: 'clave-ficticia', OPENAI_MODEL: ' ' })).toThrow(
      /^Configuración inválida: OPENAI_MODEL: Es obligatorio cuando se configura OPENAI_API_KEY$/,
    );
    expect(loadConfig({ OPENAI_API_KEY: 'clave-ficticia', OPENAI_MODEL: 'modelo-prueba' }).openAi).toEqual({
      apiKey: 'clave-ficticia', model: 'modelo-prueba', baseUrl: 'https://api.openai.com/v1',
    });
    expect(loadConfig({ OPENAI_API_KEY: 'clave-ficticia', OPENAI_MODEL: 'modelo-prueba', OPENAI_BASE_URL: 'https://modelo.test/api' })
      .openAi?.baseUrl).toBe('https://modelo.test/api');
  });
  it('foto opcional: faltan variables y sigue arrancando; completas usa solo credenciales explícitas',()=>{
    expect(loadConfig({AWS_ACCESS_KEY_ID:'id-de-prueba'}).fotosPerfil).toBeUndefined();
    const env={AWS_ENDPOINT_URL_S3:'https://storage.example.test',AWS_ACCESS_KEY_ID:'id-de-prueba',AWS_SECRET_ACCESS_KEY:'secreto-falso',AWS_REGION:'us-east-2'};
    expect(loadConfig(env).fotosPerfil).toEqual({endpoint:env.AWS_ENDPOINT_URL_S3,accessKeyId:env.AWS_ACCESS_KEY_ID,secretAccessKey:env.AWS_SECRET_ACCESS_KEY,region:'us-east-2',bucket:'fotos-perfil'});
    expect(loadConfig({...env,FOTOS_PERFIL_BUCKET:'otro-bucket'}).fotosPerfil?.bucket).toBe('otro-bucket');
    expect(()=>loadConfig({...env,PORT:'mal'})).toThrow('PORT');
    try{loadConfig({...env,PORT:'mal'});}catch(error){expect(String(error)).not.toContain('secreto-falso');}
  });
  it('usa los valores por defecto', () => {
    expect(loadConfig({})).toEqual({
      nodeEnv: 'development',
      host: '0.0.0.0',
      port: 3000,
      corsOrigins: ['http://localhost:5173'],
      bodyLimit: 1048576,
      exposeErrors: false,
    });
  });

  it('separa CORS_ORIGINS por comas y quita espacios', () => {
    expect(loadConfig({ CORS_ORIGINS: 'http://a.com, http://b.com' }).corsOrigins).toEqual([
      'http://a.com',
      'http://b.com',
    ]);
  });

  it('rechaza un PORT no numérico', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/PORT/);
  });

  it('rechaza un origen CORS que no es URL', () => {
    expect(() => loadConfig({ CORS_ORIGINS: 'no-es-url' })).toThrow(/CORS_ORIGINS/);
  });
});
