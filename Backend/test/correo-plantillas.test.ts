import { expect, it } from 'vitest';
import { correoAprobacionJunta, correoInvitacion, correoRecuperacion, escaparHtml } from '../src/modules/correo/plantillas.js';

const origen = 'https://water-7.site';

it('aprobación: HTML 4.01, credenciales visibles solo en el cuerpo, imágenes del origen del frontend y texto alternativo', () => {
  const { html, text } = correoAprobacionJunta({ usuario: 'admin_j4', passwordTemporal: 'Temporal.sintetica.2026!', accesoUrl: `${origen}/login`, origen });
  expect(html.startsWith('<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01 Transitional//EN"')).toBe(true);
  expect(html).toContain('Temporal.sintetica.2026!');
  expect(html).toContain('admin_j4');
  expect(html).toContain(`${origen}/email/logo-negro.png`);
  expect(html).toContain(`${origen}/email/logo-blanco.png`);
  expect(html).toContain(`${origen}/email/cuadricula.png`);
  expect(html).toContain(`${origen}/email/rayado.png`);
  expect(html).toContain(`${origen}/landing/unicah-negro.png`);
  expect(html).toContain(`&copy; ${new Date().getFullYear()} Propiedad de los alumnos`);
  expect(html).not.toContain('token=');
  expect(text).toContain('Debes cambiar la contraseña');
  expect(text).toContain(`${origen}/login`);
});

it('recuperación: enlace con token en botón y texto, minutos redondeados y sin voseo', () => {
  const enlace = `${origen}/cambiar-contrasena?token=abc_DEF-123`;
  const { html, text } = correoRecuperacion({ enlace, minutos: 15, origen });
  expect(html).toContain(`href="${enlace}"`);
  expect(html).toContain('antes de 15 minutos');
  expect(text).toBe(`Para cambiar tu contraseña, abre este enlace antes de 15 minutos:\n${enlace}\nSi no lo solicitaste, ignora este correo.`);
  expect(html + text).not.toMatch(/abrí|ignorá/);
});

it('todo valor dinámico se escapa en el HTML', () => {
  const { html } = correoAprobacionJunta({ usuario: '<img src=x onerror=1>', passwordTemporal: `"><script>alert(1)</script>&'`, accesoUrl: `${origen}/login?a="b"`, origen });
  expect(html).not.toContain('<script>');
  expect(html).not.toContain('<img src=x');
  expect(html).not.toContain('a="b"');
  expect(escaparHtml(`<&>"'`)).toBe('&lt;&amp;&gt;&quot;&#39;');
});

it('invitación: HTML con el diseño común, enlace con token solo en botón y respaldo, vence en hora de Honduras', () => {
  const enlace = `${origen}/invitacion/tok_ABC-123`;
  const { html, text } = correoInvitacion({ actor: 'Ana', junta: 'Junta El Carmen', enlace, expiraEn: '2026-11-30T23:30:00.000Z', mensaje: 'Bienvenida a la tesorería', origen });
  expect(html.startsWith('<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01 Transitional//EN"')).toBe(true);
  expect(html).toContain(`href="${enlace}"`);
  expect(html.split('tok_ABC-123')).toHaveLength(3); // botón y enlace de respaldo, en ningún otro lugar
  expect(html).toContain(`${origen}/email/logo-negro.png`);
  expect(html).toContain('Junta El Carmen');
  expect(html).toContain('Bienvenida a la tesorería');
  // 23:30 UTC del 30 de noviembre = 17:30 del 30 de noviembre en Honduras (UTC-6).
  expect(html).toContain('30 de noviembre de 2026');
  expect(text).toContain('30 de noviembre de 2026');
  expect(text).toContain(`Acepta la invitación: ${enlace}`);
  expect(text).toContain('No compartas este enlace');
});

it('invitación: sin mensaje no deja rótulo vacío y todo valor del actor se escapa', () => {
  const sinMensaje = correoInvitacion({ actor: 'Ana', junta: 'Junta', enlace: `${origen}/invitacion/x`, expiraEn: '2026-11-30T12:00:00Z', mensaje: '   ', origen });
  expect(sinMensaje.html).not.toContain('Mensaje:');
  expect(sinMensaje.text).not.toContain('Mensaje:');
  const { html } = correoInvitacion({ actor: '<b>Ana</b>', junta: '<script>alert(1)</script>', enlace: `${origen}/invitacion/x?a="b"`,
    expiraEn: 'no-es-fecha', mensaje: `"><img src=x onerror=1>`, origen });
  expect(html).not.toContain('<script>');
  expect(html).not.toContain('<img src=x');
  expect(html).not.toContain('<b>Ana</b>');
  expect(html).not.toContain('a="b"');
  expect(html).toContain('no-es-fecha');
});
