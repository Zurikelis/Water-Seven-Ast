import {test,expect,type Page,type APIRequestContext} from '@playwright/test'
import {createRequire} from 'node:module'
import {buildApp} from '../../Backend/src/app'
import type {ApprovalMail} from '../../Backend/src/modules/registro/registro.service'
import {hashPassword} from '../../Backend/src/security/crypto'
import {SecurityRepository} from '../../Backend/src/security/repository'
import {SecurityService} from '../../Backend/src/security/service'
import {LocalSecurityPool} from '../../Backend/scripts/local-security-db'
import {initializeDevelopmentFixture,seedDevelopmentFixture} from '../../Backend/scripts/development-fixture'
import {demoPassword,irAAdministracion,aviso,reiniciarDatos} from './fixtures'
import {knownPermissions} from '../../Backend/src/security/policy'
const requireBackend=createRequire(new URL('../../Backend/package.json',import.meta.url))
const {PGlite}=requireBackend('@electric-sql/pglite') as typeof import('../../Backend/node_modules/@electric-sql/pglite/dist/index.js')
const {btree_gist}=requireBackend('@electric-sql/pglite/contrib/btree_gist') as typeof import('../../Backend/node_modules/@electric-sql/pglite/dist/contrib/btree_gist.js')
let db:InstanceType<typeof PGlite>,app:Awaited<ReturnType<typeof buildApp>>,service:SecurityService,apiBase:string,hash:string,delivered:ApprovalMail[],mailFails:boolean
const config={nodeEnv:'test' as const,host:'127.0.0.1',port:0,corsOrigins:['http://localhost:5184'],bodyLimit:1048576,exposeErrors:false}
const body=(n=1)=>({junta:{nombre:`Junta Registro ${n}`},solicitante:{primerNombre:'Ana',primerApellido:'Prueba',correo:`registro${n}@example.test`}})
// Cada prueba reconstruye la base y la API y usa varios inicios de sesión con hash Argon2: en el CI (más lento que un equipo local) el tiempo base de 45 s no alcanza y fallaba la fase de cierre.
test.describe.configure({timeout:120_000})
test.beforeAll(async()=>{
  db=new PGlite({extensions:{btree_gist}});await initializeDevelopmentFixture(db);hash=await hashPassword(await demoPassword())
  service=await SecurityService.create(new SecurityRepository(new LocalSecurityPool(db)),'testing-secret-with-at-least-thirty-two-bytes',{async sendReset(){}})
})
test.beforeEach(async({page})=>{
  await reiniciarDatos(db);await seedDevelopmentFixture(db,hash);delivered=[];mailFails=false
  const runtime={service,secureCookie:false,sameSite:'lax' as const,allowedOrigins:config.corsOrigins,rateLimitMax:1000}
  app=await buildApp(config,{security:runtime,registroMailer:{async sendApproval(message){if(mailFails)throw new Error('simulado');delivered.push(message)}}})
  apiBase=(await app.listen({host:'127.0.0.1',port:0})).replace('127.0.0.1','localhost')
  await page.route('http://localhost:3101/**',route=>route.continue({url:route.request().url().replace('http://localhost:3101',apiBase)}))
})
// close() espera a que terminen las conexiones keep-alive del navegador y de `request`; si alguna queda abierta, la fase de cierre se
// cuelga hasta agotar el tiempo de la prueba (ocurrió en el CI). Se fuerza el cierre de los sockets restantes.
test.afterEach(async()=>{if(!app)return;const cierre=app.close();app.server.closeAllConnections();await cierre})
test.afterAll(async()=>{await db?.close()})
async function signIn(page:Page,user='demo.root'){
  await page.goto('/login');await page.getByLabel('Usuario o correo').fill(user);await page.getByLabel('Contraseña',{exact:true}).fill(await demoPassword());await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();await page.getByRole('button',{name:'Entrar a Demo Junta A',exact:true}).click()
}
async function access(request:APIRequestContext,user='demo.root'){const result=await request.post(`${apiBase}/auth/login`,{data:{login:user,password:await demoPassword()}});expect(result.status()).toBe(200);return(await result.json()).accessToken as string}
async function submit(page:Page){
  await page.goto('/registro');await page.getByLabel('Nombre de la junta *',{exact:true}).fill('Junta Registro 1');await page.getByLabel('Primer nombre *',{exact:true}).fill('Ana');await page.getByLabel('Primer apellido *',{exact:true}).fill('Prueba');await page.getByLabel('Tu correo *',{exact:true}).fill('registro1@example.test')
}
test('solicitud pública conserva datos ante error y aprobación exige DNI, crea cuenta y cambio inicial',async({page,request})=>{
  await submit(page);await expect(page.getByLabel(/DNI/)).toHaveCount(0)
  await page.route('**/registro-juntas',route=>route.fulfill({status:413,contentType:'application/json',body:JSON.stringify({error:{code:'PAYLOAD_TOO_LARGE',message:'Solicitud demasiado grande'}})}))
  await page.getByRole('button',{name:'Enviar solicitud',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Solicitud demasiado grande');await expect(page.getByLabel('Primer nombre *',{exact:true})).toHaveValue('Ana')
  await page.unroute('**/registro-juntas');await page.getByRole('button',{name:'Enviar solicitud',exact:true}).click();await expect(page).toHaveURL(/\/registro\/enviada$/);await expect(page.getByRole('heading',{name:'¡Gracias! Recibimos tu solicitud',exact:true})).toBeVisible();await expect(page.getByText('registro1@example.test',{exact:true})).toBeVisible();await expect(page.getByRole('link',{name:'Ir al inicio',exact:true})).toHaveAttribute('href','/')
  await signIn(page);await irAAdministracion(page,'Solicitudes de registro');await page.getByRole('row').filter({hasText:'Junta Registro 1'}).click();await page.getByRole('button',{name:'Aprobar solicitud',exact:true}).click()
  const confirm=page.getByRole('button',{name:'Confirmar aprobación',exact:true});await expect(confirm).toBeDisabled();await page.getByLabel('DNI del administrador',{exact:true}).fill('123');await expect(confirm).toBeDisabled();await page.getByLabel('DNI del administrador',{exact:true}).fill('0801199900998');await confirm.click()
  await expect(aviso(page,'Junta aprobada')).toBeVisible();expect(delivered).toHaveLength(1)
  const mail=delivered[0]!,login=await request.post(`${apiBase}/auth/login`,{data:{login:mail.usuario,password:mail.passwordTemporal}});expect(login.status()).toBe(200)
  const session=await login.json();expect(session.user.mustChangePassword).toBe(true);expect(session.user.dni).toBe('0801-••••-•••••');expect(session.juntas[0].permissions).toHaveLength(knownPermissions.length)
  const changed=await request.post(`${apiBase}/auth/change-password`,{headers:{Authorization:`Bearer ${session.accessToken}`},data:{currentPassword:mail.passwordTemporal,newPassword:'Nueva.Registro.2026!'}});expect(changed.status()).toBe(200)
  const fresh=await request.post(`${apiBase}/auth/login`,{data:{login:mail.usuario,password:'Nueva.Registro.2026!'}});expect((await fresh.json()).user.mustChangePassword).toBe(false)
})
test('rechazo con motivo, correo fallido mantiene aprobación y no ofrece repetirla',async({page,request})=>{
  for(const n of [1,2])expect((await request.post(`${apiBase}/registro-juntas`,{data:body(n)})).status()).toBe(202)
  await signIn(page);await page.goto('/solicitudes-registro');await page.getByRole('row').filter({hasText:'Junta Registro 1'}).click();await page.getByRole('button',{name:'Rechazar solicitud',exact:true}).click();await page.getByLabel('Motivo del rechazo').fill('Datos incompletos');await page.getByRole('button',{name:'Confirmar rechazo',exact:true}).click();await expect(aviso(page,'Solicitud rechazada')).toBeVisible()
  mailFails=true;await page.getByRole('row').filter({hasText:'Junta Registro 2'}).click();await page.getByRole('button',{name:'Aprobar solicitud',exact:true}).click();await page.getByLabel('DNI del administrador').fill('0801199900997');await page.getByRole('button',{name:'Confirmar aprobación',exact:true}).click();await expect(aviso(page,'Correo pendiente')).toBeVisible()
  await page.getByRole('row').filter({hasText:'Junta Registro 2'}).click();await expect(page.getByRole('dialog').getByText('Aprobada',{exact:true}).first()).toBeVisible();await expect(page.getByRole('button',{name:'Aprobar solicitud',exact:true})).toHaveCount(0)
})
test('contador de pendientes en el selector y el menú, y aviso en vivo al llegar una solicitud',async({page,request})=>{
  expect((await request.post(`${apiBase}/registro-juntas`,{data:body(1)})).status()).toBe(202)
  await signIn(page)
  await expect(page.getByRole('button',{name:'Cambiar de junta',exact:true})).toHaveAccessibleDescription('1 solicitud de registro pendiente')
  expect((await request.post(`${apiBase}/registro-juntas`,{data:body(2)})).status()).toBe(202)
  // La consulta es cada 30 s; al volver a la pestaña se consulta de inmediato (se simula ese evento para no esperar).
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await expect(aviso(page,'Nueva solicitud de registro')).toBeVisible()
  await expect(page.getByRole('button',{name:'Cambiar de junta',exact:true})).toHaveAccessibleDescription('2 solicitudes de registro pendientes')
  await irAAdministracion(page,'Solicitudes de registro')
  await expect(page.getByRole('link',{name:'Solicitudes de registro',exact:true})).toHaveAccessibleDescription('2 solicitudes pendientes')
  await page.getByRole('row').filter({hasText:'Junta Registro 1'}).click();await page.getByRole('button',{name:'Rechazar solicitud',exact:true}).click();await page.getByLabel('Motivo del rechazo').fill('Datos incompletos');await page.getByRole('button',{name:'Confirmar rechazo',exact:true}).click();await expect(aviso(page,'Solicitud rechazada')).toBeVisible()
  await expect(page.getByRole('link',{name:'Solicitudes de registro',exact:true})).toHaveAccessibleDescription('1 solicitud pendiente')
})
test('duplicados genéricos, cuarta petición 429 y no superadmin sin acceso',async({page,request})=>{
  const responses=[];for(let i=0;i<4;i++)responses.push(await request.post(`${apiBase}/registro-juntas`,{data:body()}))
  expect(responses.map(r=>r.status())).toEqual([202,202,202,429]);expect(await responses[0]!.text()).toBe(await responses[1]!.text())
  const token=await access(request,'demo.admin_a');expect((await request.get(`${apiBase}/solicitudes-registro`,{headers:{Authorization:`Bearer ${token}`}})).status()).toBe(403)
  await signIn(page,'demo.admin_a');await expect(page.getByRole('link',{name:'Solicitudes de registro',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Cambiar de junta',exact:true})).toBeVisible();await page.goto('/solicitudes-registro');await expect(page.getByRole('alert')).toContainText('Solo el superadministrador')
})
test('si el servidor no publica el módulo, se muestra no disponible y enlace a iniciar sesión',async({page})=>{
  await page.route('**/registro-juntas/disponibilidad',route=>route.fulfill({status:404,contentType:'application/json',body:JSON.stringify({error:{code:'NOT_FOUND',message:'Ruta no encontrada: GET /registro-juntas/disponibilidad'}})}))
  await page.goto('/registro');await expect(page.getByRole('status')).toHaveText('El registro de nuevas juntas no está disponible por ahora');await expect(page.getByRole('link',{name:'Iniciar sesión',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Enviar solicitud',exact:true})).toHaveCount(0)
})
test('registro público con teclado y ocho vistas',async({page},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await submit(page);await page.getByLabel('Nombre de la junta *',{exact:true}).focus();await page.keyboard.press('Tab');await expect(page.getByLabel('Dirección de la junta (opcional)',{exact:true})).toBeFocused()
  for(const theme of ['light','dark'])for(const width of [375,768,1024,1440]){await page.setViewportSize({width,height:900});await page.evaluate(t=>document.documentElement.classList.toggle('dark',t==='dark'),theme);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:testInfo.outputPath(`registro-${theme}-${width}.png`),animations:'disabled'})}
})
// Segunda mitad de la prueba anterior, separada para que cada recorrido quepa en el tiempo del CI (Argon2 + 8 vistas).
test('revisión del superadmin con DNI obligatorio y ocho vistas',async({page,request},testInfo)=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  expect((await request.post(`${apiBase}/registro-juntas`,{data:body()})).status()).toBe(202);await page.setViewportSize({width:1440,height:900});await signIn(page);await page.goto('/solicitudes-registro');await page.getByRole('row').filter({hasText:'Junta Registro 1'}).click();await page.getByRole('button',{name:'Aprobar solicitud',exact:true}).click()
  for(const theme of ['light','dark'])for(const width of [375,768,1024,1440]){await page.setViewportSize({width,height:900});await page.evaluate(t=>document.documentElement.classList.toggle('dark',t==='dark'),theme);await expect(page.getByLabel('DNI del administrador')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:testInfo.outputPath(`revision-${theme}-${width}.png`),animations:'disabled'})}
})
