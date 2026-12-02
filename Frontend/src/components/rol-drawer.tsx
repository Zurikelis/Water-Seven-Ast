import { useConfirmarDescarte } from "@/components/descartar-cambios"
﻿import { useState } from "react"
import { useAuth } from "@/components/auth-provider"
import { useRoles } from "@/components/roles-provider"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Switch } from "@/components/ui/switch"
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldSet, FieldLegend } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { api, jsonBody, type ApiRole } from "@/lib/api"

function RoleForm({ role, juntaId, onSaved, onCancel }: { role: ApiRole | null; juntaId: number; onSaved: () => void; onCancel: () => void }) {
  const auth=useAuth(),store=useRoles()
  const [id,setId]=useState(role?.id)
  const [name,setName]=useState(role?.name ?? "")
  const [description,setDescription]=useState(role?.description ?? "")
  const [permissions,setPermissions]=useState(role?.permissions ?? [])
  const [active,setActive]=useState(role?.active ?? true)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState<string|null>(null)
  const own=auth.session?.juntas.find(j=>j.id===juntaId)?.roles.some(r=>r.id===role?.id)
  const ownIds=auth.session?.juntas.find(j=>j.id===juntaId)?.roles.map(r=>r.id) ?? []
  const manager=auth.session?.user.superadmin || store.allowedRoles.some(r=>r.code===`admin_j${juntaId}`&&ownIds.includes(r.id))
  const protectedRole=role?.code==="superadmin" || Boolean(own) || !manager
  const unavailable=store.permissions.length===0
  const canEdit=!protectedRole && auth.can(id ? "roles.editar" : "roles.crear")
  const canAssign=!protectedRole && auth.can("roles.permisos")
  const modules=[...new Set(store.permissions.map(p=>p.code.split(".")[0]!))]
  return <form className="flex min-h-0 flex-1 flex-col" onSubmit={async event=>{
    event.preventDefault();if(busy||protectedRole||unavailable)return;setBusy(true);setError(null)
    try{
      let target=id
      if(canEdit){
        const result=await api<{id:number}>(target?`/roles/${target}`:"/roles",{method:target?"PUT":"POST",body:jsonBody({juntaId,name,description:description||null})})
        target=result.id;setId(target)
      }
      if(!target) return
      if(canAssign) await api(`/roles/${target}/permisos`,{method:"PUT",body:jsonBody({permisos:permissions})})
      if(canEdit && active!==(role?.active ?? true)) await api(`/roles/${target}/estado`,{method:"PATCH",body:jsonBody({active})})
      onSaved()
    }catch(reason){setError((reason as Error).message)}finally{setBusy(false)}
  }}><div className="flex-1 overflow-y-auto px-4 pb-4"><FieldGroup>
    {protectedRole&&<FieldDescription>Este rol es de solo lectura: es superadmin o está asignado a tu cuenta.</FieldDescription>}
    {unavailable&&<FieldDescription role="status">La edición de permisos no está disponible: catálogo vacío.</FieldDescription>}
    <Field><FieldLabel htmlFor="role-name">Nombre del rol</FieldLabel><Input id="role-name" required maxLength={60} value={name} disabled={busy||!canEdit} onChange={e=>setName(e.target.value)} /></Field>
    <Field><FieldLabel htmlFor="role-description">Descripción</FieldLabel><Textarea id="role-description" maxLength={200} value={description} disabled={busy||!canEdit} onChange={e=>setDescription(e.target.value)} /></Field>
    <Field orientation="horizontal"><FieldLabel htmlFor="role-active">Rol activo</FieldLabel><Switch id="role-active" checked={active} disabled={busy||!canEdit} onCheckedChange={setActive}/></Field>
    <FieldDescription>Solo puedes otorgar permisos que posees. Los usuarios con este rol deberán iniciar sesión de nuevo.</FieldDescription>
    {modules.map(module=><FieldSet key={module}><FieldLegend>{module}</FieldLegend>{store.permissions.filter(p=>p.code.startsWith(`${module}.`)).map(permission=>{
      const checked=permissions.includes(permission.code),owned=auth.can(permission.code)
      return <Field key={permission.id} orientation="horizontal"><Checkbox id={`permission-${permission.id}`} checked={checked} disabled={busy||!canAssign||(!owned&&!checked)} onCheckedChange={value=>setPermissions(previous=>value===true?[...previous,permission.code]:previous.filter(p=>p!==permission.code))}/><FieldLabel htmlFor={`permission-${permission.id}`}>{permission.code}{!owned&&" (no posees este permiso)"}</FieldLabel></Field>
    })}</FieldSet>)}
    {error&&<FieldDescription role="alert" className="text-destructive">{error}</FieldDescription>}
  </FieldGroup></div><DrawerFooter className="flex-row justify-between border-t"><Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancelar</Button><Button type="submit" disabled={busy||protectedRole||unavailable||(!canEdit&&!canAssign)||!name.trim()}>{busy?"Guardando…":"Guardar rol"}</Button></DrawerFooter></form>
}
export function RolDrawer({open,onOpenChange,rol,juntaId,onSaved}:{open:boolean;onOpenChange:(open:boolean)=>void;rol:ApiRole|null;juntaId:number;onSaved:()=>void}){
 const descarte=useConfirmarDescarte(onOpenChange)
 return <Drawer open={open} onOpenChange={descarte.onOpenChange} direction="right">{descarte.dialogo}<DrawerContent {...descarte.propsContenido} className="data-[vaul-drawer-direction=right]:w-full data-[vaul-drawer-direction=right]:sm:max-w-lg"><DrawerHeader><DrawerTitle>{rol?"Editar rol":"Nuevo rol"}</DrawerTitle><DrawerDescription>Roles y permisos de la junta seleccionada.</DrawerDescription></DrawerHeader><RoleForm key={rol?.id??"new"} role={rol} juntaId={juntaId} onSaved={()=>{onSaved();onOpenChange(false)}} onCancel={()=>descarte.onOpenChange(false)} /></DrawerContent></Drawer>
}
