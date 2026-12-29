import { z } from "zod"
import { del } from "@vercel/blob"
import { prisma } from "@/lib/prisma"
import { invalidatePublicListings } from "@/lib/public-cache"
import { ensureAgentSlug } from "@/lib/agent-slug"
import { HEX_COLOR_REGEX } from "@/lib/flyer-options"
import { sanitizePhoneInput } from "@/lib/phone"
import { normalizeSocialHandle, type SocialNetwork } from "@/lib/social"
import type { Db, ServiceResult } from "./types"

// Accepts a pasted profile URL (hence the generous raw length) and stores
// only the bare handle.
const socialHandle = (network: SocialNetwork) =>
  z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((value) => normalizeSocialHandle(network, value))
    .refine((value) => !value || value.length <= 100, { message: "Revisa tus redes sociales: el usuario quedó muy largo." })

const ProfileSchema = z.object({
  name: z.string().trim().min(1, "El nombre no puede estar vacío.").max(80, "Máximo 80 caracteres."),
  image: z.string().optional().or(z.literal("")),
  previousImage: z.string().optional().or(z.literal("")),
  location: z.string().trim().max(80, "Máximo 80 caracteres.").optional().or(z.literal("")),
  bio: z.string().trim().max(300, "Máximo 300 caracteres.").optional().or(z.literal("")),
  bioEn: z.string().trim().max(300, "Máximo 300 caracteres.").optional().or(z.literal("")),
  phone: z.string().trim().max(15, "Máximo 15 caracteres.").optional().or(z.literal("")),
  phoneIsWhatsapp: z.enum(["true", "false"]).optional(),
  instagram: socialHandle("instagram"),
  facebook: socialHandle("facebook"),
  tiktok: socialHandle("tiktok"),
  linkedin: socialHandle("linkedin"),
  youtube: socialHandle("youtube"),
  brandColor: z.string().trim().regex(HEX_COLOR_REGEX, "Color inválido."),
})

export async function updateProfile(
  userId: string,
  input: unknown,
  db: Db = prisma,
): Promise<ServiceResult> {
  const parsed = ProfileSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Datos inválidos." }
  }

  const { name, image, previousImage, location, bio, bioEn, phone, phoneIsWhatsapp,
    instagram, facebook, tiktok, linkedin, youtube, brandColor } = parsed.data
  // Defense in depth: the settings form already sanitizes as the agent
  // types, but this runs regardless of client JS so a stray "+57" can never
  // reach the DB and break wa.me links.
  const sanitizedPhone = phone ? sanitizePhoneInput(phone) : ""

  if (previousImage && previousImage !== image && previousImage.includes("blob.vercel-storage.com")) {
    await del(previousImage).catch(() => null)
  }

  await db.user.update({
    where: { id: userId },
    data: {
      name,
      image: image || null,
      location: location || null,
      bio: bio || null,
      bioEn: bioEn || null,
      phone: sanitizedPhone || null,
      phoneIsWhatsapp: phoneIsWhatsapp === "true",
      instagram,
      facebook,
      tiktok,
      linkedin,
      youtube,
      brandColor,
    },
  })

  invalidatePublicListings()

  return { success: true }
}

const LOCAL_PHONE_LENGTH = 10

export const OptionalWhatsappSchema = z
  .string()
  .max(20, "Revisa tu WhatsApp: escribe solo los 10 dígitos.")
  .transform(sanitizePhoneInput)
  .refine((digits) => digits === "" || digits.length === LOCAL_PHONE_LENGTH, {
    message: "Revisa tu WhatsApp: escribe los 10 dígitos, sin +57. Ej: 3001234567",
  })

// Only fills an empty phone: the property form asks for it when the agent has
// none, and must never overwrite a number saved meanwhile from settings.
export async function saveWhatsappIfMissing(userId: string, phone: string, db: Db = prisma): Promise<boolean> {
  const { count } = await db.user.updateMany({
    where: { id: userId, OR: [{ phone: null }, { phone: "" }] },
    data: { phone, phoneIsWhatsapp: true },
  })
  if (count > 0) invalidatePublicListings()
  return count > 0
}

export async function updateBrandColor(
  userId: string,
  color: string,
  db: Db = prisma,
): Promise<ServiceResult> {
  const parsed = z.string().trim().regex(HEX_COLOR_REGEX).safeParse(color)
  if (!parsed.success) return { success: false, error: "Color inválido." }

  await db.user.update({
    where: { id: userId },
    data: { brandColor: parsed.data },
  })

  return { success: true }
}

export async function toggleProfilePublished(
  user: { id: string; name: string },
  db: Db = prisma,
): Promise<ServiceResult<{ published: boolean }>> {
  await ensureAgentSlug(user.id, user.name, db)

  const current = await db.user.findUnique({
    where: { id: user.id },
    select: { profilePublished: true },
  })
  const published = !current?.profilePublished

  await db.user.update({
    where: { id: user.id },
    data: { profilePublished: published },
  })

  invalidatePublicListings()

  return { success: true, published }
}
