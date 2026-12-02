/**
 * Máscara única del DNI para toda respuesta de la API (usuarios, abonados, morosos y caja): deja visibles
 * los 4 primeros dígitos (0801-••••-•••••); 4 o menos se ocultan por completo. Sin dependencias a propósito.
 */
export function maskDni(dni: string): string {
  if (dni.length <= 4) return '•'.repeat(dni.length);
  return `${dni.slice(0, 4)}-••••-•••••`;
}
