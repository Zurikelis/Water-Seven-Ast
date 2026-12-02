# Video 3D de la landing — prompt y assets

- `prompt-video-landing-water7.md`: el prompt adaptado a Water 7, listo para pegar en Claude Code.
- `assets/`: todo lo que el video puede necesitar. Son copias; los originales siguen en `Frontend/public/`.

| Carpeta | Contenido | Uso en el video |
|---|---|---|
| `assets/logo/` | `water7-negro.svg`, `water7-blanco.svg`, `favicon.svg`; `logo-7-{negro,blanco,azul}-1024.png` (transparentes); `tile-logo-{claro,azul,oscuro}-512.png` (cuadrado redondeado con la «7») | Las 4 fichas del logo y la insignia de la tarjeta final |
| `assets/capturas/` | `dashboard-light.png`, `dashboard-dark.png` (2160×1350) | Maqueta del producto del hero |
| `assets/unicah/` | `unicah-negro.png`, `unicah-blanco.png` (512×512, transparentes) | Línea de crédito final (autoría de los alumnos, no patrocinio) |
| `assets/equipo/` | 11 fotos `.webp` (384×384) | Tarjetas del equipo (los 4 líderes se elevan) |
| `assets/fondos/` | `login-agua.jpg` | Foto de agua del login, por si se necesita una imagen de fondo |
| `assets/texturas/` | `cuadricula.png`, `rayado.png` | Texturas del diseño (cuadrícula del login, banda de rayado) |
| `assets/fuentes/` | Geist variable (`latin` y `latin-ext`, `.woff2`) y su licencia | Título del video |
| `assets/marca.json` | Paleta, textos, secciones y créditos | Referencia de marca |

**No incluido:** Instrument Serif (cola en cursiva): hay que descargarla de Google Fonts (licencia OFL). Tampoco hay pista de audio de 15 s: es opcional.

**Notas**
- Tema claro únicamente. La landing en vivo manda sobre las capturas si difieren.
- El MP4, las capturas y los archivos temporales del render deben quedar **fuera** del repositorio.
- Los créditos UNICAH son de autoría de los alumnos; nunca presentarlos como patrocinio.
