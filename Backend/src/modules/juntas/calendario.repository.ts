import { AppError } from '../../errors/app-error.js';
import type { SqlConnection } from '../../security/repository.js';
import type { CalendarioRepository, CalendarioRecord } from './calendario.service.js';
// No SQL against a removed table. Await DBA's decision; never simulate persistence.
export class PostgresCalendarioRepository implements CalendarioRepository {
 constructor(_connection:SqlConnection) {}
 private unavailable():never {throw new AppError('CONFLICT','Calendario pendiente de contrato DBA; no disponible en el esquema vigente');}
 async findByJunta():Promise<CalendarioRecord[]> {return this.unavailable();}
 async findById():Promise<CalendarioRecord|null> {return this.unavailable();}
 async create():Promise<CalendarioRecord> {return this.unavailable();}
 async update():Promise<CalendarioRecord> {return this.unavailable();}
 async setActive():Promise<void> {return this.unavailable();}
}
