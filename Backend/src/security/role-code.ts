const MAX_LENGTH = 30;
const RESERVED = new Set(['admin', 'superadmin']);

/** Códigos que la guardia trata como privilegiados y que nunca se crean desde la API. */
export function isProtectedRoleCode(code: string) {
  const value = code.trim().toLowerCase();
  return value === 'superadmin' || /^admin_j\d+$/.test(value);
}

function slug(name: string) {
  const base = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!base) return 'rol';
  return /^[a-z]/.test(base) ? base : `rol_${base}`;
}

/**
 * Deriva `<slug>_j<N>` del nombre; si ya existe en la junta agrega `_<k>` antes del sufijo de junta.
 * «admin» y «superadmin» empiezan en `_2` para no producir nunca `admin_j<N>`.
 */
export function deriveRoleCode(name: string, juntaId: number, taken: ReadonlySet<string>) {
  const junta = `_j${juntaId}`;
  const root = slug(name);
  for (let k = RESERVED.has(root) ? 2 : 1; ; k++) {
    const extra = k === 1 ? '' : `_${k}`;
    const head = root.slice(0, MAX_LENGTH - junta.length - extra.length).replace(/_+$/, '') || 'rol';
    const candidate = `${head}${extra}${junta}`;
    if (!taken.has(candidate) && !isProtectedRoleCode(candidate)) return candidate;
  }
}
