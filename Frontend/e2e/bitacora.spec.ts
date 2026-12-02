import { test, expect, type Page } from '@playwright/test'
import { demoPassword } from './fixtures'
async function entrar(page: Page, user = 'demo.admin_a') {
  await page.goto('/login')
  await page.getByLabel('Usuario o correo').fill(user)
  await page.getByLabel('Contraseña', { exact: true }).fill(await demoPassword())
  await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click()
  await page.getByRole('button', { name: 'Entrar a Demo Junta A', exact: true }).click()
  await page.goto('/bitacora?junta=1')
}

test('T2: filtro por módulo, detalle con teclado y error recuperable', async ({ page }) => {
  await entrar(page)
  await expect(page.getByRole('button', { name: 'Ver detalle del registro' }).first()).toBeVisible()
  await page.screenshot({ path: 'test-results/t2-bitacora-escritorio.png', fullPage: true })
  // Al elegir un módulo se filtra solo, sin botón de «Filtrar».
  const respuesta = page.waitForResponse(r => r.url().includes('/bitacora?') && r.url().includes('modulo=security'))
  await page.getByRole('combobox', { name: 'Módulo de bitácora' }).click()
  await page.getByRole('option', { name: 'Seguridad', exact: true }).click()
  expect((await respuesta).ok()).toBe(true)
  await page.getByRole('button', { name: 'Ver detalle del registro' }).first().focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click()
  await page.route('**/bitacora?*', route => route.fulfill({ status: 500, json: { error: { code: 'INTERNAL_ERROR', message: 'Bitácora no disponible' } } }))
  await page.getByRole('combobox', { name: 'Módulo de bitácora' }).click()
  await page.getByRole('option', { name: 'Todos los módulos', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Bitácora no disponible')
  await page.unroute('**/bitacora?*')
  await page.getByRole('button', { name: 'Reintentar bitácora', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Ver detalle del registro' }).first()).toBeVisible()
})

test('T2: los filtros caben en una sola fila, con la búsqueda primero y las fechas al final', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await entrar(page)
  const banda = page.getByRole('search', { name: 'Filtrar bitácora' })
  const controles = [
    banda.getByLabel('Buscar persona por nombre o correo'),
    banda.getByRole('combobox', { name: 'Módulo de bitácora' }),
    banda.getByRole('combobox', { name: 'Acción de bitácora' }),
    banda.getByRole('button', { name: /^Fechas/ }),
  ]
  const cajas = await Promise.all(controles.map(async c => (await c.boundingBox())!))
  expect(Math.max(...cajas.map(c => Math.round(c.y))) - Math.min(...cajas.map(c => Math.round(c.y)))).toBeLessThan(12)
  // Orden de izquierda a derecha: búsqueda, módulo, acción y fechas.
  for (let i = 1; i < cajas.length; i++) expect(cajas[i]!.x).toBeGreaterThan(cajas[i - 1]!.x)
  // La búsqueda es el control más ancho.
  expect(cajas[0]!.width).toBeGreaterThan(cajas[1]!.width * 1.5)
  // Sin filtros no hay botón de «Filtrar» (se filtra solo) y el espacio de «Limpiar» está vacío.
  await expect(banda.getByRole('button', { name: 'Filtrar', exact: true })).toHaveCount(0)
  await expect(banda.getByRole('button', { name: 'Limpiar', exact: true })).toHaveCount(0)
  // Al elegir un filtro aparece «Limpiar» al final de la misma fila.
  await banda.getByRole('combobox', { name: 'Módulo de bitácora' }).click()
  await page.getByRole('option', { name: 'Seguridad', exact: true }).click()
  const limpiar = await banda.getByRole('button', { name: 'Limpiar', exact: true }).boundingBox()
  // La búsqueda cede espacio al aparecer «Limpiar»: se compara con las fechas en su posición nueva.
  const fechas = await banda.getByRole('button', { name: /^Fechas/ }).boundingBox()
  expect(limpiar!.x).toBeGreaterThan(fechas!.x)
  expect(Math.abs(Math.round(limpiar!.y) - Math.round(fechas!.y))).toBeLessThan(12)
  await page.screenshot({ path: 'test-results/t2-bitacora-limpiar.png' })
  await banda.getByRole('button', { name: 'Limpiar', exact: true }).click()
  await expect(banda.getByRole('button', { name: 'Limpiar', exact: true })).toHaveCount(0)
  // Ya no hay filtros de tabla ni de registro.
  await expect(page.getByRole('combobox', { name: 'Tabla de bitácora' })).toHaveCount(0)
  await expect(page.getByLabel('Registro (ID)')).toHaveCount(0)
  await expect(banda.getByRole('button', { name: /Más filtros/ })).toHaveCount(0)
  // Capturas de los dos desplegables para revisarlos a ojo.
  await banda.getByRole('button', { name: /^Fechas/ }).click()
  await page.screenshot({ path: 'test-results/t2-bitacora-fechas.png' })
  await page.keyboard.press('Escape')
  await banda.getByRole('combobox', { name: 'Acción de bitácora' }).click()
  await page.screenshot({ path: 'test-results/t2-bitacora-acciones.png' })
  await page.keyboard.press('Escape')
})

test('T2: filtra por persona y por tipo de acción con el servidor y colorea la acción', async ({ page }) => {
  await entrar(page)
  await expect(page.getByRole('button', { name: 'Ver detalle del registro' }).first()).toBeVisible()
  // La búsqueda se aplica sola al dejar de escribir (sin pulsar nada).
  const persona = page.waitForResponse(r => r.url().includes('/bitacora?') && r.url().includes('persona=admin_a'))
  await page.getByLabel('Buscar persona por nombre o correo').fill('admin_a')
  const eventosPersona = await (await persona).json() as { usuarioId: number }[]
  expect(eventosPersona.length).toBeGreaterThan(0)
  expect(new Set(eventosPersona.map(e => e.usuarioId)).size).toBe(1)

  // Elegir una acción suma al filtro de persona: se aplican los dos a la vez.
  const sesion = page.waitForResponse(r => r.url().includes('/bitacora?') && r.url().includes('categoria=sesion') && r.url().includes('persona=admin_a'))
  await page.getByRole('combobox', { name: 'Acción de bitácora' }).click()
  await page.getByRole('option', { name: 'Sesión (todas)', exact: true }).click()
  const eventosSesion = await (await sesion).json() as { categoria: string }[]
  expect(eventosSesion.length).toBeGreaterThan(0)
  expect(eventosSesion.every(e => e.categoria === 'sesion')).toBe(true)
  await expect(page.locator('[data-categoria="sesion"]').first()).toBeVisible()
  await expect(page.locator('[data-categoria]:not([data-categoria="sesion"])')).toHaveCount(0)

  // Enter aplica la búsqueda sin esperar.
  const otra = page.waitForResponse(r => r.url().includes('/bitacora?') && r.url().includes('persona=nadie'))
  await page.getByLabel('Buscar persona por nombre o correo').fill('nadie')
  await page.getByLabel('Buscar persona por nombre o correo').press('Enter')
  await otra

  await page.getByRole('button', { name: 'Limpiar', exact: true }).click()
  await expect(page.getByLabel('Buscar persona por nombre o correo')).toHaveValue('')
  await expect(page.getByRole('combobox', { name: 'Acción de bitácora' })).toHaveText('Todas las acciones')
})

test('T2: muestra persona con correo, rol con «+N», junta por nombre y el antes y el después', async ({ page }) => {
  await page.route('**/juntas/*/bitacora?*', route => route.fulfill({ json: [{
    id: '900', juntaId: 1, usuarioId: 2, accion: 'CREAR_TARIFA', tabla: 'tarifas', registroId: '12', fecha: '2026-11-19 10:00:00-06', ipOrigen: null,
    modulo: 'catalogos', categoria: 'creacion',
    detalle: { fields: ['montoMensual'], cambios: [{ campo: 'montoMensual', antes: '110.00', despues: '150.00' }] },
    usuario: { nombre: 'Ana Pérez', correo: 'ana@example.test', roles: ['Administrador', 'Secretario', 'Tesorero'] }, junta: { nombre: 'Junta de prueba' },
  }, {
    id: '901', juntaId: 1, usuarioId: null, accion: 'GENERAR_MENSUALIDADES', tabla: 'cargos', registroId: null, fecha: '2026-11-19 09:00:00-06', ipOrigen: null,
    modulo: 'cobros', categoria: 'creacion', detalle: {}, usuario: null, junta: { nombre: 'Junta de prueba' },
  }] }))
  await entrar(page)
  const fila = page.getByRole('row').filter({ hasText: 'Ana Pérez' })
  await expect(fila).toContainText('ana@example.test')
  // La junta no ocupa lugar en la fila: se ve al pasar el cursor por el módulo.
  await expect(fila).not.toContainText('Junta de prueba')
  await expect(fila).toContainText('Catálogos')
  await fila.getByText('Catálogos', { exact: true }).hover()
  await expect(page.getByRole('tooltip').getByText('Junta: Junta de prueba')).toBeVisible()
  await page.mouse.move(0, 0)
  await expect(fila.locator('[data-categoria="creacion"]')).toHaveText('Tarifa creada')
  await expect(fila).toContainText(/se modificó monto mensual, antes .*110\.00 y ahora .*150\.00/)
  const roles = fila.getByText('Administrador +2')
  await expect(roles).toBeVisible()
  await roles.focus()
  await expect(page.getByRole('tooltip').getByText('Tesorero')).toBeVisible()
  await expect(page.getByRole('tooltip').getByText('Secretario')).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: 'Mensualidades generadas' }).getByText('Sistema', { exact: true })).toBeVisible()

  await fila.getByRole('button', { name: 'Ver detalle del registro' }).click()
  const detalle = page.getByRole('dialog')
  await expect(detalle.getByRole('region', { name: 'Quién lo hizo' })).toContainText('ana@example.test')
  await expect(detalle.getByRole('region', { name: 'Quién lo hizo' })).toContainText('Administrador · Secretario · Tesorero')
  await expect(detalle.getByRole('region', { name: 'Qué cambió' })).toContainText(/Antes:.*110\.00/)
  await expect(detalle.getByRole('region', { name: 'Qué cambió' })).toContainText(/Ahora:.*150\.00/)
  await page.screenshot({ path: 'test-results/t2-bitacora-detalle.png' })
})

test('T2: acción unificada por tipo, atajos de fechas y cambio de junta que descarta filtros', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page, 'demo.root')
  // Una sola lista de acciones: los tipos agrupan las suyas.
  await page.getByRole('combobox', { name: 'Acción de bitácora' }).click()
  for (const tipo of ['Creación', 'Edición', 'Anulación', 'Sesión']) await expect(page.getByRole('option', { name: `${tipo} (todas)`, exact: true })).toBeVisible()
  const exacta = page.waitForResponse(r => r.url().includes('/bitacora?') && r.url().includes('accion=LOGIN') && !r.url().includes('categoria='))
  await page.getByRole('option', { name: 'Inicio de sesión', exact: true }).click()
  expect((await exacta).ok()).toBe(true)

  // Atajos de fechas: día, semana y mes, además del rango a mano.
  const dias = (url: string) => {
    const q = new URL(url).searchParams
    return (Date.parse(q.get('hasta')!) - Date.parse(q.get('desde')!)) / 86_400_000
  }
  for (const [atajo, minimo, maximo] of [['Hoy', 0.9, 1.01], ['Esta semana', 6.9, 7.01], ['Este mes', 27.9, 31.01]] as const) {
    // El atajo se aplica solo y cierra el selector; suma a la acción ya elegida.
    const pedido = page.waitForResponse(r => r.url().includes('/bitacora?') && r.url().includes('desde='))
    await page.getByRole('button', { name: /^Fechas/ }).click()
    await page.getByRole('button', { name: atajo, exact: true }).click()
    const respuesta = await pedido
    expect(respuesta.url(), atajo).toContain('accion=LOGIN')
    await expect(page.getByRole('button', { name: `Fechas: ${atajo}` })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Atajos de fechas' })).toHaveCount(0)
    const rango = dias(respuesta.url())
    expect(rango, atajo).toBeGreaterThanOrEqual(minimo)
    expect(rango, atajo).toBeLessThanOrEqual(maximo)
  }
  // Tres filtros a la vez: módulo, acción y fechas viajan juntos en la misma petición.
  const combinada = page.waitForResponse(r => r.url().includes('/bitacora?') && r.url().includes('modulo=security') && r.url().includes('accion=LOGIN') && r.url().includes('desde='))
  await page.getByRole('combobox', { name: 'Módulo de bitácora' }).click()
  await page.getByRole('option', { name: 'Seguridad', exact: true }).click()
  expect((await combinada).ok()).toBe(true)
  const sinFechas = page.waitForResponse(r => r.url().includes('/bitacora?') && !r.url().includes('desde=') && r.url().includes('modulo=security') && r.url().includes('accion=LOGIN'))
  await page.getByRole('button', { name: /^Fechas/ }).click()
  await page.getByRole('button', { name: 'Quitar fechas', exact: true }).click()
  await sinFechas
  await expect(page.getByRole('button', { name: 'Fechas: Fechas' })).toBeVisible()
  await page.screenshot({ path: 'test-results/t2-bitacora-movil.png', fullPage: true })

  await page.getByLabel('Buscar persona por nombre o correo').fill('persona de prueba')
  await page.setViewportSize({ width: 1280, height: 900 })
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/juntas/2/bitacora*', async route => { await gate; await route.continue() })
  try {
    await page.getByRole('button', { name: 'Cambiar de junta', exact: true }).click()
    await page.getByRole('option', { name: 'Demo Junta B', exact: true }).click()
    await expect(page.getByLabel('Buscar persona por nombre o correo')).toHaveValue('')
    await expect(page.getByText('Cargando bitácora…', { exact: true })).toBeVisible()
  } finally { release() }
  await expect(page.getByText('Cargando bitácora…', { exact: true })).toBeHidden()
})

for (const mode of ['light', 'dark'] as const) {
  test(`T2: las cuatro categorías de acción se distinguen en tema ${mode}`, async ({ page }) => {
    const base = { juntaId: 1, tabla: 'pagos', registroId: '5', ipOrigen: null, modulo: 'cobros', detalle: {}, junta: { nombre: 'Junta de prueba' } }
    const ana = { nombre: 'Ana Pérez', correo: 'ana@example.test', roles: ['Administrador'] }
    await page.route('**/juntas/*/bitacora?*', route => route.fulfill({ json: [
      { ...base, id: '1', usuarioId: 2, accion: 'LOGIN', categoria: 'sesion', fecha: '2026-11-19 10:04:00-06', usuario: ana },
      { ...base, id: '2', usuarioId: 2, accion: 'PAGO_REGISTRADO', categoria: 'creacion', fecha: '2026-11-19 10:03:00-06', usuario: ana },
      { ...base, id: '3', usuarioId: 2, accion: 'EDITAR_TARIFA', categoria: 'edicion', tabla: 'tarifas', fecha: '2026-11-19 10:02:00-06', usuario: ana, detalle: { cambios: [{ campo: 'montoMensual', antes: '110.00', despues: '150.00' }] } },
      { ...base, id: '4', usuarioId: 2, accion: 'PAGO_ANULADO', categoria: 'anulacion', fecha: '2026-11-19 10:01:00-06', usuario: ana },
    ] }))
    await page.addInitScript(({ mode }) => localStorage.setItem('preferencias-diseno', JSON.stringify({ mode, preset: 'blue' })), { mode })
    await entrar(page)
    for (const categoria of ['sesion', 'creacion', 'edicion', 'anulacion']) await expect(page.locator(`[data-categoria="${categoria}"]`)).toHaveCount(1)
    if (mode === 'dark') await expect(page.locator('html')).toHaveClass(/dark/)
    // La tabla no se desborda: el botón de detalle de la última columna queda completo en pantalla.
    await expect(page.getByRole('button', { name: 'Ver detalle del registro' }).first()).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: `test-results/t2-bitacora-colores-${mode}.png`, fullPage: true, animations: 'disabled' })
  })
}

test('T2: 15 registros por página con esqueleto y aviso de carga, y pie «Mostrando N de M resultados»', async ({ page }) => {
  const total = 40
  const evento = (n: number) => ({
    id: String(10_000 - n), juntaId: 1, usuarioId: 2, accion: 'EDITAR_TARIFA', tabla: 'tarifas', registroId: String(n), fecha: '2026-11-19 10:00:00-06', ipOrigen: null,
    modulo: 'catalogos', categoria: 'edicion', detalle: {}, usuario: { nombre: 'Ana Pérez', correo: 'ana@example.test', roles: ['Administrador'] }, junta: { nombre: 'Junta de prueba' },
  })
  let liberar!: () => void
  const compuerta = new Promise<void>(resolve => { liberar = resolve })
  const pedidos: number[] = []
  await page.route('**/juntas/*/bitacora?*', async route => {
    const offset = Number(new URL(route.request().url()).searchParams.get('offset'))
    pedidos.push(offset)
    expect(new URL(route.request().url()).searchParams.get('limit')).toBe('15')
    if (offset === 15) await compuerta
    await route.fulfill({ json: Array.from({ length: Math.min(15, total - offset) }, (_, i) => evento(offset + i)) })
  })
  await page.route('**/juntas/*/bitacora/resumen?*', route => route.fulfill({ json: { totalEventos: total, totalActores: 1, porActor: [] } }))
  await entrar(page)
  await expect(page.getByText('Mostrando 15 de 40 resultados', { exact: true })).toBeVisible()
  await expect(page.getByText('Página 1 de 3', { exact: true })).toBeVisible()
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(16)
  await expect(page.getByRole('button', { name: 'Anterior', exact: true })).toBeDisabled()

  await page.getByRole('button', { name: 'Siguiente', exact: true }).click()
  // Mientras llega la página 2: esqueleto con la forma de las filas, aviso de carga y botones bloqueados.
  await expect(page.locator('[data-slot="skeleton"]').first()).toBeVisible()
  await expect(page.getByText('Cargando bitácora…', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Siguiente', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Anterior', exact: true })).toBeDisabled()
  liberar()
  await expect(page.getByText('Mostrando 15 de 40 resultados', { exact: true })).toBeVisible()
  await expect(page.getByText('Página 2 de 3', { exact: true })).toBeVisible()
  await expect(page.locator('[data-slot="skeleton"]')).toHaveCount(0)

  await page.getByRole('button', { name: 'Siguiente', exact: true }).click()
  await expect(page.getByText('Mostrando 10 de 40 resultados', { exact: true })).toBeVisible()
  await expect(page.getByText('Página 3 de 3', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Siguiente', exact: true })).toBeDisabled()
  // En desarrollo React (StrictMode) monta dos veces y repite la primera petición: se compara sin repetidos seguidos.
  expect(pedidos.filter((p, i) => i === 0 || p !== pedidos[i - 1])).toEqual([0, 15, 30])
  await page.screenshot({ path: 'test-results/t2-bitacora-paginacion.png', fullPage: true })
})

test('T2: los combobox de módulo y acción tienen buscador propio (sin acentos, sin resultados y con teclado)', async ({ page }) => {
  await entrar(page)
  await expect(page.getByRole('button', { name: 'Ver detalle del registro' }).first()).toBeVisible()
  const modulo = page.getByRole('combobox', { name: 'Módulo de bitácora', exact: true })
  await modulo.click()
  const buscador = page.getByRole('combobox', { name: 'Buscar en módulo de bitácora' })
  await expect(buscador).toBeFocused()
  // «seguridad» sin acento y en minúsculas deja solo ese módulo.
  await buscador.fill('SEGURI')
  await expect(page.getByRole('option')).toHaveCount(1)
  await expect(page.getByRole('option', { name: 'Seguridad', exact: true })).toBeVisible()
  await buscador.fill('zzzz')
  await expect(page.getByText('Sin resultados.')).toBeVisible()
  // Con teclado: escribir, bajar y Enter eligen y cierran, y se filtra solo.
  const respuesta = page.waitForResponse(r => r.url().includes('/bitacora?') && r.url().includes('modulo=security'))
  await buscador.fill('seguridad')
  await page.keyboard.press('Enter')
  expect((await respuesta).ok()).toBe(true)
  await expect(modulo).toHaveText('Seguridad')
  await expect(page.getByRole('option')).toHaveCount(0)

  // Acciones: el texto encuentra por nombre y por tipo; «anulacion» (sin tilde) llega a las anulaciones.
  await page.getByRole('combobox', { name: 'Acción de bitácora' }).click()
  await page.getByRole('combobox', { name: 'Buscar en acción de bitácora' }).fill('anulacion')
  await expect(page.getByRole('option', { name: 'Anulación (todas)', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
})
