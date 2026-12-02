// Regenera docs/solicitudes/INDICE.md a partir de las solicitudes (RULES §5, trazabilidad de solicitudes).
// Solo lee los .md de cada carril y escribe INDICE.md. No toca nada más. Uso, desde la raíz del repositorio:
//   node docs/solicitudes/generar-indice.mjs
// La sección «Mapa de nombres viejos a nuevos» de INDICE.md se conserva tal cual (se edita a mano).
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = dirname(fileURLToPath(import.meta.url));
const salida = join(base, 'INDICE.md');
const carriles = [
  ['dba', 'Para DBA'],
  ['backend', 'Para Backend'],
  ['frontend', 'Para Frontend'],
  ['qa', 'Para QA'],
  ['docs-ci', 'Para Docs/CI'],
];
const marcaMapa = '## Mapa de nombres viejos a nuevos';

const campo = (texto, nombre) => {
  const m = texto.match(new RegExp(`^- ${nombre}:\\s*(.*)$`, 'mi'));
  return m ? m[1].replace(/\r/g, '').trim() : '';
};
const corto = (valor) => valor.replace(/[.\s]+$/, '').split(/\s+[—(]/)[0].trim();
const celda = (valor) => valor.replace(/\|/g, '\\|');

let mapa = `${marcaMapa}\n| Nombre anterior | Ahora |\n|---|---|\n`;
if (existsSync(salida)) {
  const previo = readFileSync(salida, 'utf8').replace(/\r\n/g, '\n');
  const pos = previo.indexOf(marcaMapa);
  if (pos >= 0) mapa = previo.slice(pos).trimEnd() + '\n';
}

const hoy = new Date().toLocaleDateString('sv-SE');
let md = `# Índice de solicitudes de traspaso\n\nActualizado: ${hoy}. Generado con \`node docs/solicitudes/generar-indice.mjs\`. Regla: RULES §5 (trazabilidad de solicitudes). El nombre del archivo no cambia; el estado vive en la línea \`Estado:\` de cada solicitud. Estados: \`pendiente\`, \`en curso\`, \`atendida\`, \`rechazada\`.\n\n`;
const resumen = {};

for (const [carpeta, titulo] of carriles) {
  const dir = join(base, carpeta);
  const archivos = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')).sort() : [];
  md += `## ${titulo}\n`;
  if (archivos.length === 0) {
    md += 'Sin solicitudes.\n\n';
    continue;
  }
  md += '| Archivo | Fecha | Urgencia | Estado | Resolución |\n|---|---|---|---|---|\n';
  for (const f of archivos) {
    const texto = readFileSync(join(dir, f), 'utf8');
    const estado = corto(campo(texto, 'Estado')) || '(sin estado)';
    const fecha = f.slice(0, 10);
    resumen[estado] = (resumen[estado] ?? 0) + 1;
    md += `| \`${carpeta}/${f}\` | ${fecha} | ${celda(corto(campo(texto, 'Urgencia')) || '—')} | ${celda(estado)} | ${celda(campo(texto, 'Resolución') || '—')} |\n`;
  }
  md += '\n';
}

md += '## Resumen por estado\n' + Object.entries(resumen).map(([e, n]) => `- ${e}: ${n}`).join('\n') + '\n\n';
md += mapa;
writeFileSync(salida, md, 'utf8');
console.log('INDICE.md actualizado:', JSON.stringify(resumen));
