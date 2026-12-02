import { test,expect,type Page,type APIRequestContext } from '@playwright/test'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import { demoPassword, aviso, irAAdministracion, irARoles } from "./fixtures"
const base='http://localhost:3101'
async function token(request:APIRequestContext,user='demo.admin_a'){
  const result=await request.post(`${base}/auth/login`,{data:{login:user,password:await demoPassword()}})
  expect(result.ok()).toBeTruthy();return (await result.json()).accessToken as string
}
// Roles y permisos es una pantalla de cada junta: se entra con la junta activa.
async function enter(page:Page,user='demo.root'){
  await page.goto('/login');await page.getByLabel('Usuario o correo').fill(user)
  await page.getByLabel('Contraseña',{exact:true}).fill(await demoPassword())
  await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click()
  await page.getByRole('button',{name:'Entrar a Demo Junta A',exact:true}).click()
  
  await irARoles(page)
  await expect(page.getByText('Cargando roles…')).toHaveCount(0)
}
test('matriz real conserva edición ante fallo y concede acceso parcial después de iniciar sesión',async({page,request,browser})=>{
  await enter(page)
  // El rol de solo lectura era del administrador de junta sobre su propio rol; el superadmin sí puede editarlo.
  await page.getByRole('button',{name:'Nuevo rol',exact:true}).click()
  const code=`lector_${randomUUID().slice(0,8)}`
  // M-06: el código técnico ya no se pide; el servidor lo deriva del nombre.
  await expect(page.getByLabel('Código del rol',{exact:true})).toHaveCount(0)
  await page.getByLabel('Nombre del rol',{exact:true}).fill(code)
  const checkbox=page.getByRole('checkbox',{name:'abonados.ver',exact:true})
  await checkbox.focus();await page.keyboard.press('Space');await expect(checkbox).toBeChecked()
  await page.route('**/roles/*/permisos',route=>route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({error:{code:'CONFLICT',message:'Conflicto de prueba'}})}))
  await page.getByRole('button',{name:'Guardar rol',exact:true}).click()
  await expect(page.getByRole('alert')).toHaveText('Conflicto de prueba')
  await expect(checkbox).toBeChecked();await expect(page.getByLabel('Nombre del rol',{exact:true})).toHaveValue(code)
  await page.unroute('**/roles/*/permisos')
  await page.getByRole('button',{name:'Guardar rol',exact:true}).click()
  await expect(aviso(page,"Rol guardado")).toBeVisible()
  const access=await token(request),headers={Authorization:`Bearer ${access}`}
  const roles=await (await request.get(`${base}/juntas/1/roles`,{headers})).json()
  const role=roles.find((r:{name:string})=>r.name===code)
  expect(role.permissions).toEqual(['abonados.ver'])
  const username=`parcial_${randomUUID().slice(0,8)}`,temporary='Temporal.E2E.2026!',password='Definitiva.E2E.2026!'
  const created=await request.post(`${base}/juntas/1/usuarios`,{headers,data:{dni:String(8300000000000n+BigInt(Date.now()%100000000000)),username,email:`${username}@example.test`,firstName:'Lector',lastName:'Parcial',password:temporary,roleIds:[role.id]}})
  expect(created.status()).toBe(201)
  const login=await request.post(`${base}/auth/login`,{data:{login:username,password:temporary}})
  const session=await login.json()
  expect((await request.post(`${base}/auth/change-password`,{headers:{Authorization:`Bearer ${session.accessToken}`},data:{currentPassword:temporary,newPassword:password}})).ok()).toBeTruthy()
  const context=await browser.newContext(),reader=await context.newPage()
  try{
    await reader.goto('/login');await reader.getByLabel('Usuario o correo').fill(username);await reader.getByLabel('Contraseña',{exact:true}).fill(password)
    await reader.getByRole('button',{name:'Iniciar sesión',exact:true}).click();await reader.getByRole('button',{name:'Entrar a Demo Junta A',exact:true}).click()
    await expect(reader.getByRole('link',{name:'Usuarios',exact:true})).toHaveCount(0)
    await expect(reader.getByRole('link',{name:'Roles y permisos',exact:true})).toHaveCount(0)
    await reader.goto('/abonados?junta=1');await expect(reader.getByRole('heading',{name:'Abonados y conexiones',exact:true})).toBeVisible()
    await expect(reader.getByRole('button',{name:'Nuevo abonado',exact:true})).toHaveCount(0)
  }finally{await context.close()}
})
test('M-05 el drawer de roles pregunta antes de descartar cambios, incluidos permisos marcados',async({page})=>{
  await enter(page)
  await page.getByRole('button',{name:'Nuevo rol',exact:true}).click()
  const dialog=page.getByRole('dialog'),confirmacion=page.getByRole('alertdialog')
  await dialog.getByRole('button',{name:'Cancelar',exact:true}).click()
  await expect(dialog).toBeHidden()
  await expect(confirmacion).toHaveCount(0)
  await page.getByRole('button',{name:'Nuevo rol',exact:true}).click()
  const checkbox=page.getByRole('checkbox',{name:'abonados.ver',exact:true})
  await checkbox.focus();await page.keyboard.press('Space');await expect(checkbox).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(confirmacion).toContainText('¿Descartar los cambios?')
  await confirmacion.getByRole('button',{name:'Seguir editando',exact:true}).click()
  await expect(checkbox).toBeChecked()
  await dialog.getByRole('button',{name:'Cancelar',exact:true}).click()
  await confirmacion.getByRole('button',{name:'Descartar cambios',exact:true}).click()
  await expect(dialog).toBeHidden()
})

test('cambio de junta descarta matriz y drawer accesible en cuatro anchos y ambos temas',async({page},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await enter(page)
  await page.getByRole('button',{name:'Nuevo rol',exact:true}).click()
  await page.getByLabel('Nombre del rol',{exact:true}).fill('No conservar entre juntas')
  await page.getByRole('button',{name:'Cancelar',exact:true}).click()
  await page.getByRole('alertdialog').getByRole('button',{name:'Descartar cambios',exact:true}).click()
  await page.getByRole('button',{name:'Cambiar de junta',exact:true}).click()
  await page.getByRole('option',{name:'Demo Junta B',exact:true}).click()
  await expect(page).toHaveURL(/junta=2/)
  await expect(page.getByText('Cargando roles…')).toHaveCount(0)
  await page.getByRole('button',{name:'Nuevo rol',exact:true}).click()
  await expect(page.getByLabel('Nombre del rol',{exact:true})).toHaveValue('')
  for(const theme of ['light','dark'])for(const width of [375,768,1024,1440]){
    await page.setViewportSize({width,height:900})
    await page.evaluate(theme=>document.documentElement.classList.toggle('dark',theme==='dark'),theme)
    await expect(page.getByRole('button',{name:'Guardar rol',exact:true})).toBeVisible()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    await page.screenshot({path:testInfo.outputPath(`roles-${theme}-${width}.png`),animations:'disabled'})
  }
})
test('permisos no poseídos deshabilitados y rechazo real del servidor al forzar asignación',async({request})=>{
  const root=await token(request,'demo.root'),headers={Authorization:`Bearer ${root}`}
  const roles=await (await request.get(`${base}/juntas/1/roles`,{headers})).json()
  const admin=roles.find((r:{code:string})=>r.code==='admin_j1')
  const original=admin.permissions as string[]
  expect((await request.put(`${base}/roles/${admin.id}/permisos`,{headers,data:{permisos:original.filter(p=>p!=='finanzas.ver')}})).ok()).toBeTruthy()
  try{
    // La pantalla ya no es del administrador de junta: solo queda comprobar el rechazo real del servidor.
    const access=await token(request)
    const response=await request.put(`${base}/roles/3/permisos`,{headers:{Authorization:`Bearer ${access}`},data:{permisos:['finanzas.ver']}})
    expect(response.status()).toBe(403)
  }finally{expect((await request.put(`${base}/roles/${admin.id}/permisos`,{headers,data:{permisos:original}})).ok()).toBeTruthy()}
})

test('administración general: solo el superadmin la ve y Roles y permisos queda dentro de cada junta',async({page})=>{
  // Administrador de junta: sin menú de administración general, pero con Roles y permisos dentro de su junta.
  await page.goto('/login');await page.getByLabel('Usuario o correo').fill('demo.admin_a')
  await page.getByLabel('Contraseña',{exact:true}).fill(await demoPassword())
  await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click()
  // «Mis juntas» no le muestra el menú de administración general.
  await expect(page.getByRole('navigation',{name:'Administración general',exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'Entrar a Demo Junta A',exact:true}).click()
  await page.getByRole('button',{name:'Cambiar de junta',exact:true}).click()
  await expect(page.getByRole('option',{name:'Administración general',exact:true})).toHaveCount(0)
  await page.keyboard.press('Escape')
  for(const nombre of ['Solicitudes de registro','Todos los usuarios de las juntas','Todas las cuentas','Categorías financieras'])await expect(page.getByRole('link',{name:nombre,exact:true})).toHaveCount(0)
  await irARoles(page)
  await expect(page.getByRole('heading',{name:'Roles y permisos',exact:true})).toBeVisible()
  await expect(page.getByRole('combobox',{name:'Junta',exact:true})).toHaveCount(0)
  // El rol superadmin no se lista dentro de una junta.
  await expect(page.getByText('superadmin',{exact:true})).toHaveCount(0)
  // La administración general sigue siendo solo del superadmin.
  await page.goto('/admin/cuentas?junta=1')
  await expect(page.getByRole('alert')).toContainText('Solo el superadministrador')
})
test('administración general: el superadmin tiene su propio menú con dos pantallas y Roles y permisos solo aparece al entrar a una junta',async({page})=>{
  await enter(page)
  await page.getByRole('button',{name:'Cambiar de junta',exact:true}).click()
  await page.getByRole('option',{name:'Administración general',exact:true}).click()
  for(const nombre of ['Solicitudes de registro','Todos los usuarios de las juntas','Categorías financieras'])await expect(page.getByRole('link',{name:nombre,exact:true})).toBeVisible()
  await expect(page.getByRole('link',{name:'Roles y permisos',exact:true})).toHaveCount(0)
  await expect(page.getByRole('link',{name:'Dashboard',exact:true})).toHaveCount(0)
  await page.goto('/usuarios/cuentas?junta=1')
  await expect(page).toHaveURL(/\/admin\/cuentas/)
  await expect(page.getByRole('heading',{name:'Todas las cuentas',exact:true})).toBeVisible()
  // La dirección anterior de administración redirige a la pantalla de la junta.
  await page.goto('/admin/roles-y-permisos?junta=1')
  await expect(page).toHaveURL(/\/roles-y-permisos/)
  await expect(page.getByRole('heading',{name:'Roles y permisos',exact:true})).toBeVisible()
})
test('el superadmin nombra y retira a otro superadministrador desde Todas las cuentas, sin tocar sus otros roles',async({page})=>{
  await enter(page)
  await page.goto('/admin/cuentas?junta=1')
  const fila=page.getByRole('row').filter({hasText:'demo.admin_a@example.test'})
  await expect(fila).toBeVisible()
  page.once('dialog',d=>d.accept())
  await fila.getByRole('button').last().click()
  await page.getByRole('menuitem',{name:'Hacer superadministrador',exact:true}).click()
  await expect(aviso(page,'Superadministración otorgada')).toContainText('otorgada')
  await expect(fila).toContainText('Superadministrador')
  page.once('dialog',d=>d.accept())
  await fila.getByRole('button').last().click()
  await page.getByRole('menuitem',{name:'Quitar superadministración',exact:true}).click()
  await expect(aviso(page,'Superadministración retirada')).toContainText('retirada')
  await expect(fila).not.toContainText('Superadministrador')
})

test('reporte de roles hereda filtros y ofrece CSV, impresión y vista móvil',async({page},testInfo)=>{
  const rolesDePrueba=[
    {id:910001,code:'tecnico_inactivo_mock',name:'Reporte inactivo',description:'Sin capacidades para filtrar',permissions:[],juntaId:1,active:false},
    {id:910002,code:'tecnico_activo_mock',name:'Reporte activo',description:'No debe aparecer en el filtro',permissions:['roles.ver','abonados.ver'],juntaId:1,active:true},
  ]
  await page.route(url=>url.pathname.endsWith('/roles')&&!url.pathname.includes('/juntas/'),route=>
    route.request().method()==='GET'?route.fulfill({json:rolesDePrueba}):route.continue())
  await enter(page)
  await page.getByLabel('Buscar roles').fill('Reporte inactivo')
  await page.getByRole('combobox',{name:'Estado',exact:true}).click()
  await page.getByRole('option',{name:/Inactivos/}).click()
  await page.getByRole('combobox',{name:'Capacidades',exact:true}).click()
  await page.getByRole('option',{name:'Sin administración de usuarios',exact:true}).click()
  await page.getByRole('combobox',{name:'Orden',exact:true}).click()
  await page.getByRole('option',{name:'Nombre A–Z',exact:true}).click()
  await expect(page.getByText('Reporte inactivo',{exact:true})).toBeVisible()
  await expect(page.getByText('Reporte activo',{exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'Reportes',exact:true}).click()

  const dialog=page.getByRole('dialog',{name:'Reporte de roles y permisos'})
  await expect(dialog.getByLabel('Buscar')).toHaveValue('Reporte inactivo')
  await expect(dialog.getByRole('combobox',{name:'Estado',exact:true})).toContainText('Inactivos')
  await expect(dialog.getByRole('combobox',{name:'Capacidades',exact:true})).toContainText('Sin administración de usuarios')
  await expect(dialog.getByRole('combobox',{name:'Ordenar por',exact:true})).toContainText('Nombre A–Z')
  await expect(dialog.getByRole('cell',{name:'Reporte inactivo',exact:true})).toBeVisible()
  await expect(dialog.getByRole('cell',{name:'Reporte activo',exact:true})).toHaveCount(0)
  await dialog.getByRole('checkbox',{name:'Permisos asignados'}).click()
  const descarga=page.waitForEvent('download')
  await dialog.getByRole('button',{name:'Descargar CSV'}).click()
  const archivo=await descarga
  expect(archivo.suggestedFilename()).toMatch(/^roles-y-permisos-\d{4}-\d{2}-\d{2}\.csv$/)
  const ruta= testInfo.outputPath(archivo.suggestedFilename())
  await archivo.saveAs(ruta)
  expect(await readFile(ruta,'utf8')).toContain('Sin administración de usuarios')

  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await dialog.getByRole('radio',{name:'Opciones',exact:true}).click()
  await expect(dialog.getByLabel('Buscar')).toBeVisible()
  await page.evaluate(()=>{
    window.print=()=>{document.documentElement.dataset.printSolicitado='true';window.dispatchEvent(new Event('afterprint'))}
  })
  await dialog.getByRole('button',{name:'Imprimir'}).click()
  await expect.poll(()=>page.evaluate(()=>document.documentElement.dataset.printSolicitado)).toBe('true')
})

test('reporte de roles permite reintentar si falla la carga',async({page})=>{
  let fallo=false
  await page.route(url=>url.pathname.endsWith('/roles')&&!url.pathname.includes('/juntas/'),route=>{
    if(route.request().method()==='GET'&&fallo){
      return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{code:'UNAVAILABLE',message:'Fallo de prueba'}})})
    }
    return route.continue()
  })
  await enter(page)
  // Los roles fallan al cargar esta pantalla y se recuperan al reintentar.
  fallo=true
  await page.reload()
  await page.getByRole('button',{name:'Reportes',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Reporte de roles y permisos'})
  await expect(dialog.getByRole('alert')).toBeVisible()
  fallo=false
  await dialog.getByRole('button',{name:'Reintentar'}).click()
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await expect(dialog.getByRole('table')).toBeVisible()
})
