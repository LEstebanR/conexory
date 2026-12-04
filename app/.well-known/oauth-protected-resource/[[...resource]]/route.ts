import { mcpProtectedResourceMetadata } from "@/lib/oauth"

export function GET(request: Request) {
  return Response.json(mcpProtectedResourceMetadata(new URL(request.url).origin), {
    headers: { "Cache-Control": "public, max-age=15, stale-while-revalidate=15" },
  })
}
