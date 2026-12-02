/**
 * Verificación opcional contra el extracto del banco (propuesta con datos de ejemplo).
 * Aquí viven la plantilla única, el prompt para Gemini y los límites de archivos. Nada de esto calcula dinero:
 * los cálculos definitivos son de la base de datos (DBA); esto solo prepara y valida lo que se sube.
 */

/** Cobros verificados de las cuentas bancarias del periodo, tal como el sistema los conoce (sin nombres ni DNI). */
export type CobroSistema = { recibo: string; fecha: string; comprobante: string; concepto: string; monto: number; cuenta: string }
export const COBROS_BANCO_EJEMPLO: CobroSistema[] = [
  { recibo: "SIS-000118", fecha: "2026-11-03", comprobante: "TRF-884201", concepto: "Mensualidad octubre", monto: 110, cuenta: "Banco Atlántida" },
  { recibo: "SIS-000119", fecha: "2026-11-05", comprobante: "DEP-550317", concepto: "Mensualidad noviembre", monto: 110, cuenta: "Banco Atlántida" },
  { recibo: "SIS-000120", fecha: "2026-11-07", comprobante: "DEP-550342", concepto: "Mensualidad noviembre", monto: 220, cuenta: "Banco Atlántida" },
  { recibo: "SIS-000122", fecha: "2026-11-11", comprobante: "TRF-884977", concepto: "Reconexión", monto: 350, cuenta: "Banco de Occidente" },
  { recibo: "SIS-000123", fecha: "2026-11-13", comprobante: "DEP-550611", concepto: "Mensualidad noviembre", monto: 110, cuenta: "Banco de Occidente" },
  { recibo: "SIS-000126", fecha: "2026-11-17", comprobante: "TRF-885420", concepto: "Mensualidad noviembre", monto: 110, cuenta: "Banco Atlántida" },
]

export const ENCABEZADO_PLANTILLA = [
  "Origen", "Cuenta", "Recibo", "Fecha en el sistema", "Comprobante del sistema", "Concepto", "Monto en el sistema",
  "Voucher o depósito en el banco", "Fecha en el banco", "Monto en el banco", "Resultado",
] as const

export const RESULTADOS = ["Coincide", "Monto distinto", "No aparece en el banco", "Solo en el banco"] as const

/** Plantilla única (una sola hoja, un solo archivo): lo del sistema ya viene lleno, lo del banco lo completa la IA. */
export function plantillaCsv(cobros: CobroSistema[] = COBROS_BANCO_EJEMPLO) {
  const filas = [
    [...ENCABEZADO_PLANTILLA],
    ...cobros.map((c) => ["Sistema", c.cuenta, c.recibo, c.fecha, c.comprobante, c.concepto, c.monto.toFixed(2), "", "", "", ""]),
    ["Solo banco", "", "", "", "", "", "", "", "", "", ""],
  ]
  const texto = filas.map((f) => f.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(",")).join("\r\n")
  return "﻿" + texto
}

export function descargarPlantilla(periodo: string, cobros?: CobroSistema[]) {
  const url = URL.createObjectURL(new Blob([plantillaCsv(cobros)], { type: "text/csv;charset=utf-8" }))
  const a = document.createElement("a")
  a.href = url
  a.download = `plantilla-extracto-${periodo.toLowerCase().replaceAll(" ", "-")}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Límites de la app web de Gemini usados con margen (los de Google pueden cambiar; ante la duda se aplica el menor):
 * hasta 10 archivos por mensaje y 100 MB por archivo; aquí se pide 20 MB por archivo para que suban rápido y sin fallos.
 */
export const LIMITES = { archivos: 10, megasPorArchivo: 20, tiposAceptados: ".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.csv" } as const
export const GEMINI_URL = "https://gemini.google.com/app"

const EXTENSIONES = LIMITES.tiposAceptados.split(",")
export function validarArchivos(actuales: File[], nuevos: File[]) {
  const aceptados: File[] = []
  const rechazados: string[] = []
  for (const f of nuevos) {
    const ext = "." + (f.name.split(".").pop() ?? "").toLowerCase()
    if (!EXTENSIONES.includes(ext)) rechazados.push(`${f.name}: formato no admitido (usa PDF, imagen, Excel o CSV).`)
    else if (f.size > LIMITES.megasPorArchivo * 1024 * 1024) rechazados.push(`${f.name}: pesa más de ${LIMITES.megasPorArchivo} MB.`)
    else if (actuales.length + aceptados.length >= LIMITES.archivos - 1) rechazados.push(`${f.name}: ya llegaste al máximo de ${LIMITES.archivos - 1} archivos (el décimo es la plantilla).`)
    else if ([...actuales, ...aceptados].some((x) => x.name === f.name && x.size === f.size)) rechazados.push(`${f.name}: ya lo agregaste.`)
    else aceptados.push(f)
  }
  return { aceptados, rechazados }
}

/** Prompt completo para Gemini. Corto en datos (la información va en los archivos), largo en instrucciones para que no improvise. */
export function construirPrompt(periodo: string, archivos: string[], cuentas: string[]) {
  return `Eres un auxiliar contable que concilia los cobros de una junta de agua (moneda: lempiras, HNL) contra el extracto de su banco. Trabaja con rigor: no inventes datos y no redondees.

PERIODO: ${periodo}
CUENTAS BANCARIAS: ${cuentas.join("; ")}

ARCHIVOS ADJUNTOS
1. La plantilla «plantilla-extracto-${periodo.toLowerCase().replaceAll(" ", "-")}.csv». Ya trae los cobros verificados del sistema (columnas Origen = «Sistema»). Las columnas de «banco» y «Resultado» están vacías y las completas tú.
2. ${archivos.length > 0 ? `Los documentos del banco (${archivos.length}): ${archivos.join("; ")}. Pueden ser fotos de vouchers o boletas de depósito, PDF del extracto o Excel.` : "Los documentos del banco: fotos de vouchers o boletas de depósito, PDF del extracto o Excel."}

TAREA
A. Lee todos los documentos del banco y extrae cada depósito o transferencia que sea un ingreso: número de voucher, número de depósito o de transacción, fecha y monto.
B. Compara con la plantilla SOLO por el número de comprobante: «Comprobante del sistema» contra el voucher o número de depósito del banco. Ignora mayúsculas, espacios, guiones y ceros a la izquierda al comparar (ejemplo: «DEP-0550317» = «dep 550317»). NO compares por nombre, por recibo ni por monto para decidir si es el mismo cobro.
C. Para cada fila con Origen «Sistema», completa:
   - «Voucher o depósito en el banco», «Fecha en el banco» (AAAA-MM-DD) y «Monto en el banco» (número con punto decimal, sin símbolo ni separador de miles).
   - «Resultado», con exactamente uno de estos valores: «Coincide» (mismo comprobante y mismo monto), «Monto distinto» (mismo comprobante, monto diferente) o «No aparece en el banco» (no encontraste ese comprobante; deja vacías las tres columnas del banco).
D. Cada movimiento del banco que NO corresponda a ninguna fila del sistema agrégalo como una fila nueva con Origen «Solo banco», con la «Cuenta» a la que pertenece (el mismo nombre del banco que usan las filas del sistema), el voucher o referencia, la fecha, el «Concepto» tal como lo describe el banco, el monto y Resultado «Solo en el banco». Incluye los ingresos (depósitos, transferencias, intereses) con monto positivo y los egresos (cheques, comisiones, cargos) con monto negativo. Elimina la fila vacía de ejemplo «Solo banco» si no la usas.
E. Si hay documentos de más de un banco o cuenta, trabaja cada cuenta por separado: nunca compares un comprobante de una cuenta con los documentos de otra.

REGLAS ESTRICTAS
- Conserva las columnas, su orden y sus encabezados tal cual; no agregues ni quites columnas.
- No modifiques ninguna celda de las filas «Sistema» salvo las columnas del banco y «Resultado».
- Si un dato es ilegible o dudoso (foto borrosa, cifra que no se distingue), no lo adivines: déjalo vacío y escribe «Revisar» en «Resultado».
- Si el mismo voucher aparece dos veces en el banco, trátalo como un error y marca «Revisar».
- No incluyas nombres de personas ni números de cuenta completos en tu respuesta.

FORMATO DE ENTREGA
1. Primero un resumen de tres líneas: cuántas filas coinciden, cuántas con monto distinto, cuántas no aparecen y cuántas son solo del banco, con la suma de los montos de cada grupo.
2. Después la plantilla completa, en un bloque de código CSV (separador coma, comillas dobles en los textos, primera línea con los encabezados), lista para guardar como archivo .csv y subir a Water 7.
3. Al final, una lista corta de lo que quedó en «Revisar» y por qué.`
}

/** Resultado de ejemplo de una verificación: lo que mostraría el paso cuando se sube la plantilla completada. */
export type Resultado = (typeof RESULTADOS)[number]
export type FilaVerificacion = { cuenta: string; recibo: string; comprobante: string; concepto: string; sistema: number | null; banco: number | null; resultado: Resultado }
export const VERIFICACION_EJEMPLO: { filas: FilaVerificacion[] } = {
  filas: [
    { cuenta: "Banco Atlántida", recibo: "SIS-000118", comprobante: "TRF-884201", concepto: "Mensualidad octubre", sistema: 110, banco: 110, resultado: "Coincide" },
    { cuenta: "Banco Atlántida", recibo: "SIS-000119", comprobante: "DEP-550317", concepto: "Mensualidad noviembre", sistema: 110, banco: 110, resultado: "Coincide" },
    { cuenta: "Banco Atlántida", recibo: "SIS-000120", comprobante: "DEP-550342", concepto: "Mensualidad noviembre", sistema: 220, banco: 200, resultado: "Monto distinto" },
    { cuenta: "Banco Atlántida", recibo: "SIS-000126", comprobante: "TRF-885420", concepto: "Mensualidad noviembre", sistema: 110, banco: 110, resultado: "Coincide" },
    { cuenta: "Banco Atlántida", recibo: "—", comprobante: "DEP-550777", concepto: "Depósito en ventanilla", sistema: null, banco: 110, resultado: "Solo en el banco" },
    { cuenta: "Banco Atlántida", recibo: "—", comprobante: "CHQ-004518", concepto: "Cheque pagado", sistema: null, banco: -950, resultado: "Solo en el banco" },
    { cuenta: "Banco Atlántida", recibo: "—", comprobante: "COM-1115", concepto: "Comisión por mantenimiento de cuenta", sistema: null, banco: -35, resultado: "Solo en el banco" },
    { cuenta: "Banco de Occidente", recibo: "SIS-000122", comprobante: "TRF-884977", concepto: "Reconexión", sistema: 350, banco: 350, resultado: "Coincide" },
    { cuenta: "Banco de Occidente", recibo: "SIS-000123", comprobante: "DEP-550611", concepto: "Mensualidad noviembre", sistema: 110, banco: null, resultado: "No aparece en el banco" },
    { cuenta: "Banco de Occidente", recibo: "—", comprobante: "INT-1120", concepto: "Intereses ganados", sistema: null, banco: 1.2, resultado: "Solo en el banco" },
  ],
}

/** Opciones para cuadrar cada diferencia. «enlace» lleva a la pantalla donde se corrige; sin enlace, es solo una anotación. */
export type OpcionCuadre = { valor: string; etiqueta: string; enlace?: string }
export function opcionesDeCuadre(f: FilaVerificacion): OpcionCuadre[] {
  if (f.resultado === "Solo en el banco" && (f.banco ?? 0) > 0)
    return [
      { valor: "registrar-cobro", etiqueta: "Es un cobro: registrarlo en el sistema", enlace: "/cobros/caja" },
      { valor: "registrar-ingreso", etiqueta: "No es un cobro (intereses, otro ingreso): registrar movimiento", enlace: "/finanzas/cuentas" },
      { valor: "nota", etiqueta: "Lo investigo después: dejar anotado" },
    ]
  if (f.resultado === "Solo en el banco")
    return [
      { valor: "registrar-gasto", etiqueta: "Registrar como gasto en la cuenta", enlace: "/finanzas/cuentas" },
      { valor: "nota", etiqueta: "Lo investigo después: dejar anotado" },
    ]
  if (f.resultado === "Monto distinto")
    return [
      { valor: "corregir-pago", etiqueta: "El sistema está mal: anular el pago y registrarlo con el monto del banco", enlace: "/cobros/caja" },
      { valor: "banco-descuenta", etiqueta: "El banco descontó una comisión: registrar el gasto por la diferencia", enlace: "/finanzas/cuentas" },
      { valor: "nota", etiqueta: "Dejar la diferencia anotada" },
    ]
  if (f.resultado === "No aparece en el banco")
    return [
      { valor: "en-transito", etiqueta: "Es un depósito en tránsito: esperar al siguiente extracto" },
      { valor: "revisar-comprobante", etiqueta: "El comprobante parece mal digitado: corregir el pago", enlace: "/cobros/caja" },
      { valor: "anular-pago", etiqueta: "El depósito nunca se hizo: anular el pago", enlace: "/cobros/caja" },
    ]
  return []
}

export const EXPLICACION: Record<Resultado, string> = {
  Coincide: "Está en el sistema y en el banco, con el mismo monto.",
  "Monto distinto": "Está en los dos lados, pero el monto no es el mismo.",
  "No aparece en el banco": "Está en el sistema, pero el banco no lo muestra. Puede ser un depósito en tránsito o un error de digitación.",
  "Solo en el banco": "El banco lo muestra, pero no aparece en el sistema. Falta registrarlo o es un cargo del banco.",
}
