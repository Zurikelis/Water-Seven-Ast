# Reglas del proyecto

## Componentes de UI

- **No se crean componentes propios de UI.** Todo componente de interfaz (botones, inputs, tablas, diálogos, tarjetas, sidebar, etc.) se extrae de shadcn/ui.
- Antes de escribir cualquier UI, buscar el componente en shadcn: `npx shadcn@latest search` / `docs <componente>`, y agregarlo con `npx shadcn@latest add <componente>`.
- Si hace falta algo más complejo, componer componentes shadcn existentes (por ejemplo, Tabs + Card + Input) o usar un bloque de shadcn (`npx shadcn@latest add <bloque>`), en lugar de construirlo desde cero.
- No modificar los archivos de `src/components/ui/` salvo que sea indispensable; preferir variantes y props existentes.
- Usar colores semánticos (`bg-primary`, `text-muted-foreground`), nunca valores sueltos como `bg-blue-500`.
- Las páginas y layouts (`src/pages`, `src/layouts`) solo ensamblan componentes de shadcn; no definen elementos de UI nuevos.
