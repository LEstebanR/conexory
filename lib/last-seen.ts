import { sendWithoutBlocking } from "@/lib/after"
import { prisma } from "@/lib/prisma"

const REFRESH_AFTER_MS = 60 * 60 * 1000

// Raw SQL so it doesn't bump updatedAt, which the sitemap publishes as the
// profile's last change. Never throws: it's a metric, not part of the request.
export function touchLastSeen(userId: string, now: Date = new Date()): Promise<void> {
  const staleBefore = new Date(now.getTime() - REFRESH_AFTER_MS)
  return sendWithoutBlocking(async () => {
    try {
      await prisma.$executeRaw`
        UPDATE "users" SET "lastSeenAt" = ${now}
        WHERE "id" = ${userId} AND ("lastSeenAt" IS NULL OR "lastSeenAt" < ${staleBefore})`
    } catch (error) {
      console.error("[last-seen] could not update:", error)
    }
  })
}
