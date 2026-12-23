import type { prisma } from "@/lib/prisma"

export type Db = typeof prisma

export type Actor = { id: string; isPremium: boolean; role: string }

// plan_limit: a limit of the actor's plan (active properties or photos) blocks the change.
export type ServiceErrorCode = "plan_limit"

export type ServiceResult<T extends object = object> =
  | ({ success: true } & T)
  | { success: false; error: string; code?: ServiceErrorCode }
