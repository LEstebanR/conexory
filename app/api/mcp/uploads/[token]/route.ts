import { stagePhoto, verifyUploadTicket } from "@/lib/mcp/photo-upload"
import { PhotoError } from "@/lib/property-photos"
import { reportError } from "@/lib/report-error"

function failure(status: number, error: string): Response {
  return Response.json({ error }, { status })
}

// Returns null as soon as the body stops matching the size the ticket was signed for.
async function readExactly(body: ReadableStream<Uint8Array> | null, size: number): Promise<Buffer | null> {
  const chunks: Uint8Array[] = []
  let received = 0
  if (body) {
    for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
      received += chunk.byteLength
      if (received > size) return null
      chunks.push(chunk)
    }
  }
  return received === size ? Buffer.concat(chunks) : null
}

// The signed URL is the whole credential: Claude sends the file without the user's token.
export async function PUT(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const ticket = await verifyUploadTicket(token)
  if (!ticket) return failure(403, "El link de subida no es válido o venció.")

  try {
    const bytes = await readExactly(request.body, ticket.size)
    if (!bytes) return failure(400, "El archivo no tiene el tamaño declarado.")
    await stagePhoto(ticket, bytes)
    return new Response(null, { status: 204 })
  } catch (error) {
    if (error instanceof PhotoError) return failure(415, error.message)
    await reportError("MCP photo upload failed", error, { userId: ticket.userId })
    return failure(500, "No pudimos guardar la foto.")
  }
}
