import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { MAX_PHOTO_BYTES, optimizePhoto, PhotoError, storePhoto } from "@/lib/property-photos"

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const form = await request.formData()
  const file = form.get("file") as File | null

  if (!file || !file.type.startsWith("image/")) {
    return NextResponse.json({ error: "Archivo inválido" }, { status: 400 })
  }

  if (file.size > MAX_PHOTO_BYTES) {
    return NextResponse.json({ error: "Máximo 20 MB por imagen" }, { status: 400 })
  }

  try {
    const jpeg = await optimizePhoto(Buffer.from(await file.arrayBuffer()))
    return NextResponse.json({ url: await storePhoto(session.user.id, jpeg) })
  } catch (error) {
    if (error instanceof PhotoError) return NextResponse.json({ error: error.message }, { status: 400 })
    throw error
  }
}
