// Loads (or restores) the sample listings of the directory reviewers' account.
// Usage and recovery steps: docs/demo-account.md
import { readFile } from "node:fs/promises"
import path from "node:path"
import { del, list, put } from "@vercel/blob"
import { DEMO_PROPERTIES, DEMO_ROLE, demoAccountProblem, type DemoProperty } from "@/lib/demo-account"
import { prisma } from "@/lib/prisma"
import { readMetrics } from "@/lib/property-metrics"
import { PropertySchema } from "@/lib/validations/property"

const DAY_MS = 24 * 60 * 60 * 1000
const UPLOAD_TIMEOUT_MS = 20_000

function fail(message: string): never {
  console.error(`✗ ${message}`)
  process.exit(1)
}

async function findAccount(email: string) {
  return prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      role: true,
      accounts: { where: { providerId: "credential", password: { not: null } }, select: { id: true } },
      subscription: { select: { id: true } },
      _count: { select: { properties: true } },
    },
  })
}

// Fixed paths, so restoring overwrites the photos instead of piling up copies.
// Each listing gets its own, because deleting a property deletes its photos.
// One at a time and with a timeout: parallel uploads have stalled for good.
async function uploadPhotos(folder: string, property: DemoProperty): Promise<string[]> {
  const urls: string[] = []
  for (const photo of property.photos) {
    const bytes = await readFile(path.join(process.cwd(), "public/marketing/listing", `${photo}.jpg`))
    const blob = await put(`${folder}${property.slug}-${photo}.jpg`, bytes, {
      access: "public",
      contentType: "image/jpeg",
      allowOverwrite: true,
      abortSignal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    })
    urls.push(blob.url)
  }
  return urls
}

async function deleteOtherPhotos(folder: string, keep: Set<string>) {
  let cursor: string | undefined
  const leftovers: string[] = []
  do {
    const page = await list({ prefix: folder, cursor })
    leftovers.push(...page.blobs.map((blob) => blob.url).filter((url) => !keep.has(url)))
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
  if (leftovers.length > 0) await del(leftovers)
  return leftovers.length
}

async function restore(userId: string) {
  const folder = `properties/${userId}/`
  const now = Date.now()
  const rows = []
  for (const [index, property] of DEMO_PROPERTIES.entries()) {
    const images = await uploadPhotos(folder, property)
    rows.push({
      property,
      images,
      data: {
        ...PropertySchema.parse({ ...property.input, images }),
        id: property.slug,
        slug: property.slug,
        userId,
        published: property.published,
        shares: property.shares,
        metrics: readMetrics({ whatsapp: property.whatsappClicks }),
        createdAt: new Date(now - (index + 1) * DAY_MS),
      },
    })
  }
  const visits = rows.flatMap(({ property }) =>
    Array.from({ length: property.visits }, (_, i) => ({
      propertyId: property.slug,
      createdAt: new Date(now - (i % 14) * DAY_MS),
    })),
  )

  await prisma.$transaction([
    prisma.property.deleteMany({ where: { userId } }),
    prisma.user.update({
      where: { id: userId },
      data: {
        name: "Agente de demostración",
        role: DEMO_ROLE,
        emailVerified: true,
        isPremium: true,
        premiumUntil: null,
        lifecycleEmailsOptOut: true,
        profilePublished: false,
        onboarding: {
          welcomeModalSeen: true,
          dashboardTourCompleted: true,
          firstPropertyCreated: true,
          firstPropertyShared: true,
        },
      },
    }),
    prisma.property.createMany({ data: rows.map((row) => row.data) }),
    prisma.propertyVisit.createMany({ data: visits }),
  ])

  return deleteOtherPhotos(folder, new Set(rows.flatMap((row) => row.images)))
}

const email = process.env.DEMO_ACCOUNT_EMAIL?.trim().toLowerCase()
if (!email) fail("Falta DEMO_ACCOUNT_EMAIL.")
if (!process.env.DATABASE_URL) fail("Falta DATABASE_URL.")

const account = await findAccount(email)
const problem = demoAccountProblem(
  account && {
    role: account.role,
    hasPassword: account.accounts.length > 0,
    hasSubscription: account.subscription !== null,
    propertyCount: account._count.properties,
  },
)
if (problem || !account) fail(problem ?? "Cuenta no encontrada.")

console.log(`Base de datos: ${new URL(process.env.DATABASE_URL).hostname}`)
console.log(`Se borran ${account._count.properties} propiedades y se cargan ${DEMO_PROPERTIES.length}.`)

if (!process.argv.includes("--apply")) {
  console.log("Simulación: no se cambió nada. Repite con --apply para aplicarlo.")
  process.exit(0)
}
if (!process.env.BLOB_READ_WRITE_TOKEN) fail("Falta BLOB_READ_WRITE_TOKEN para subir las fotos.")

const removed = await restore(account.id)
console.log(`✓ Cuenta de demostración lista (${removed} fotos anteriores borradas).`)
process.exit(0)
