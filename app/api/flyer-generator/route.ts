import { getSessionCookie } from "better-auth/cookies"
import type { NextRequest } from "next/server"
import { trackAnonymousEvent, trackEvent } from "@/lib/analytics"
import {
  SIGNUP_SOURCE_COOKIE,
  SIGNUP_SOURCE_COOKIE_OPTIONS,
  parseSignupSource,
  type SignupSource,
} from "@/lib/attribution"
import { getSession } from "@/lib/auth"
import { imageBufferAsDataUrl, renderFlyerJpeg } from "@/lib/flyer"
import {
  DEFAULT_ACCENT_COLOR,
  PUBLIC_FLYER_MAX_BODY_BYTES,
  PUBLIC_FLYER_MAX_INPUT_PIXELS,
  PUBLIC_FLYER_MAX_PHOTO_BYTES,
  PUBLIC_FLYER_WATERMARK_HEADER,
  flyerPhotoLimit,
} from "@/lib/flyer-options"
import {
  PublicFlyerSchema,
  publicFlyerInclude,
} from "@/lib/validations/public-flyer"

export const runtime = "nodejs"

function jsonError(error: string, status: number): Response {
  return Response.json({ error }, { status })
}

// Public, no sign-up: nothing is read from or written to the database or
// Blob for anonymous visitors, and uploaded photos only live in memory.
export async function POST(req: NextRequest): Promise<Response> {
  const length = Number(req.headers.get("content-length") ?? 0)
  if (length > PUBLIC_FLYER_MAX_BODY_BYTES) {
    return jsonError("Las fotos pesan demasiado. Usa menos fotos o imágenes más livianas.", 413)
  }

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return jsonError("No pudimos leer el formulario.", 400)
  }

  const fields = Object.fromEntries(
    [...form.entries()].filter((entry): entry is [string, string] => typeof entry[1] === "string")
  )
  const parsed = PublicFlyerSchema.safeParse(fields)
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Revisa los datos del formulario.", 400)
  }
  const input = parsed.data

  const files = form.getAll("photos").filter((v): v is File => v instanceof File && v.size > 0)
  if (files.length > flyerPhotoLimit(input.template)) {
    return jsonError(`Este formato admite máximo ${flyerPhotoLimit(input.template)} fotos.`, 400)
  }
  if (files.some((f) => f.size > PUBLIC_FLYER_MAX_PHOTO_BYTES || !f.type.startsWith("image/"))) {
    return jsonError("Alguna foto no es una imagen válida o pesa demasiado.", 400)
  }

  const photos = (
    await Promise.all(
      files.map(async (file, i) =>
        imageBufferAsDataUrl(Buffer.from(await file.arrayBuffer()), i === 0 ? 1400 : 800, PUBLIC_FLYER_MAX_INPUT_PIXELS)
      )
    )
  ).filter((p): p is string => p !== null)

  // Only look the session up when there's a cookie, so anonymous visits never
  // wake the Neon compute.
  const session = getSessionCookie(req) ? await getSession() : null
  const watermark = !session

  const jpeg = await renderFlyerJpeg({
    property: {
      title: input.title,
      type: input.type,
      transactionType: input.transactionType,
      price: input.price,
      city: input.city,
      neighborhood: input.neighborhood,
      area: input.area,
      landArea: null,
      bedrooms: input.bedrooms,
      bathrooms: input.bathrooms,
      parking: input.parking,
      gatedCommunity: input.gatedCommunity,
      description: input.description,
    },
    agent: { name: "", image: null, phone: input.phone },
    options: {
      template: input.template,
      highlight: input.highlight ?? undefined,
      include: publicFlyerInclude(input),
      accentColor: input.accentColor ?? DEFAULT_ACCENT_COLOR,
    },
    photos,
    publicPath: null,
    watermark,
  })

  const event = { template: input.template, watermark, photos: photos.length }
  if (session) await trackEvent(session.user.id, "flyer_tool_generated", event)
  else await trackAnonymousEvent("flyer_tool_generated", event)

  const response = new Response(new Uint8Array(jpeg), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      [PUBLIC_FLYER_WATERMARK_HEADER]: watermark ? "1" : "0",
    },
  })
  // First touch wins, same as the footer links handled in proxy.ts.
  if (!session && !parseSignupSource(req.cookies.get(SIGNUP_SOURCE_COOKIE)?.value)) {
    response.headers.append("Set-Cookie", signupSourceCookie("flyer_tool"))
  }
  return response
}

function signupSourceCookie(value: SignupSource): string {
  const { maxAge, path, secure } = SIGNUP_SOURCE_COOKIE_OPTIONS
  const attributes = [`Max-Age=${maxAge}`, `Path=${path}`, "HttpOnly", "SameSite=Lax", ...(secure ? ["Secure"] : [])]
  return [`${SIGNUP_SOURCE_COOKIE}=${value}`, ...attributes].join("; ")
}
