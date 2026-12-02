/** Instante en la hora de la junta (Honduras, UTC−6 fijo, sin horario de verano), ISO con zona. */
export const instanteJunta = (col: string) => `to_char(${col} AT TIME ZONE 'America/Tegucigalpa', 'YYYY-MM-DD"T"HH24:MI:SS.US') || '-06:00'`;

/** Escapa los comodines de LIKE para buscar `q` como texto literal (usar con ESCAPE '\'). */
export function likeLiteral(q: string): string {
  return `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%`;
}

/** Acumula condiciones parametrizadas: `?` se reemplaza por el siguiente `$n`. */
export class Condiciones {
  readonly values: unknown[];
  private readonly sql: string[] = [];
  constructor(...iniciales: unknown[]) { this.values = [...iniciales]; }
  add(condicion: string, ...valores: unknown[]): this {
    let texto = condicion;
    for (const v of valores) { this.values.push(v); texto = texto.replace('?', `$${this.values.length}`); }
    this.sql.push(texto);
    return this;
  }
  /** Igual que add, pero solo si el valor está definido. */
  si(valor: unknown, condicion: string): this {
    return valor === undefined ? this : this.add(condicion, ...Array.from({ length: condicion.split('?').length - 1 }, () => valor));
  }
  where(base: string): string { return [base, ...this.sql].join(' AND '); }
}
