/**
 * Plantillas de correo de Water Seven. HTML 4.01 Transitional (tablas, estilos en línea y atributos presentacionales)
 * para que Gmail, Outlook y los clientes móviles lo muestren igual. Reutiliza los elementos del login: logo, cuadrícula
 * (PNG pre-renderizado, los clientes de correo no soportan SVG ni máscaras) y divisores horizontales y verticales.
 * Las imágenes viven en `<origen del frontend>/email/` (Frontend/public/email). Todo valor dinámico se escapa.
 */
export interface CorreoRenderizado { text: string; html: string }

const FUENTE = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Consolas,'Liberation Mono',monospace";
const C = { fondo: '#fafafa', tarjeta: '#ffffff', borde: '#e5e5e5', texto: '#0a0a0a', suave: '#737373', primario: '#155dfc', primarioTexto: '#ffffff' };

export function escaparHtml(valor: string): string {
  return valor.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Divisor horizontal: celda de 1 px (los clientes de correo no respetan <hr> con estilo). */
const divisorH = (colspan = 1) => `<tr><td colspan="${colspan}" height="1" bgcolor="${C.borde}" class="w7-borde" style="font-size:1px;line-height:1px;background-color:${C.borde};">&nbsp;</td></tr>`;

/** Banda gruesa de rayado diagonal (la de filtros de la app): entre dos divisores de 1 px. */
const bandaH = (origen: string) => {
  const url = escaparHtml(new URL('/email/rayado.png', origen).href);
  return `${divisorH()}<tr><td height="28" background="${url}" style="height:28px;font-size:1px;line-height:1px;background-image:url('${url}');background-repeat:repeat-x;background-size:600px 28px;">&nbsp;</td></tr>${divisorH()}`;
};

const parrafo =(html: string, extra = '') => `<p class="w7-suave" style="margin:0 0 16px 0;font-family:${FUENTE};font-size:14px;line-height:22px;color:${C.suave};${extra}">${html}</p>`;

/** Fila etiqueta | divisor vertical | valor, como las celdas de ficha de la app. */
const filaDato = (etiqueta: string, valor: string, mono = false) => `<tr>
<td width="150" valign="middle" class="w7-texto" style="padding:14px 16px;font-family:${FUENTE};font-size:13px;color:${C.suave};">${etiqueta}</td>
<td width="1" bgcolor="${C.borde}" class="w7-borde" style="font-size:1px;line-height:1px;background-color:${C.borde};">&nbsp;</td>
<td valign="middle" class="w7-texto" style="padding:14px 16px;font-family:${mono ? MONO : FUENTE};font-size:14px;color:${C.texto};word-break:break-all;">${valor}</td>
</tr>`;

/** Derechos de autor: escudo UNICAH (reutiliza los de la landing) | divisor vertical | propiedad de los alumnos. No es patrocinio. */
function derechos(origen: string): string {
  const img = (nombre: string) => escaparHtml(new URL(`/landing/${nombre}`, origen).href);
  return `<table role="presentation" border="0" cellspacing="0" cellpadding="0"><tr>
<td valign="middle" style="padding-right:16px;"><img class="w7-logo-claro" src="${img('unicah-negro.png')}" width="44" height="44" alt="Escudo de la UNICAH" style="display:block;width:44px;height:44px;"><img class="w7-logo-oscuro" src="${img('unicah-blanco.png')}" width="44" height="44" alt="" style="width:44px;height:44px;"></td>
<td width="1" bgcolor="${C.borde}" class="w7-borde" style="font-size:1px;line-height:1px;background-color:${C.borde};">&nbsp;</td>
<td valign="middle" class="w7-suave" style="padding-left:16px;font-family:${FUENTE};font-size:12px;line-height:18px;color:${C.suave};">&copy; ${new Date().getFullYear()} Propiedad de los alumnos de Seminario de Software III Parcial de la UNICAH, Campus DES.</td>
</tr></table>`;
}

function layout(opts: { origen: string; titulo: string; precabecera: string; cuerpo: string; pie: string }): string {
  const img = (nombre: string) => escaparHtml(new URL(`/email/${nombre}`, opts.origen).href);
  return `<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01 Transitional//EN" "http://www.w3.org/TR/html4/loose.dtd">
<html lang="es">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escaparHtml(opts.titulo)}</title>
<style type="text/css">
body{margin:0;padding:0;}
img{border:0;display:block;}
.w7-logo-oscuro{display:none;max-height:0;overflow:hidden;mso-hide:all;}
@media only screen and (max-width:620px){.w7-tarjeta{width:100% !important;}.w7-etiqueta{width:110px !important;}}
@media (prefers-color-scheme:dark){
.w7-fondo{background-color:#0a0a0a !important;}
.w7-tarjeta{background-color:#141414 !important;border-color:#2a2a2a !important;}
.w7-borde{background-color:#2a2a2a !important;}
.w7-texto{color:#fafafa !important;}
.w7-suave{color:#a3a3a3 !important;}
.w7-ficha{border-color:#2a2a2a !important;}
.w7-logo-claro{display:none !important;}
.w7-logo-oscuro{display:block !important;max-height:none !important;overflow:visible !important;}
}
</style>
</head>
<body class="w7-fondo" bgcolor="${C.fondo}" style="margin:0;padding:0;background-color:${C.fondo};">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:${C.fondo};">${escaparHtml(opts.precabecera)}</div>
<table class="w7-fondo" role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" bgcolor="${C.fondo}" style="background-color:${C.fondo};">
<tr><td align="center" style="padding:32px 12px;">
<table class="w7-tarjeta" role="presentation" width="600" border="0" cellspacing="0" cellpadding="0" bgcolor="${C.tarjeta}" style="width:600px;max-width:600px;background-color:${C.tarjeta};border:1px solid ${C.borde};">
<tr><td class="w7-tarjeta" height="150" valign="top" background="${img('cuadricula.png')}" bgcolor="${C.tarjeta}" style="height:150px;background-color:${C.tarjeta};background-image:url('${img('cuadricula.png')}');background-repeat:no-repeat;background-position:left bottom;background-size:600px 150px;padding:28px 32px;">
<table role="presentation" border="0" cellspacing="0" cellpadding="0"><tr>
<td valign="middle" style="padding-right:14px;"><img class="w7-logo-claro" src="${img('logo-negro.png')}" width="40" height="48" alt="Water Seven" style="display:block;width:40px;height:48px;"><img class="w7-logo-oscuro" src="${img('logo-blanco.png')}" width="40" height="48" alt="" style="width:40px;height:48px;"></td>
<td valign="middle" class="w7-texto" style="font-family:${FUENTE};font-size:22px;font-weight:700;color:${C.texto};">Water Seven</td>
</tr></table>
</td></tr>
${bandaH(opts.origen)}
<tr><td style="padding:32px;">
<h1 class="w7-texto" style="margin:0 0 12px 0;font-family:${FUENTE};font-size:32px;line-height:40px;font-weight:700;color:${C.texto};">${escaparHtml(opts.titulo)}</h1>
${opts.cuerpo}
</td></tr>
${bandaH(opts.origen)}
<tr><td style="padding:20px 32px;">${opts.pie}</td></tr>
${divisorH()}
<tr><td style="padding:20px 32px;">${derechos(opts.origen)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

const boton = (href: string, texto: string) => `<table role="presentation" border="0" cellspacing="0" cellpadding="0" style="margin:8px 0 24px 0;"><tr>
<td bgcolor="${C.primario}" style="background-color:${C.primario};border-radius:6px;"><a href="${escaparHtml(href)}" style="display:inline-block;padding:11px 22px;font-family:${FUENTE};font-size:14px;font-weight:600;color:${C.primarioTexto};text-decoration:none;">${escaparHtml(texto)}</a></td>
</tr></table>`;

const pie = (nota: string) => `<p class="w7-suave" style="margin:0;font-family:${FUENTE};font-size:12px;line-height:18px;color:${C.suave};">${nota}</p>`;

export function correoAprobacionJunta(datos: { usuario: string; passwordTemporal: string; accesoUrl: string; origen: string }): CorreoRenderizado {
  const ficha = `<table class="w7-ficha" role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;border:1px solid ${C.borde};">
${filaDato('Usuario', escaparHtml(datos.usuario), true)}
${divisorH(3)}
${filaDato('Contraseña temporal', escaparHtml(datos.passwordTemporal), true)}
</table>`;
  const cuerpo = `${parrafo('Tu solicitud de junta fue aprobada. Estas son tus credenciales de acceso:')}
${ficha}
${boton(datos.accesoUrl, 'Iniciar sesión')}
${parrafo('Debes cambiar la contraseña al entrar.', 'margin:0;')}`;
  return {
    text: `Tu solicitud fue aprobada.\nUsuario: ${datos.usuario}\nContraseña temporal: ${datos.passwordTemporal}\nAcceso: ${datos.accesoUrl}\nDebes cambiar la contraseña al entrar.`,
    html: layout({ origen: datos.origen, titulo: 'Solicitud aprobada', precabecera: 'Tu junta fue aprobada. Ya puedes iniciar sesión.', cuerpo,
      pie: pie(`Si el botón no funciona, copia este enlace en tu navegador:<br>${escaparHtml(datos.accesoUrl)}`) }),
  };
}

/** Fecha y hora en Honduras, legible («24 de noviembre de 2026, 10:30 a. m.»); si el valor no es un instante válido, se usa tal cual. */
function fechaHoraHonduras(instante: string): string {
  const fecha = new Date(instante);
  if (Number.isNaN(fecha.getTime())) return instante;
  return new Intl.DateTimeFormat('es-HN', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Tegucigalpa' }).format(fecha);
}

/**
 * Invitación a una junta existente. El token solo viaja dentro del enlace; quien invita, la junta y el mensaje opcional
 * (texto libre del actor) se escapan. La persona elige su propia contraseña al aceptar.
 */
export function correoInvitacion(datos: { actor: string; junta: string; enlace: string; expiraEn: string; mensaje?: string | null; origen: string }): CorreoRenderizado {
  const vence = fechaHoraHonduras(datos.expiraEn);
  const mensaje = datos.mensaje?.trim() || null;
  const ficha = `<table class="w7-ficha" role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;border:1px solid ${C.borde};">
${filaDato('Junta', escaparHtml(datos.junta))}
${divisorH(3)}
${filaDato('Invita', escaparHtml(datos.actor))}
${divisorH(3)}
${filaDato('Vence', escaparHtml(vence))}
</table>`;
  const nota = mensaje ? parrafo(`<strong class="w7-texto" style="color:${C.texto};">Mensaje:</strong> ${escaparHtml(mensaje)}`) : '';
  const cuerpo = `${parrafo(`${escaparHtml(datos.actor)} te invita a unirte a ${escaparHtml(datos.junta)} en Water Seven.`)}
${ficha}
${nota}
${boton(datos.enlace, 'Aceptar invitación')}
${parrafo('Al aceptar eliges tu propia contraseña. No compartas este enlace: es personal y sirve una sola vez.', 'margin:0;')}`;
  return {
    text: `${datos.actor} te invita a unirte a ${datos.junta} en Water Seven.\nVence: ${vence}\n${mensaje ? `Mensaje: ${mensaje}\n` : ''}Acepta la invitación: ${datos.enlace}\nAl aceptar eliges tu propia contraseña. No compartas este enlace.`,
    html: layout({ origen: datos.origen, titulo: 'Te invitaron a una junta', precabecera: `${datos.actor} te invita a ${datos.junta}. Vence el ${vence}.`, cuerpo,
      pie: pie(`Si el botón no funciona, copia este enlace en tu navegador:<br>${escaparHtml(datos.enlace)}<br><br>Si no esperabas esta invitación, ignora este correo.`) }),
  };
}

export function correoRecuperacion(datos: { enlace: string; minutos: number; origen: string }): CorreoRenderizado {
  const minutos = Math.max(1, Math.round(datos.minutos));
  const cuerpo = `${parrafo(`Para cambiar tu contraseña, abre este enlace antes de ${minutos} minutos.`)}
${boton(datos.enlace, 'Cambiar contraseña')}
${parrafo('Si no lo solicitaste, ignora este correo.', 'margin:0;')}`;
  return {
    text: `Para cambiar tu contraseña, abre este enlace antes de ${minutos} minutos:\n${datos.enlace}\nSi no lo solicitaste, ignora este correo.`,
    html: layout({ origen: datos.origen, titulo: 'Recuperar acceso', precabecera: `El enlace vence en ${minutos} minutos.`, cuerpo,
      pie: pie(`Si el botón no funciona, copia este enlace en tu navegador:<br>${escaparHtml(datos.enlace)}`) }),
  };
}
