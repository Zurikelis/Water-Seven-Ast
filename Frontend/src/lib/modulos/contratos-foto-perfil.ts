import { z } from "zod"
export const fotoPerfilSchema = z.object({ url: z.url(), expiraEn: z.iso.datetime({ offset: true }) })
export const fotoGuardadaSchema = fotoPerfilSchema.extend({ actualizadaEn: z.iso.datetime({ offset: true }) })
