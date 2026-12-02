import { AppError } from '../../errors/app-error.js';
import type { GuardedRoute } from '../operacion/operacion.route.js';
import { PostgresDashboardRepository } from './dashboard.repository.js';
import { dashboardQuery, dashboardResponse } from './dashboard.schema.js';

/** Indicadores del inicio por junta: tarjetas, pagos por día del mes y los morosos con más deuda. */
export function dashboardRoutes(route: GuardedRoute) {
  route({ method: 'GET', url: '/juntas/:juntaId/dashboard', permission: 'cobros.ver', tag: 'Dashboard',
    summary: 'Indicadores de la junta: abonados, morosidad, pagos recibidos por día del mes y morosos principales',
    query: dashboardQuery, response: dashboardResponse,
    work: async ({ juntaId, tx }, _b, q) => {
      const repo = new PostgresDashboardRepository(tx.connection);
      const actual = await repo.mesActual();
      // AAAA-MM: el orden de texto es el cronológico.
      if (q.mes !== undefined && q.mes > actual) throw new AppError('BAD_REQUEST', 'El mes no puede ser futuro');
      return repo.resumen(juntaId, q.mes ?? actual);
    } });
}
