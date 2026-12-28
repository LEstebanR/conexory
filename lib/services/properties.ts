import { del } from "@vercel/blob"
import { prisma } from "@/lib/prisma"
import { invalidatePublicListings } from "@/lib/public-cache"
import { PropertySchema, type PropertyInput } from "@/lib/validations/property"
import { propertyLimit, photoLimit, pinnedLimit, hasProAccess, PRO_PHOTO_LIMIT, PRO_PROPERTY_LIMIT } from "@/lib/plans"
import { setOnboardingFlag } from "@/lib/onboarding-server"
import { trackEvent } from "@/lib/analytics"
import { notifyIfReachedFreeLimit } from "@/lib/lifecycle"
import { optimizePhoto, PhotoError, storePhoto } from "@/lib/property-photos"
import { reportError } from "@/lib/report-error"
import type { Actor, Db, ServiceResult } from "./types"

const SLUG_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789"

async function generateUniqueSlug(db: Db): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const slug = Array.from({ length: 7 }, () =>
      SLUG_CHARS[Math.floor(Math.random() * SLUG_CHARS.length)]
    ).join("")
    const existing = await db.property.findUnique({ where: { slug } })
    if (!existing) return slug
  }
  throw new Error("No se pudo generar un slug único")
}

function proLimitReachedError(limit: number) {
  return `Has alcanzado el máximo de ${limit} propiedades activas de tu plan Pro. Contáctanos para un plan personalizado.`
}

type ValidatedProperty =
  | { success: true; data: ReturnType<typeof PropertySchema.parse> }
  | { success: false; error: string }

function validateProperty(
  actor: Actor,
  input: PropertyInput,
  { checkPhotoLimit = true }: { checkPhotoLimit?: boolean } = {},
): ValidatedProperty {
  const parsed = PropertySchema.safeParse(input)
  if (!parsed.success) return { success: false, error: parsed.error.issues[0].message }
  if (!checkPhotoLimit) return { success: true, data: parsed.data }

  const maxPhotos = photoLimit(hasProAccess(actor))
  if (parsed.data.images.length > maxPhotos) {
    return { success: false, error: `Tu plan permite máximo ${maxPhotos} fotos por propiedad.` }
  }
  return { success: true, data: parsed.data }
}

function editableFields(data: ReturnType<typeof PropertySchema.parse>) {
  return {
    title: data.title,
    titleEn: data.titleEn,
    type: data.type,
    transactionType: data.transactionType,
    price: data.price,
    state: data.state,
    city: data.city,
    neighborhood: data.neighborhood,
    area: data.area,
    landArea: data.landArea,
    gatedCommunity: data.gatedCommunity,
    bedrooms: data.bedrooms,
    bathrooms: data.bathrooms,
    parking: data.parking,
    description: data.description,
    descriptionEn: data.descriptionEn,
    englishAvailable: data.englishAvailable,
    images: data.images,
    videoUrl: data.videoUrl,
    latitude: data.latitude ?? null,
    longitude: data.longitude ?? null,
    showContact: data.showContact,
  }
}

export async function findOwnedProperty(userId: string, propertyId: string, db: Db = prisma) {
  return db.property.findFirst({
    where: { id: propertyId, userId },
    select: {
      id: true,
      slug: true,
      published: true,
      title: true,
      titleEn: true,
      type: true,
      transactionType: true,
      price: true,
      state: true,
      city: true,
      neighborhood: true,
      area: true,
      landArea: true,
      gatedCommunity: true,
      bedrooms: true,
      bathrooms: true,
      parking: true,
      description: true,
      descriptionEn: true,
      englishAvailable: true,
      images: true,
      videoUrl: true,
      latitude: true,
      longitude: true,
      showContact: true,
    },
  })
}

export type OwnedProperty = NonNullable<Awaited<ReturnType<typeof findOwnedProperty>>>

export async function createProperty(
  actor: Actor,
  input: PropertyInput,
  db: Db = prisma,
): Promise<ServiceResult<{ id: string; slug: string }>> {
  const validated = validateProperty(actor, input)
  if (!validated.success) return validated

  const proAccess = hasProAccess(actor)
  const limit = propertyLimit(proAccess)
  const activeCount = await db.property.count({
    where: { userId: actor.id, published: true },
  })
  if (activeCount >= limit) {
    return {
      success: false,
      code: "plan_limit",
      error: proAccess
        ? proLimitReachedError(limit)
        : `Has alcanzado el límite de ${limit} propiedades activas del plan gratuito. Actualiza a Pro para publicar hasta ${PRO_PROPERTY_LIMIT} propiedades.`,
    }
  }

  const slug = await generateUniqueSlug(db)
  const property = await db.property.create({
    data: { slug, userId: actor.id, ...editableFields(validated.data) },
  })

  invalidatePublicListings()

  // Best-effort: a flag-write failure must not fail the (already committed) create.
  const isFirstProperty = await setOnboardingFlag(actor.id, "firstPropertyCreated").catch(() => false)
  if (isFirstProperty) await trackEvent(actor.id, "first_property_created")
  await notifyIfReachedFreeLimit(actor.id, activeCount + 1, proAccess)

  return { success: true, id: property.id, slug }
}

export async function updateProperty(
  actor: Actor,
  propertyId: string,
  input: PropertyInput,
  db: Db = prisma,
): Promise<ServiceResult> {
  const validated = validateProperty(actor, input)
  if (!validated.success) return validated

  const current = await db.property.findUnique({
    where: { id: propertyId, userId: actor.id },
    select: { price: true },
  })

  const newPrice = validated.data.price
  const previousPrice =
    current && Number(newPrice) < Number(current.price) ? current.price : null

  await db.property.update({
    where: { id: propertyId, userId: actor.id },
    data: { ...editableFields(validated.data), previousPrice },
  })

  invalidatePublicListings()

  return { success: true }
}

export function propertyInputFrom(property: OwnedProperty): PropertyInput {
  const text = (v: string | null) => v ?? ""
  const number = (v: number | null) => (v == null ? "" : String(v))
  return {
    title: property.title,
    titleEn: text(property.titleEn),
    type: property.type,
    transactionType: text(property.transactionType),
    price: Math.round(property.price.toNumber()).toString(),
    state: text(property.state),
    city: property.city,
    neighborhood: text(property.neighborhood),
    area: number(property.area),
    landArea: number(property.landArea),
    gatedCommunity: property.gatedCommunity,
    bedrooms: number(property.bedrooms),
    bathrooms: number(property.bathrooms),
    parking: number(property.parking),
    description: text(property.description),
    descriptionEn: text(property.descriptionEn),
    englishAvailable: property.englishAvailable,
    images: property.images,
    videoUrl: text(property.videoUrl),
    latitude: property.latitude,
    longitude: property.longitude,
    showContact: property.showContact,
  }
}

// Writes only the fields in the patch, so a partial edit (e.g. from the MCP
// connector) can't overwrite what changed elsewhere since it was read. The
// whole property is still validated, as the patch may break a cross-field rule.
export async function patchProperty(
  actor: Actor,
  propertyId: string,
  patch: Partial<PropertyInput>,
  db: Db = prisma,
): Promise<ServiceResult> {
  const current = await findOwnedProperty(actor.id, propertyId, db)
  if (!current) return { success: false, error: "Propiedad no encontrada" }

  // A downgraded agent may keep more photos than their plan allows; editing other
  // fields must still work, so the photo limit only applies to gallery changes.
  const validated = validateProperty(
    actor,
    { ...propertyInputFrom(current), ...patch },
    { checkPhotoLimit: patch.images !== undefined },
  )
  if (!validated.success) return validated

  const fields = editableFields(validated.data)
  const changed = Object.fromEntries(
    Object.entries(fields).filter(([key]) => key in patch && patch[key as keyof PropertyInput] !== undefined),
  ) as Partial<typeof fields>

  const oldPrice = current.price.toNumber()
  const newPrice = changed.price
  const priceChanged = newPrice !== undefined && Number(newPrice) !== oldPrice
  if (!priceChanged) delete changed.price
  if (Object.keys(changed).length === 0) return { success: true }

  await db.property.update({
    where: { id: propertyId, userId: actor.id },
    data: {
      ...changed,
      ...(priceChanged && { previousPrice: Number(newPrice) < oldPrice ? current.price : null }),
    },
  })

  invalidatePublicListings()

  return { success: true }
}

type AddedPhoto = { url: string; photos: number; remaining: number }

// Several photos can be added at once, so the gallery is only replaced if it's
// still the one that was read; otherwise it's read again and the limit rechecked.
async function attachPhoto(
  userId: string,
  propertyId: string,
  url: string,
  { setAsCover, limit }: { setAsCover: boolean; limit: number },
  db: Db,
): Promise<ServiceResult<AddedPhoto>> {
  const attached = (images: string[]): ServiceResult<AddedPhoto> => ({
    success: true,
    url,
    photos: images.length,
    remaining: limit - images.length,
  })

  for (let attempt = 0; attempt < PRO_PHOTO_LIMIT; attempt++) {
    const property = await db.property.findFirst({ where: { id: propertyId, userId }, select: { images: true } })
    if (!property) return { success: false, error: "Propiedad no encontrada" }
    // The client retries dropped connections, so an update that did commit can come back as 0 rows.
    if (property.images.includes(url)) return attached(property.images)
    if (property.images.length >= limit) return photoLimitReached(limit)

    const images = setAsCover ? [url, ...property.images] : [...property.images, url]
    const { count } = await db.property.updateMany({
      where: { id: propertyId, userId, images: { equals: property.images } },
      data: { images },
    })
    if (count === 1) return attached(images)
  }
  return { success: false, error: "La galería cambió mientras subíamos la foto. Inténtalo de nuevo." }
}

export function photoLimitReached(limit: number): { success: false; error: string; code: "plan_limit" } {
  return {
    success: false,
    code: "plan_limit",
    error: `Tu plan permite máximo ${limit} fotos por propiedad y esta ya las tiene. Borra una desde Conexory para agregar otra.`,
  }
}

export async function addPropertyPhoto(
  actor: Actor,
  propertyId: string,
  loadPhoto: () => Promise<Uint8Array>,
  { setAsCover = false }: { setAsCover?: boolean } = {},
  db: Db = prisma,
): Promise<ServiceResult<AddedPhoto>> {
  const limit = photoLimit(hasProAccess(actor))
  const property = await db.property.findFirst({
    where: { id: propertyId, userId: actor.id },
    select: { images: true },
  })
  if (!property) return { success: false, error: "Propiedad no encontrada" }
  if (property.images.length >= limit) return photoLimitReached(limit)

  let jpeg: Buffer
  try {
    jpeg = await optimizePhoto(await loadPhoto())
  } catch (error) {
    if (error instanceof PhotoError) return { success: false, error: error.message }
    throw error
  }

  const url = await storePhoto(actor.id, jpeg)
  let attached = false
  try {
    const result = await attachPhoto(actor.id, propertyId, url, { setAsCover, limit }, db)
    attached = result.success
    if (attached) invalidatePublicListings()
    return result
  } finally {
    if (!attached) await del(url).catch((error) => reportError("Orphan property photo not deleted", error, { url }))
  }
}

export async function setPublished(
  actor: Actor,
  propertyId: string,
  published: boolean,
  db: Db = prisma,
): Promise<ServiceResult> {
  const proAccess = hasProAccess(actor)
  let activeCountAfter = 0
  if (published) {
    const limit = propertyLimit(proAccess)
    const activeCount = await db.property.count({
      where: { userId: actor.id, published: true, id: { not: propertyId } },
    })
    activeCountAfter = activeCount + 1
    if (activeCount >= limit) {
      return {
        success: false,
        code: "plan_limit",
        error: proAccess
          ? proLimitReachedError(limit)
          : `Has alcanzado el límite de ${limit} propiedades activas del plan gratuito. Actualiza a Pro para activar más.`,
      }
    }
  }

  await db.property.update({
    where: { id: propertyId, userId: actor.id },
    data: { published },
  })

  invalidatePublicListings()

  if (published) await notifyIfReachedFreeLimit(actor.id, activeCountAfter, proAccess)

  return { success: true }
}

export async function togglePinned(
  actor: Actor,
  propertyId: string,
  db: Db = prisma,
): Promise<ServiceResult<{ pinned: boolean }>> {
  const property = await db.property.findUnique({
    where: { id: propertyId, userId: actor.id },
    select: { pinnedAt: true },
  })
  if (!property) return { success: false, error: "Propiedad no encontrada" }

  const willPin = property.pinnedAt == null

  if (willPin) {
    const limit = pinnedLimit()
    const pinnedCount = await db.property.count({
      where: { userId: actor.id, pinnedAt: { not: null }, id: { not: propertyId } },
    })
    if (pinnedCount >= limit) {
      return {
        success: false,
        error: `Ya tienes ${limit} propiedades fijadas. Desfija una para fijar esta.`,
      }
    }
  }

  await db.property.update({
    where: { id: propertyId, userId: actor.id },
    data: { pinnedAt: willPin ? new Date() : null },
  })

  invalidatePublicListings()

  return { success: true, pinned: willPin }
}

export async function setShowContact(
  actor: Actor,
  propertyId: string,
  showContact: boolean,
  db: Db = prisma,
): Promise<ServiceResult> {
  await db.property.update({
    where: { id: propertyId, userId: actor.id },
    data: { showContact },
  })
  invalidatePublicListings()
  return { success: true }
}

export async function deleteProperty(
  actor: Actor,
  propertyId: string,
  db: Db = prisma,
): Promise<ServiceResult> {
  const property = await db.property.findUnique({
    where: { id: propertyId, userId: actor.id },
    select: { images: true },
  })
  if (!property) return { success: false, error: "Propiedad no encontrada" }

  if (property.images.length > 0) {
    await del(property.images)
  }

  await db.property.delete({
    where: { id: propertyId, userId: actor.id },
  })
  invalidatePublicListings()

  return { success: true }
}
