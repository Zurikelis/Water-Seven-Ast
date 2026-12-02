import { fechaHora12 } from "@/lib/hora-honduras";
import type { PagoDetalle } from "@/lib/modulos/contratos";
import {
  ETIQUETA_METODO,
  ETIQUETA_VERIFICACION,
} from "@/lib/modulos/etiquetas";
import { fechaCorta, lempiras, periodoCorto } from "@/lib/modulos/formato";
import { montoEnLetras } from "@/lib/monto-en-letras";

/** Datos de la junta que se imprimen en el encabezado del recibo. Todo salvo el nombre es opcional. */
export type DatosJunta = {
  nombre: string;
  direccion?: string | null;
  personeriaJuridica?: string | null;
  telefono?: string | null;
  correo?: string | null;
  /** Logo de la junta en base64 (sin prefijo `data:`), si la junta cargó uno. */
  logoBase64?: string | null;
};

/** Cuenta donde entró el cobro, en una línea: banco, alias y número enmascarado (la caja solo lleva su nombre). */
export function textoCuenta(cuenta: PagoDetalle["cuenta"]): string | null {
  if (!cuenta) return null;
  const partes =
    cuenta.tipo === "caja"
      ? [cuenta.alias ?? "Caja"]
      : [cuenta.banco, cuenta.alias, cuenta.numeroEnmascarado];
  return partes.filter(Boolean).join(" · ") || null;
}
/** Todo lo que aparece en el recibo, ya formateado. Lo usan la vista en pantalla y el PNG, para que sean idénticos. */
export type ModeloRecibo = {
  junta: { nombre: string; detalles: string[]; logoBase64: string | null };
  serie: string;
  numero: string;
  fechaPago: string;
  abonado: string;
  conexion: string;
  metodo: string;
  referencia: string | null;
  /** Cuenta donde entró el cobro (banco, alias y número enmascarado), si el pago la tiene. */
  cuenta: string | null;
  verificacion: string;
  filas: { n: number; concepto: string; periodo: string; monto: string }[];
  total: string;
  enLetras: string;
  nota: string | null;
  /** Firma o sello de la junta (PNG sin fondo, en formato data:), si se cargó uno. */
  sello: string | null;
  anulado: { fecha: string; motivo: string } | null;
  generado: string;
  /** Versión del sistema al generar el recibo; sin ella el recibo sale sin versión. */
  version: string | null;
};

export const ENLACE_PLATAFORMA = "water-7.site";
const mayuscula = (texto: string) =>
  texto.charAt(0).toUpperCase() + texto.slice(1);

/** Arma el modelo del recibo. El sello o firma (si hay) se monta a la izquierda, sobre el valor en letras y el estado; nunca sobre el recuadro del total. */
export function armarRecibo(
  pago: PagoDetalle,
  junta: DatosJunta,
  sello: string | null = null,
  version: string | null = null,
): ModeloRecibo {
  const detalles = [
    junta.personeriaJuridica
      ? `Personería jurídica: ${junta.personeriaJuridica}`
      : null,
    junta.direccion || null,
    [junta.telefono ? `Tel. ${junta.telefono}` : null, junta.correo || null]
      .filter(Boolean)
      .join(" · ") || null,
  ].filter((linea): linea is string => Boolean(linea));
  return {
    junta: {
      nombre: junta.nombre,
      detalles,
      logoBase64: junta.logoBase64 ?? null,
    },
    serie: pago.serie,
    numero: pago.numeroRecibo,
    fechaPago: fechaCorta(pago.fechaPago),
    abonado: pago.abonadoNombre,
    conexion: pago.conexionCodigo,
    metodo: ETIQUETA_METODO[pago.metodo],
    referencia: pago.referenciaComprobante ?? null,
    cuenta: textoCuenta(pago.cuenta),
    verificacion: ETIQUETA_VERIFICACION[pago.estadoVerificacion],
    filas: pago.detalle.map((l, i) => ({
      n: i + 1,
      concepto: mayuscula(l.descripcion),
      periodo: l.periodo ? periodoCorto(l.periodo) : "—",
      monto: lempiras(l.montoAplicado),
    })),
    total: lempiras(pago.total),
    enLetras: montoEnLetras(pago.total),
    nota: pago.descripcion?.trim() || null,
    sello,
    anulado: pago.anulado
      ? {
          fecha: fechaCorta(pago.anulado.en.slice(0, 10)),
          motivo: pago.anulado.motivo,
        }
      : null,
    generado: fechaHora12(new Date()),
    version,
  };
}

/* ------------------------------------------------------------------ PNG (Canvas, sin dependencias) */

const ANCHO = 880;
const MARGEN = 48;
const ESCALA = 2;
const SANS =
  '"Geist Variable", "Geist", system-ui, -apple-system, "Segoe UI", sans-serif';
const MONO = 'ui-monospace, "SFMono-Regular", Consolas, monospace';
const TINTA = "#0a0a0a";
const GRIS = "#6b7280";
const LINEA = "#d4d4d8";
const AZUL = "#2563eb";

type Imagenes = {
  plataforma: HTMLImageElement | null;
  junta: HTMLImageElement | null;
  sello: HTMLImageElement | null;
};

async function cargar(src: string): Promise<HTMLImageElement | null> {
  try {
    const imagen = new Image();
    imagen.src = src;
    await imagen.decode();
    return imagen;
  } catch {
    return null;
  }
}

function ajustar(
  ctx: CanvasRenderingContext2D,
  texto: string,
  ancho: number,
): string[] {
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of texto.split(/\s+/)) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (actual && ctx.measureText(prueba).width > ancho) {
      lineas.push(actual);
      actual = palabra;
    } else actual = prueba;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/** Dibuja el recibo y devuelve el alto total usado. Se llama una vez para medir y otra para pintar. */
function dibujar(
  ctx: CanvasRenderingContext2D,
  m: ModeloRecibo,
  img: Imagenes,
): number {
  const ancho = ANCHO - MARGEN * 2;
  const texto = (
    t: string,
    x: number,
    y: number,
    fuente: string,
    color = TINTA,
    alinear: CanvasTextAlign = "left",
    espaciado = "0px",
  ) => {
    ctx.font = fuente;
    ctx.fillStyle = color;
    ctx.textAlign = alinear;
    ctx.textBaseline = "alphabetic";
    ctx.letterSpacing = espaciado;
    ctx.fillText(t, x, y);
    ctx.letterSpacing = "0px";
  };
  const linea = (
    y: number,
    grosor = 1,
    color = LINEA,
    x1 = MARGEN,
    x2 = ANCHO - MARGEN,
  ) => {
    ctx.fillStyle = color;
    ctx.fillRect(x1, y, x2 - x1, grosor);
  };

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, ANCHO, 4000);
  ctx.fillStyle = AZUL;
  ctx.fillRect(0, 0, ANCHO, 10);

  // --- Encabezado: junta a la izquierda, número de recibo a la derecha
  let y = 58;
  let xTexto = MARGEN;
  if (img.junta) {
    const lado = 72;
    ctx.drawImage(img.junta, MARGEN, y - 6, lado, lado);
    xTexto = MARGEN + lado + 18;
  }
  const anchoNombre = ANCHO - MARGEN - 250 - xTexto;
  ctx.font = `700 26px ${SANS}`;
  const nombre = ajustar(ctx, m.junta.nombre, anchoNombre);
  let yNombre = y + 20;
  for (const l of nombre) {
    texto(l, xTexto, yNombre, `700 26px ${SANS}`);
    yNombre += 30;
  }
  yNombre -= 6;
  for (const detalle of m.junta.detalles) {
    ctx.font = `400 13px ${SANS}`;
    for (const l of ajustar(ctx, detalle, anchoNombre)) {
      texto(l, xTexto, yNombre + 12, `400 13px ${SANS}`, GRIS);
      yNombre += 18;
    }
  }
  texto(
    "RECIBO DE COBRO",
    ANCHO - MARGEN,
    y + 12,
    `600 12px ${SANS}`,
    GRIS,
    "right",
    "2px",
  );
  texto(m.numero, ANCHO - MARGEN, y + 44, `700 26px ${MONO}`, TINTA, "right");
  texto(
    `Serie ${m.serie}`,
    ANCHO - MARGEN,
    y + 66,
    `400 13px ${SANS}`,
    GRIS,
    "right",
  );
  y = Math.max(yNombre, y + 84) + 14;
  linea(y, 2, TINTA);
  linea(y + 5, 1, TINTA);
  y += 30;

  // --- Datos del cobro (dos columnas)
  const columna2 = MARGEN + ancho / 2 + 12;
  const dato = (
    etiqueta: string,
    valor: string,
    x: number,
    yy: number,
    anchoMax: number,
    mono = false,
  ) => {
    texto(
      etiqueta.toUpperCase(),
      x,
      yy,
      `600 10.5px ${SANS}`,
      GRIS,
      "left",
      "1.2px",
    );
    ctx.font = `600 16px ${mono ? MONO : SANS}`;
    const lineas = ajustar(ctx, valor, anchoMax);
    lineas.forEach((l, i) =>
      texto(l, x, yy + 22 + i * 20, `600 16px ${mono ? MONO : SANS}`),
    );
    return 22 + lineas.length * 20;
  };
  const a1 = dato("Recibimos de", m.abonado, MARGEN, y, ancho / 2 - 24);
  const b1 = dato("Conexión", m.conexion, columna2, y, ancho / 2 - 12, true);
  y += Math.max(a1, b1) + 14;
  const a2 = dato("Fecha de pago", m.fechaPago, MARGEN, y, ancho / 2 - 24);
  const b2 = dato(
    "Método de pago",
    m.referencia ? `${m.metodo} · ${m.referencia}` : m.metodo,
    columna2,
    y,
    ancho / 2 - 12,
  );
  y += Math.max(a2, b2) + 14;
  if (m.cuenta) {
    y += dato("Cuenta", m.cuenta, MARGEN, y, ancho - 24) + 8;
  }
  y += 8;

  // --- Tabla de rubros
  const cNum = MARGEN + 14,
    cConcepto = MARGEN + 56,
    cPeriodo = MARGEN + 440,
    cMonto = ANCHO - MARGEN - 14;
  ctx.fillStyle = "#f4f4f5";
  ctx.fillRect(MARGEN, y, ancho, 34);
  linea(y, 1, TINTA);
  linea(y + 34, 1, TINTA);
  texto("N.º", cNum, y + 22, `600 11px ${SANS}`, GRIS, "left", "1px");
  texto("CONCEPTO", cConcepto, y + 22, `600 11px ${SANS}`, GRIS, "left", "1px");
  texto("PERÍODO", cPeriodo, y + 22, `600 11px ${SANS}`, GRIS, "left", "1px");
  texto("MONTO", cMonto, y + 22, `600 11px ${SANS}`, GRIS, "right", "1px");
  y += 34;
  for (const fila of m.filas) {
    texto(String(fila.n), cNum, y + 24, `400 14px ${MONO}`, GRIS);
    texto(fila.concepto, cConcepto, y + 24, `500 15px ${SANS}`);
    texto(fila.periodo, cPeriodo, y + 24, `400 15px ${SANS}`);
    texto(fila.monto, cMonto, y + 24, `500 15px ${MONO}`, TINTA, "right");
    y += 38;
    linea(y, 1);
  }
  y += 22;

  // --- Total y total en letras
  const cajaAncho = 250;
  const yCaja = y;
  ctx.strokeStyle = TINTA;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ANCHO - MARGEN - cajaAncho, y, cajaAncho, 62);
  texto(
    "TOTAL COBRADO",
    ANCHO - MARGEN - cajaAncho + 16,
    y + 22,
    `600 10.5px ${SANS}`,
    GRIS,
    "left",
    "1.2px",
  );
  texto(
    m.total,
    ANCHO - MARGEN - 16,
    y + 50,
    `700 26px ${MONO}`,
    TINTA,
    "right",
  );
  texto("SON:", MARGEN, y + 22, `600 10.5px ${SANS}`, GRIS, "left", "1.2px");
  ctx.font = `italic 400 15px ${SANS}`;
  const letras = ajustar(ctx, m.enLetras, ancho - cajaAncho - 28);
  letras.forEach((l, i) =>
    texto(l, MARGEN, y + 44 + i * 20, `italic 400 15px ${SANS}`),
  );
  y += Math.max(62, 44 + letras.length * 20) + 24;

  // --- Estado y nota
  if (img.sello) {
    // Sello a la izquierda, sobre el valor en letras y el estado (nunca sobre el recuadro del total, a la derecha),
    // semitransparente y girado 25° alrededor de su centro.
    const k = Math.min(224 / img.sello.naturalWidth, 160 / img.sello.naturalHeight);
    const wS = img.sello.naturalWidth * k,
      hS = img.sello.naturalHeight * k;
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = 0.3;
    ctx.translate(MARGEN + 110, (yCaja + y) / 2);
    ctx.rotate((25 * Math.PI) / 180);
    ctx.drawImage(img.sello, -wS / 2, -hS / 2, wS, hS);
    ctx.restore();
  }
  const estado = m.anulado ? "Anulado" : "Registrado";
  texto(
    `Estado: ${estado}  ·  Verificación: ${m.verificacion}`,
    MARGEN,
    y,
    `500 13px ${SANS}`,
    m.anulado ? "#dc2626" : GRIS,
  );
  y += 8;
  if (m.anulado) {
    ctx.font = `400 13px ${SANS}`;
    for (const l of ajustar(
      ctx,
      `Anulado el ${m.anulado.fecha}. Motivo: ${m.anulado.motivo}`,
      ancho,
    )) {
      y += 18;
      texto(l, MARGEN, y, `400 13px ${SANS}`, "#dc2626");
    }
  }
  if (m.nota) {
    ctx.font = `400 13px ${SANS}`;
    y += 10;
    for (const l of ajustar(ctx, `Nota: ${m.nota}`, ancho)) {
      y += 18;
      texto(l, MARGEN, y, `400 13px ${SANS}`, GRIS);
    }
  }
  y += 52;

  // --- Pie: emitido por Water Seven
  linea(y, 1);
  y += 22;
  if (img.plataforma) ctx.drawImage(img.plataforma, MARGEN, y, 26, 31);
  texto(
    m.version
      ? `Emitido por Water Seven · versión ${m.version}`
      : "Emitido por Water Seven",
    MARGEN + 38,
    y + 14,
    `700 14px ${SANS}`,
  );
  texto(
    `Sistema de gestión para juntas de agua · ${ENLACE_PLATAFORMA}`,
    MARGEN + 38,
    y + 31,
    `400 11.5px ${SANS}`,
    GRIS,
  );
  texto(
    `Documento generado el ${m.generado}`,
    ANCHO - MARGEN,
    y + 14,
    `400 11.5px ${SANS}`,
    GRIS,
    "right",
  );
  texto(
    "Comprobante de pago: conserve este recibo.",
    ANCHO - MARGEN,
    y + 31,
    `400 11.5px ${SANS}`,
    GRIS,
    "right",
  );
  y += 58;

  if (m.anulado) {
    ctx.save();
    ctx.translate(ANCHO / 2, y / 2);
    ctx.rotate(-Math.PI / 9);
    ctx.globalAlpha = 0.16;
    texto("ANULADO", 0, 0, `800 150px ${SANS}`, "#dc2626", "center", "6px");
    ctx.restore();
  }
  return y;
}

/** Genera el PNG del recibo (1760 px de ancho) para descargar o compartir. */
export async function reciboAPng(m: ModeloRecibo): Promise<Blob> {
  if ("fonts" in document) await document.fonts.ready;
  const [plataforma, junta, sello] = await Promise.all([
    cargar("/logo/water7-negro.svg"),
    m.junta.logoBase64
      ? cargar(`data:image/png;base64,${m.junta.logoBase64}`)
      : Promise.resolve(null),
    m.sello ? cargar(m.sello) : Promise.resolve(null),
  ]);
  const img: Imagenes = { plataforma, junta, sello };
  const medida = document.createElement("canvas");
  const alto = Math.ceil(dibujar(medida.getContext("2d")!, m, img));
  const lienzo = document.createElement("canvas");
  lienzo.width = ANCHO * ESCALA;
  lienzo.height = alto * ESCALA;
  const ctx = lienzo.getContext("2d")!;
  ctx.scale(ESCALA, ESCALA);
  dibujar(ctx, m, img);
  return new Promise((resolve, reject) =>
    lienzo.toBlob(
      (b) =>
        b
          ? resolve(b)
          : reject(new Error("No se pudo generar la imagen del recibo")),
      "image/png",
    ),
  );
}

export const nombreArchivoRecibo = (m: ModeloRecibo) =>
  `recibo-${m.numero.replace(/[^A-Za-z0-9-]+/g, "_")}.png`;

/** Texto que acompaña al recibo al compartirlo (hoja del sistema, WhatsApp o correo). */
export const textoParaCompartir = (m: ModeloRecibo) =>
  `Recibo ${m.numero} · ${m.junta.nombre} · Total ${m.total}${m.anulado ? " (ANULADO)" : ""}`;

/** El navegador puede compartir archivos (hoja de compartir del sistema). */
export function puedeCompartirArchivos(): boolean {
  try {
    return (
      typeof navigator !== "undefined" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({
        files: [new File([""], "recibo.png", { type: "image/png" })],
      })
    );
  } catch {
    return false;
  }
}
