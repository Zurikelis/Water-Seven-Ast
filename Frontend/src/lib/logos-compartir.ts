/**
 * Logos de las apps del diálogo de compartir (trazos SVG y colores de la marca, tomados de Simple Icons —dominio público— y de
 * SVG Repo). Se dibujan sin alterarlos. Las opciones sin marca (Correo, Mensajes, Más) usan un ícono genérico.
 *  - `glifo`: logo de un solo color que se dibuja en blanco sobre un círculo del color de la marca.
 *  - `disco`: la marca ya es un disco con su figura recortada: se dibuja del color de la marca sobre un círculo blanco.
 *  - `multicolor`: varias formas de colores propios sobre un círculo blanco.
 */
export type LogoMarca =
  | { nombre: string; tipo: "glifo"; color: string; trazo: string }
  | { nombre: string; tipo: "disco"; color: string; trazo: string }
  | { nombre: string; tipo: "multicolor"; viewBox: string; formas: { d: string; fill: string }[] }

export const LOGO_WHATSAPP: LogoMarca = {
  nombre: "WhatsApp",
  tipo: "glifo",
  color: "#25D366",
  trazo: "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z",
}

export const LOGO_TELEGRAM: LogoMarca = {
  nombre: "Telegram",
  tipo: "disco",
  color: "#26A5E4",
  trazo: "M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z",
}

/** Gmail: la «M» con sus cuatro colores (sin el fondo del archivo original); el recuadro se recorta a la figura. */
export const LOGO_GMAIL: LogoMarca = {
  nombre: "Gmail",
  tipo: "multicolor",
  viewBox: "66 120 380 300",
  formas: [
    { d: "M158 391v-142l-82-63V361q0 30 30 30", fill: "#4285f4" },
    { d: "M 154 248l102 77l102-77v-98l-102 77l-102-77", fill: "#ea4335" },
    { d: "M354 391v-142l82-63V361q0 30-30 30", fill: "#34a853" },
    { d: "M76 188l82 63v-98l-30-23c-27-21-52 0-52 26", fill: "#c5221f" },
    { d: "M436 188l-82 63v-98l30-23c27-21 52 0 52 26", fill: "#fbbc04" },
  ],
}

/** Ícono de copiar (dos hojas), de SVG Repo; se dibuja con el color del texto para que siga el tema claro u oscuro. */
export const ICONO_COPIAR = {
  hoja: "M6 11C6 8.17157 6 6.75736 6.87868 5.87868C7.75736 5 9.17157 5 12 5H15C17.8284 5 19.2426 5 20.1213 5.87868C21 6.75736 21 8.17157 21 11V16C21 18.8284 21 20.2426 20.1213 21.1213C19.2426 22 17.8284 22 15 22H12C9.17157 22 7.75736 22 6.87868 21.1213C6 20.2426 6 18.8284 6 16V11Z",
  atras: "M6 19C4.34315 19 3 17.6569 3 16V10C3 6.22876 3 4.34315 4.17157 3.17157C5.34315 2 7.22876 2 11 2H15C16.6569 2 18 3.34315 18 5",
} as const
