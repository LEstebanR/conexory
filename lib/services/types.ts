import type { prisma } from "@/lib/prisma"

export type Db = typeof prisma

export type Actor = { id: string; isPremium: boolean; role: string }

export type ServiceResult<T extends object = object> =
  | ({ success: true } & T)
  | { success: false; error: string }
