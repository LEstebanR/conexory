import { z } from "zod"
import {
  FLYER_HIGHLIGHT_MAX_LENGTH,
  HEX_COLOR_REGEX,
  PUBLIC_FLYER_TEMPLATE_IDS,
  type FlyerInfo,
} from "@/lib/flyer-options"
import { PROPERTY_TYPE_IDS, TRANSACTION_TYPE_IDS } from "@/lib/property-types"

// Under Vercel's 4.5 MB request body limit for functions.
export const PUBLIC_FLYER_MAX_BODY_BYTES = 4_400_000

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null)

const optionalInt = z
  .string()
  .optional()
  .refine((v) => !v || /^\d{1,4}$/.test(v), { message: "Usa solo números enteros (por ejemplo: 2)." })
  .transform((v) => (v ? parseInt(v, 10) : null))

const optionalArea = z
  .string()
  .optional()
  .refine((v) => !v || (/^\d{1,7}(\.\d{1,2})?$/.test(v) && parseFloat(v) > 0), {
    message: "Escribe solo números mayores a 0 (por ejemplo: 65).",
  })
  .transform((v) => (v ? parseFloat(v) : null))

export const PublicFlyerSchema = z.object({
  template: z.enum(PUBLIC_FLYER_TEMPLATE_IDS, { error: "Elige un formato." }),
  title: z
    .string()
    .trim()
    .min(3, "Escríbele un título a la propiedad (mínimo 3 caracteres).")
    .max(120, "El título quedó muy largo, déjalo en máximo 120 caracteres."),
  type: z.enum(PROPERTY_TYPE_IDS, { error: "Elige el tipo de propiedad." }),
  transactionType: z.enum(TRANSACTION_TYPE_IDS, { error: "Elige el tipo de operación." }),
  price: z
    .string()
    .regex(/^\d+$/, "Escribe el precio solo con números, sin puntos ni símbolos.")
    .transform(Number)
    .refine((n) => n > 0, { message: "Ingresa un precio mayor a $0." })
    .refine((n) => n <= 9_999_999_999_999, { message: "Ese precio parece demasiado alto, revísalo." }),
  city: z
    .string()
    .trim()
    .min(2, "Escribe la ciudad de la propiedad.")
    .max(100, "El nombre de la ciudad quedó muy largo."),
  neighborhood: optionalText(100),
  area: optionalArea,
  bedrooms: optionalInt,
  bathrooms: optionalInt,
  parking: optionalInt,
  gatedCommunity: z
    .string()
    .optional()
    .transform((v) => v === "on" || v === "true"),
  description: optionalText(1000),
  highlight: optionalText(FLYER_HIGHLIGHT_MAX_LENGTH),
  phone: z
    .string()
    .optional()
    .transform((v) => v?.replace(/\D/g, "") ?? "")
    .refine((v) => v === "" || /^\d{7,10}$/.test(v), { message: "Escribe un teléfono de 7 a 10 dígitos." })
    .transform((v) => v || null),
  accentColor: z.string().regex(HEX_COLOR_REGEX).optional().catch(undefined),
})

export type PublicFlyerInput = z.output<typeof PublicFlyerSchema>

export function publicFlyerInclude(input: Pick<PublicFlyerInput, "description" | "phone">): FlyerInfo[] {
  const include: FlyerInfo[] = ["precio", "caracteristicas"]
  if (input.description) include.push("descripcion")
  if (input.phone) include.push("contacto")
  return include
}

