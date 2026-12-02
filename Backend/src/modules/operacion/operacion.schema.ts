import { z } from 'zod';

// numeric(12,2), siempre texto: no se convierte dinero a coma flotante.
export const positiveMoney = z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/)
  .refine((value) => /[1-9]/.test(value), 'El monto debe ser mayor que cero')
  .transform((value) => {
    const [integer, fraction = ''] = value.split('.');
    return `${integer!.replace(/^0+(?=\d)/, '')}.${fraction.padEnd(2, '0')}`;
  });
export const isoDate = z.iso.date();
export const idSchema = z.number().int().positive().max(2147483647);
export const nullableText = z.string().nullable();
export const pageFields = {
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
};
export const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable().optional();