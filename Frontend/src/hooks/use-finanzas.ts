import { useModuloJunta } from "@/hooks/use-modulo"
import { categoriasRespuestaSchema, cuentasRespuestaSchema, mapeoRespuestaSchema, type Categoria } from "@/lib/modulos/contratos"

/** Cuentas de la junta con su saldo calculado desde el libro. */
export const useCuentas = (estado?: "activo" | "inactivo") =>
  useModuloJunta({ permiso: "finanzas.ver", sub: "/cuentas-bancarias", consulta: { estado }, schema: cuentasRespuestaSchema })

/** Categorías financieras (globales: no pertenecen a una junta). */
export const useCategorias = (tipo?: Categoria["tipo"], estado?: "activo" | "inactivo") =>
  useModuloJunta({ permiso: "finanzas.ver", sub: "/categorias-financieras", consulta: { tipo, estado }, schema: categoriasRespuestaSchema })

export const useMapeo = () =>
  useModuloJunta({ permiso: "finanzas.ver", sub: "/mapeo-cargo-categoria", schema: mapeoRespuestaSchema })
