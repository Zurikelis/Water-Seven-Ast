import type { FastifyInstance } from 'fastify';
import type { SecurityService } from '../../security/service.js';
import { registerConciliacionesGeneracion } from './conciliaciones.generacion.routes.js';
import { crearRutaConciliaciones } from './conciliaciones.guard.js';
import { obtenerCabecera } from './conciliaciones.lecturas.repository.js';
import { registerConciliacionesLecturas } from './conciliaciones.lecturas.routes.js';

export function registerConciliaciones(api: FastifyInstance, service: SecurityService): void {
  const ruta = crearRutaConciliaciones(api, service);
  registerConciliacionesLecturas(ruta);
  registerConciliacionesGeneracion(ruta, { obtenerCabecera });
}
