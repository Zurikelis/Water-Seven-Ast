import { expect,it } from 'vitest';
import { crearReclamoBody, editarReclamoBody, responderReclamoBody, reclamosQuery } from '../src/modules/reclamos/reclamos.schema.js';
import { TRANSICIONES } from '../src/modules/reclamos/reclamos.service.js';
const base = { categoria:'consulta',tipo:'otro',descripcion:' Consulta ' };
it('query coerciona IDs y paginación, valida fechas, rangos y campos estrictos',()=>{
  expect(reclamosQuery.parse({conexionId:'2'})).toMatchObject({conexionId:2,limit:25,offset:0});
  for (const query of [{limit:101},{offset:-1},{desde:'2026-02-30'},{desde:'2026-03-01',hasta:'2026-02-01'},{ajeno:1}]) expect(reclamosQuery.safeParse(query).success).toBe(false);
});
it('cuerpos estrictos y datosFormulario plano limitado',()=>{
  expect(crearReclamoBody.parse(base).descripcion).toBe('Consulta');
  expect(editarReclamoBody.safeParse({}).success).toBe(false);
  for (const extra of [{conexionId:'1'},{estado:'abierto'},{usuarioId:1},{foto:'imagen'},{descripcion:' '},{descripcion:'x'.repeat(501)}]) expect(crearReclamoBody.safeParse({...base,...extra}).success).toBe(false);
  for (const datosFormulario of [null,[],{anidado:{}},{lista:[]},{texto:'x'.repeat(201)},Object.fromEntries(Array.from({length:21},(_,i)=>[i,true]))]) expect(crearReclamoBody.safeParse({...base,datosFormulario}).success).toBe(false);
  expect(crearReclamoBody.safeParse({...base,datosFormulario:{texto:'x'.repeat(200),numero:3,bool:false}}).success).toBe(true);
});
it('respuesta obligatoria al finalizar y matriz completa de transiciones',()=>{
  for (const estado of ['resuelto','rechazado']) {
    expect(responderReclamoBody.safeParse({estado}).success).toBe(false);
    expect(responderReclamoBody.safeParse({estado,respuesta:' Atendida '}).success).toBe(true);
  }
  expect(responderReclamoBody.safeParse({estado:'en_proceso'}).success).toBe(true);
  for (const body of [{estado:'abierto'},{estado:'resuelto',respuesta:' '},{estado:'resuelto',respuesta:'x',respondidoPor:2}]) expect(responderReclamoBody.safeParse(body).success).toBe(false);
  expect(TRANSICIONES).toEqual({abierto:['en_proceso','resuelto','rechazado'],en_proceso:['resuelto','rechazado'],resuelto:[],rechazado:[]});
});
