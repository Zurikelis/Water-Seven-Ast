// Prueba de humo de aceptación T24 contra una API desplegada (QA o producción).
// Solo hace peticiones HTTP; no aplica DDL/DML directo ni conecta a la base. El login, el refresh y el logout crean y
// revocan sesiones de la cuenta indicada, que es el comportamiento normal del sistema. Quien la ejecuta es el responsable,
// con una cuenta autorizada de prueba.
//
// Variables (entorno del Símbolo del sistema; nunca en archivos del repositorio):
//   SMOKE_API_URL        obligatoria. Base de la API, con el prefijo si lo hay (p. ej. https://api.example.com o https://example.com/api).
//   SMOKE_ORIGIN         obligatoria. Origen del Frontend permitido por CORS (p. ej. https://example.com).
//   SMOKE_LOGIN          obligatoria. Usuario o correo de una cuenta de prueba sin cambio de contraseña pendiente.
//   SMOKE_PASSWORD       obligatoria. Contraseña de esa cuenta. No se imprime ni se guarda.
//   SMOKE_JUNTA_ID       opcional. Junta propia de la cuenta (debe responder 200 en /juntas/:id/usuarios).
//   SMOKE_OTHER_JUNTA_ID opcional. Otra junta ajena (debe responder 403): comprueba el aislamiento.
//   SMOKE_HEALTH_URL     opcional. URL de salud; por defecto <origen de la API>/health.
//   SMOKE_FORGOT_EMAIL   opcional. Si se indica, solicita una recuperación real y envía un correo: sirve para comprobar el SMTP.
//
// Uso (desde Backend): npx tsx scripts/smoke-qa.ts
// Códigos de salida: 0 todo correcto, 1 alguna comprobación falló, 2 configuración inválida.

type Result = { name: string; ok: boolean; detail: string };
const results: Result[] = [];

const required = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`Falta la variable ${name}.`);
    process.exit(2);
  }
  return value;
};

const apiBase = required('SMOKE_API_URL').replace(/\/+$/, '');
const origin = new URL(required('SMOKE_ORIGIN')).origin;
const login = required('SMOKE_LOGIN');
const password = required('SMOKE_PASSWORD');
const juntaId = process.env.SMOKE_JUNTA_ID?.trim();
const otherJuntaId = process.env.SMOKE_OTHER_JUNTA_ID?.trim();
const forgotEmail = process.env.SMOKE_FORGOT_EMAIL?.trim();
const healthUrl = process.env.SMOKE_HEALTH_URL?.trim() || new URL('/health', apiBase).toString();

const parsed = new URL(apiBase);
const isLocal = ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname);
if (parsed.protocol !== 'https:' && !isLocal) {
  console.error('SMOKE_API_URL debe usar https fuera de localhost: no se envían credenciales por http.');
  process.exit(2);
}

const record = (name: string, ok: boolean, detail: string) => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'OK ' : 'FALLA'}  ${name}${detail ? ` — ${detail}` : ''}`);
};
const expectStatus = (name: string, response: Response, expected: number | number[]) => {
  const list = Array.isArray(expected) ? expected : [expected];
  record(name, list.includes(response.status), `estado ${response.status}, esperado ${list.join('/')}`);
};

const call = (path: string, init: RequestInit & { token?: string; cookie?: string; withOrigin?: boolean } = {}) => {
  const { token, cookie, withOrigin = true, headers, ...rest } = init;
  const merged: Record<string, string> = { ...(headers as Record<string, string> | undefined) };
  if (token) merged.authorization = `Bearer ${token}`;
  if (cookie) merged.cookie = cookie;
  if (withOrigin) merged.origin = origin;
  if (rest.body !== undefined) merged['content-type'] = 'application/json';
  return fetch(`${apiBase}${path}`, { ...rest, headers: merged, redirect: 'manual' });
};

const sessionFrom = async (response: Response) => {
  const body = (await response.json()) as { accessToken?: string; user?: { mustChangePassword?: boolean; active?: boolean } };
  const setCookie = response.headers.getSetCookie();
  return { accessToken: body.accessToken, user: body.user, setCookie, cookiePair: setCookie[0]?.split(';')[0] };
};

try {
  // 1. Salud
  const health = await fetch(healthUrl, { redirect: 'manual' });
  expectStatus('Salud del servicio', health, 200);

  // 2. Sin sesión → 401
  const anonymousJunta = juntaId ?? '1';
  expectStatus('Sin sesión: lectura protegida rechazada', await call(`/juntas/${anonymousJunta}/usuarios`), 401);

  // 3. Credencial inválida → 401 genérico
  const bad = await call('/auth/login', { method: 'POST', body: JSON.stringify({ login, password: `${password}-incorrecta` }) });
  expectStatus('Credencial inválida: 401 genérico', bad, 401);

  // 4. Login válido
  const loginResponse = await call('/auth/login', { method: 'POST', body: JSON.stringify({ login, password }) });
  expectStatus('Login válido', loginResponse, 200);
  if (loginResponse.status !== 200) throw new Error('Sin sesión no se puede continuar');
  record('Respuesta de login con Cache-Control no-store', (loginResponse.headers.get('cache-control') ?? '').includes('no-store'), loginResponse.headers.get('cache-control') ?? 'sin cabecera');
  const session = await sessionFrom(loginResponse);
  let access = session.accessToken ?? '';
  record('Login entrega token de acceso', access.length > 20, '');
  const cookieLine = session.setCookie[0] ?? '';
  record('Cookie de refresco HttpOnly', /;\s*httponly/i.test(cookieLine), '');
  record('Cookie de refresco SameSite', /;\s*samesite=/i.test(cookieLine), cookieLine.match(/samesite=\w+/i)?.[0] ?? 'sin SameSite');
  record('Cookie de refresco Secure (https)', parsed.protocol !== 'https:' || /;\s*secure/i.test(cookieLine), '');
  record('Cuenta sin cambio de contraseña pendiente', session.user?.mustChangePassword === false,
    session.user?.mustChangePassword ? 'cambie la contraseña en el sistema y repita' : '');
  if (!session.cookiePair) throw new Error('Sin cookie de refresco no se puede continuar');

  // 5. Perfil y aislamiento
  expectStatus('Perfil autenticado', await call('/auth/me', { token: access }), 200);
  if (juntaId) expectStatus(`Junta propia ${juntaId}: lectura permitida`, await call(`/juntas/${juntaId}/usuarios`, { token: access }), 200);
  if (otherJuntaId) expectStatus(`Junta ajena ${otherJuntaId}: acceso rechazado`, await call(`/juntas/${otherJuntaId}/usuarios`, { token: access }), 403);

  // 6. Refresh: exige Origin, rota el token y detecta reutilización
  expectStatus('Refresh sin Origin rechazado', await call('/auth/refresh', { method: 'POST', cookie: session.cookiePair, withOrigin: false }), 403);
  const refreshed = await call('/auth/refresh', { method: 'POST', cookie: session.cookiePair });
  expectStatus('Refresh con cookie y Origin', refreshed, 200);
  if (refreshed.status === 200) {
    const next = await sessionFrom(refreshed);
    const replay = await call('/auth/refresh', { method: 'POST', cookie: session.cookiePair });
    expectStatus('Reutilizar el refresh consumido se rechaza', replay, 401);
    const afterReplay = await call('/auth/me', { token: next.accessToken ?? '' });
    expectStatus('Reutilización revoca la sesión (token nuevo inválido)', afterReplay, 401);
  }

  // 7. Logout invalida el acceso de inmediato
  const second = await call('/auth/login', { method: 'POST', body: JSON.stringify({ login, password }) });
  expectStatus('Segundo login', second, 200);
  if (second.status === 200) {
    access = (await sessionFrom(second)).accessToken ?? '';
    expectStatus('Logout', await call('/auth/logout', { method: 'POST', token: access }), 200);
    expectStatus('Token revocado tras logout', await call('/auth/me', { token: access }), 401);
  }

  // 8. Registro de juntas: debe seguir apagado salvo decisión contraria
  const registro = await call('/solicitudes-registro', { method: 'GET', token: access });
  record('Registro de juntas (informativo)', true, `estado ${registro.status}: 404 = apagado, 401/403 = activo y protegido`);

  // 9. Recuperación real (opcional): comprueba el correo
  if (forgotEmail) {
    const forgot = await call('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: forgotEmail }) });
    expectStatus('Solicitud de recuperación (respuesta genérica)', forgot, 202);
    console.log('Revise la bandeja del correo indicado: debe llegar el mensaje con el enlace de recuperación.');
  }
} catch (error) {
  record('Ejecución', false, error instanceof Error ? error.message : 'error inesperado');
}

const failed = results.filter((item) => !item.ok);
console.log(`\nResumen: ${results.length - failed.length} correctas, ${failed.length} con falla.`);
process.exit(failed.length === 0 ? 0 : 1);
