// Antes y después de un cambio para la bitácora (fase 3). Solo campos de una lista blanca por operación:
// nunca datos personales, contraseñas, tokens, DNI, correos ni números de cuenta. Valores escalares.
export type Escalar = string | number | boolean | null;
export type Cambio = { campo: string; antes: Escalar; despues: Escalar };
export type Instantanea = Record<string, unknown> | null | undefined;
/** Campo a comparar: nombre simple (misma clave en el objeto) o con alias de bitácora y/o formato. */
export type CampoCambio = string | { campo: string; clave?: string; dinero?: boolean };

const MAX_TEXTO = 200;

function escalar(valor: unknown, dinero: boolean): Escalar {
  if (valor === undefined || valor === null) return null;
  if (typeof valor === 'number') return Number.isFinite(valor) ? (dinero ? valor.toFixed(2) : valor) : null;
  if (typeof valor === 'boolean') return valor;
  if (typeof valor === 'string') return valor.length > MAX_TEXTO ? valor.slice(0, MAX_TEXTO) : valor;
  return null; // objetos, arreglos y demás no se registran
}

/** Altas y bajas de un conjunto (permisos de un rol, roles de una cuenta): un cambio por elemento, de no a sí o de sí a no. */
export function cambiosDeConjunto(prefijo: string, antes: readonly string[], despues: readonly string[]): Cambio[] {
  return [
    ...despues.filter((x) => !antes.includes(x)).map((x) => ({ campo: `${prefijo} ${x}`, antes: false as const, despues: true as const })),
    ...antes.filter((x) => !despues.includes(x)).map((x) => ({ campo: `${prefijo} ${x}`, antes: true as const, despues: false as const })),
  ];
}

/** Compara dos instantáneas y devuelve solo los campos de la lista blanca que cambiaron. */
export function calcularCambios(antes: Instantanea, despues: Instantanea, campos: readonly CampoCambio[]): Cambio[] {
  const resultado: Cambio[] = [];
  for (const definicion of campos) {
    const { campo, clave, dinero } = typeof definicion === 'string' ? { campo: definicion, clave: undefined, dinero: false } : { dinero: false, ...definicion };
    const origen = clave ?? campo;
    const a = escalar(antes?.[origen], dinero);
    const d = escalar(despues?.[origen], dinero);
    if (a !== d) resultado.push({ campo, antes: a, despues: d });
  }
  return resultado;
}
