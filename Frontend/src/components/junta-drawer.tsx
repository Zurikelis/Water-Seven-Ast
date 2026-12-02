import { aDinero } from "@/lib/modulos/dinero"
import { errorCorreo, errorTelefono, normalizarTelefono, soloDigitos, soloDinero, soloTelefono } from "@/lib/validaciones"
import { ErrorCampo } from "@/components/error-campo"
import { CargandoFormulario } from "@/components/estados-carga"
import * as React from "react"
import { FormDrawer } from "@/components/catalogo-drawers"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/components/auth-provider"
import { useApiResource } from "@/hooks/use-api-resource"
import { api, jsonBody } from "@/lib/api"
import type { ApiJunta, ApiConfiguracion } from "@/lib/operaciones-api"

type Props={open:boolean;onOpenChange:(open:boolean)=>void;juntaId:number|null;modo:"datos"|"configuracion";onSaved:()=>void}
function DatosJunta({initial,...props}:Props&{initial:ApiJunta|null}){
 const [form,setForm]=React.useState({nombre:initial?.nombre??"",direccion:initial?.direccion??"",personeriaJuridica:initial?.personeriaJuridica??"",telefono:initial?.telefono??"",correo:initial?.correo??""})
 const fields=[{key:"nombre",label:"Nombre de la junta",max:150},{key:"direccion",label:"Dirección",max:250},{key:"personeriaJuridica",label:"Personería jurídica",max:100},{key:"telefono",label:"Teléfono",max:20},{key:"correo",label:"Correo",max:120}] as const
 return <FormDrawer open={props.open} onOpenChange={props.onOpenChange} titulo={initial?"Editar junta":"Nueva junta"} descripcion={initial?"Actualiza los datos generales de la junta.":"Crea la junta y configura sus parámetros y usuarios después."} etiquetaGuardar={initial?"Guardar cambios":"Crear junta"} valido={form.nombre.trim().length>0&&!errorCorreo(form.correo)&&!errorTelefono(form.telefono)} onSubmit={async()=>{
  await api(initial?`/juntas/${initial.id}`:"/juntas",{method:initial?"PATCH":"POST",body:jsonBody({...form,nombre:form.nombre.trim(),telefono:normalizarTelefono(form.telefono)||null,correo:form.correo.trim()||null})});props.onSaved()
 }}>{fields.map(f=><Field key={f.key}><FieldLabel htmlFor={`junta-${f.key}`}>{f.label}{f.key==="nombre"?" *":""}</FieldLabel><Input id={`junta-${f.key}`} type={f.key==="correo"?"email":"text"} maxLength={f.max} value={form[f.key]} onChange={e=>setForm({...form,[f.key]:f.key==="telefono"?soloTelefono(e.target.value):e.target.value})}/>{f.key==="nombre"&&<ErrorCampo campo="nombre"/>}{f.key==="telefono"&&errorTelefono(form.telefono)&&<FieldDescription role="alert" className="text-destructive">{errorTelefono(form.telefono)}</FieldDescription>}{f.key==="correo"&&errorCorreo(form.correo)&&<FieldDescription role="alert" className="text-destructive">{errorCorreo(form.correo)}</FieldDescription>}</Field>)}</FormDrawer>
}
function ConfiguracionJunta({initial,...props}:Props&{initial:ApiConfiguracion}){
 const [form,setForm]=React.useState({...initial,mesesSuspension:String(initial.mesesSuspension),diaVencimientoMes:String(initial.diaVencimientoMes)})
 const amounts=[{key:"costoReconexion",label:"Costo de reconexión"},{key:"costoPegue",label:"Costo de pegue"}] as const
 const mesesOk=/^\d+$/.test(form.mesesSuspension)&&Number(form.mesesSuspension)>=1&&Number(form.mesesSuspension)<=32767
 const diaOk=/^\d+$/.test(form.diaVencimientoMes)&&Number(form.diaVencimientoMes)>=1&&Number(form.diaVencimientoMes)<=28
 const valido=mesesOk&&diaOk&&amounts.every(f=>aDinero(form[f.key])!==null)
 return <FormDrawer open={props.open} onOpenChange={props.onOpenChange} titulo="Configurar junta" descripcion="Parámetros de cobro y servicio de esta junta." etiquetaGuardar="Guardar configuración" valido={valido} onSubmit={async()=>{await api(`/juntas/${props.juntaId}/configuracion`,{method:"PUT",body:jsonBody({...form,costoReconexion:aDinero(form.costoReconexion)??form.costoReconexion,costoPegue:aDinero(form.costoPegue)??form.costoPegue,mesesSuspension:Number(form.mesesSuspension),diaVencimientoMes:Number(form.diaVencimientoMes)})});props.onSaved()}}>
  <Field><FieldLabel htmlFor="config-meses">Meses de mora para suspender *</FieldLabel><Input id="config-meses" inputMode="numeric" maxLength={5} value={form.mesesSuspension} onChange={e=>setForm({...form,mesesSuspension:soloDigitos(e.target.value)})}/>{!mesesOk&&<FieldDescription role="alert" className="text-destructive">{form.mesesSuspension===""?"Este dato es obligatorio.":"Escribe un número de meses entre 1 y 32767."}</FieldDescription>}</Field>
  <Field><FieldLabel htmlFor="config-dia">Día de vencimiento mensual (1-28) *</FieldLabel><Input id="config-dia" inputMode="numeric" maxLength={2} value={form.diaVencimientoMes} onChange={e=>setForm({...form,diaVencimientoMes:soloDigitos(e.target.value)})}/>{!diaOk&&<FieldDescription role="alert" className="text-destructive">{form.diaVencimientoMes===""?"Este dato es obligatorio.":"Escribe un día del 1 al 28."}</FieldDescription>}</Field>
  <Field><FieldLabel htmlFor="config-moneda">Moneda</FieldLabel><Input id="config-moneda" value="HNL" readOnly/></Field>
  {amounts.map(f=><Field key={f.key}><FieldLabel htmlFor={`config-${f.key}`}>{f.label} (L) *</FieldLabel><Input id={`config-${f.key}`} inputMode="decimal" maxLength={16} value={form[f.key]} onChange={e=>setForm({...form,[f.key]:soloDinero(e.target.value)})}/>{aDinero(form[f.key])===null&&<FieldDescription role="alert" className="text-destructive">{form[f.key]===""?"Este dato es obligatorio.":"Escribe un monto con hasta dos decimales, por ejemplo 150.00 (la coma solo separa miles)."}</FieldDescription>}</Field>)}
 </FormDrawer>
}
export function JuntaDrawer(props:Props){
 const auth=useAuth()
 const path=props.juntaId?`/juntas/${props.juntaId}`:null
 const data=useApiResource<ApiJunta|ApiConfiguracion>(path?`${path}${props.modo==="configuracion"?"/configuracion":""}`:null,auth.identityKey)
 if(path && (data.loading || data.error || !data.data))return <FormDrawer open={props.open} onOpenChange={props.onOpenChange} titulo={props.modo==="configuracion"?"Configurar junta":"Editar junta"} descripcion="Datos de la junta seleccionada." etiquetaGuardar="Guardar" valido={false} onSubmit={()=>{}}>{data.error?<><p role="alert" className="text-destructive">{data.error}</p><Button type="button" variant="outline" onClick={data.reload}>Reintentar</Button></>:<CargandoFormulario nombre="junta" campos={4} />}</FormDrawer>
 return props.modo==="configuracion"?<ConfiguracionJunta {...props} initial={data.data as ApiConfiguracion}/>:<DatosJunta {...props} initial={data.data as ApiJunta|null}/>
}
