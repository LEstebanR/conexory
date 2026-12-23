// OpenAI checks that we own the domain by reading this token, and nothing else, in plain text.
export function openaiChallengeResponse(): Response {
  const token = process.env.OPENAI_APPS_CHALLENGE_TOKEN?.trim()
  if (!token) return new Response(null, { status: 404 })
  return new Response(token, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  })
}
