import { buildApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createSecurityRuntime } from './security/runtime.js';
import { purgeDays,purgeSolicitudesIp,startIpPurge } from './modules/registro/ip-purge.js';
import { startInvitacionesPurge } from './modules/invitaciones/purge.js';
import { startConversacionesIaPurge } from './modules/asistente-ia/purge.js';

const config = loadConfig(process.env);
const security = await createSecurityRuntime(process.env, config.corsOrigins);
const app = await buildApp(config, { security: security?.runtime });
if (security) {
  const days=purgeDays(process.env.PURGE_IP_DAYS);
  const stop=startIpPurge(() => purgeSolicitudesIp(security.runtime.service.repository.pool,days),message => app.log.error(message));
  const stopInvitaciones=startInvitacionesPurge(security.runtime.service.repository.pool,message=>app.log.error(message));
  const stopConversacionesIa = startConversacionesIaPurge(security.runtime.service.repository.pool, message => app.log.error(message));
  app.addHook('onClose', async () => {
    await Promise.all([stop(), stopInvitaciones(), stopConversacionesIa()]);
    await security.close();
  });
}
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => { void app.close(); });
}

try {
  await app.listen({ host: config.host, port: config.port });
} catch (err) {
  app.log.error(err);
  await app.close();
  process.exit(1);
}
