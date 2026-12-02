import * as React from "react"
import { useAuth } from "@/components/auth-provider"
import { useApiResource } from "@/hooks/use-api-resource"
import { api, jsonBody } from "@/lib/api"
import type { ApiSector, ApiCalle, ApiTipo, ApiTarifa } from "@/lib/operaciones-api"
import type { Calle, Sector, Tarifa, TarifaFormulario, TipoTarifa } from "@/lib/catalogos"

type CatalogosContextValue = {
 sectores: Sector[]; calles: Calle[]; tipos: TipoTarifa[]; tarifas: Tarifa[];
 loading: boolean; error: string | null; reload: () => void;
 guardarSector: (value: Sector, editar: boolean) => Promise<void>;
 guardarCalle: (value: Calle, editar: boolean) => Promise<void>;
 guardarTipo: (value: {tipo: TipoTarifa; tarifaInicial: Tarifa | null}, editar: boolean) => Promise<void>;
 guardarTarifa: (value: TarifaFormulario) => Promise<void>;
 /** Corrige una tarifa: solo se envían los campos que cambian (el servidor rechaza con 409 si ya tiene cargos). */
 editarTarifa: (id: string, cambios: {monto?: number; desde?: string; hasta?: string | null}) => Promise<void>;
 /** Cancela una tarifa cargada por error (definitivo; el servidor rechaza con 409 si ya tiene cargos). */
 cancelarTarifa: (id: string, motivo: string) => Promise<void>;
 estado: (recurso: "sectores"|"calles"|"tipos-tarifa", id: string, activo: boolean) => Promise<void>;
}
const CatalogosContext=React.createContext<CatalogosContextValue|null>(null)
export function CatalogosProvider({children}:{children:React.ReactNode}) {
 const auth=useAuth()
 const path=auth.juntaId && auth.can("catalogos.ver") ? `/juntas/${auth.juntaId}` : null
 const sectors=useApiResource<ApiSector[]>(path?`${path}/sectores`:null,auth.identityKey)
 const streets=useApiResource<ApiCalle[]>(path?`${path}/calles`:null,auth.identityKey)
 const types=useApiResource<ApiTipo[]>(path?`${path}/tipos-tarifa`:null,auth.identityKey)
 const prices=useApiResource<ApiTarifa[]>(path?`${path}/tarifas`:null,auth.identityKey)
 const reload=()=>{sectors.reload();streets.reload();types.reload();prices.reload()}
 const loading=sectors.loading||streets.loading||types.loading||prices.loading
 const error=sectors.error||streets.error||types.error||prices.error
 const calles:Calle[]=(streets.data??[]).map(c=>({id:String(c.calleId),nombre:c.nombre,sectorId:String(c.sectorId),activa:c.activa,conexiones:0}))
 const sectores:Sector[]=(sectors.data??[]).map(s=>({id:String(s.sectorId),nombre:s.nombre,activo:s.activo,calles:calles.filter(c=>c.sectorId===String(s.sectorId)).length,conexiones:0}))
 const tipos:TipoTarifa[]=(types.data??[]).map(t=>({id:String(t.tipoTarifaId),codigo:t.codigo,nombre:t.nombre,descripcion:t.descripcion??"",activo:t.activo,requiereTerceraEdad:t.requiereTerceraEdad,requiereCisterna:t.requiereCisterna,conexiones:0}))
 const tarifas:Tarifa[]=(prices.data??[]).map(t=>({id:String(t.tarifaId),tipoId:String(t.tipoTarifaId),monto:t.montoMensual,desde:t.vigenteDesde,hasta:t.vigenteHasta,estado:t.estado??"activa",motivoCancelacion:t.motivoCancelacion??null}))
 async function save(recurso:string,body:object,id?:string) {
  if(!path || !auth.can("catalogos.editar"))throw new Error("No tienes permisos para modificar este catálogo")
  await api(`${path}/${recurso}${id?`/${id}`:""}`,{method:id?"PATCH":"POST",body:jsonBody(body)})
  reload()
 }
 const value:CatalogosContextValue={sectores,calles,tipos,tarifas,loading,error,reload,
  guardarSector:(s,editar)=>save("sectores",{nombre:s.nombre,activo:s.activo},editar?s.id:undefined),
  guardarCalle:(c,editar)=>save("calles",{nombre:c.nombre,sectorId:Number(c.sectorId),activa:c.activa},editar?c.id:undefined),
  guardarTipo:({tipo,tarifaInicial},editar)=>save("tipos-tarifa",{nombre:tipo.nombre,descripcion:tipo.descripcion||null,activo:tipo.activo,requiereTerceraEdad:tipo.requiereTerceraEdad??false,requiereCisterna:tipo.requiereCisterna??false,...(!editar && tarifaInicial?{tarifaInicial:{montoMensual:tarifaInicial.monto,vigenteDesde:tarifaInicial.desde}}:{})},editar?tipo.id:undefined),
  guardarTarifa:t=>save("tarifas",{tipoTarifaId:Number(t.tipoId),montoMensual:t.monto,vigenteDesde:t.desde,reemplazarVigente:true}),
  editarTarifa:(id,c)=>save("tarifas",{...(c.monto!==undefined?{montoMensual:c.monto}:{}),...(c.desde!==undefined?{vigenteDesde:c.desde}:{}),...(c.hasta!==undefined?{vigenteHasta:c.hasta}:{})},id),
  cancelarTarifa:async(id,motivo)=>{if(!path||!auth.can("catalogos.editar"))throw new Error("No tienes permisos para modificar este catálogo");await api(`${path}/tarifas/${id}/estado`,{method:"PATCH",body:jsonBody({cancelada:true,motivo})});reload()},
  estado:async(recurso,id,activo)=>{if(!path)throw new Error("Selecciona una junta");await api(`${path}/${recurso}/${id}/estado`,{method:"PATCH",body:jsonBody({activo})});reload()},
 }
 return <CatalogosContext.Provider value={value}>{children}</CatalogosContext.Provider>
}
// eslint-disable-next-line react-refresh/only-export-components
export function useCatalogos(){const value=React.useContext(CatalogosContext);if(!value)throw new Error("useCatalogos requiere CatalogosProvider");return value}
