import type { Prisma } from "@prisma/client"
import type { PropertyInput } from "@/lib/validations/property"

// The account the ChatGPT and Claude directory reviewers sign in with.
export const DEMO_ROLE = "demo"

export const REAL_USER = { role: { not: DEMO_ROLE } } satisfies Prisma.UserWhereInput

// Every public surface that lists properties across agents must start from this
// filter: the demo listings only open from their own link.
export const LISTED_PROPERTY = { published: true, user: REAL_USER } satisfies Prisma.PropertyWhereInput

export function isDemoAccount(user: { role: string }): boolean {
  return user.role === DEMO_ROLE
}

export type DemoCandidate = {
  role: string
  hasPassword: boolean
  hasSubscription: boolean
  propertyCount: number
}

// Restoring deletes every property in the account, so the first run only accepts
// one that is still empty; after that the demo role identifies it.
export function demoAccountProblem(candidate: DemoCandidate | null): string | null {
  if (!candidate) return "No existe una cuenta con ese correo. Créala primero en /register."
  if (!candidate.hasPassword) return "La cuenta no tiene contraseña: los revisores no pueden entrar con Google."
  if (candidate.hasSubscription) return "La cuenta tiene una suscripción, así que no es la de demostración."
  if (candidate.role === DEMO_ROLE) return null
  if (candidate.role !== "user") return `La cuenta tiene el rol "${candidate.role}", así que no es la de demostración.`
  if (candidate.propertyCount > 0) return "La cuenta ya tiene propiedades y no está marcada como demostración."
  return null
}

export type DemoPhoto = "balcony-view" | "living-room" | "dining-room" | "kitchen"

export type DemoProperty = {
  slug: string
  published: boolean
  photos: DemoPhoto[]
  visits: number
  shares: number
  whatsappClicks: number
  input: Omit<PropertyInput, "images">
}

const EMPTY = {
  neighborhood: "",
  area: "",
  landArea: "",
  bedrooms: "",
  bathrooms: "",
  parking: "",
  videoUrl: "",
}

// The review cases sent to OpenAI name some of these listings: the only house in
// Envigado, the only apartment in Chapinero, and none in Laureles, where they create one.
export const DEMO_PROPERTIES: DemoProperty[] = [
  {
    slug: "demo-apartamento-chapinero",
    published: true,
    photos: ["living-room", "dining-room", "kitchen", "balcony-view"],
    visits: 24,
    shares: 9,
    whatsappClicks: 5,
    input: {
      ...EMPTY,
      title: "Apartamento con balcón en Chapinero",
      type: "apartment",
      transactionType: "sale",
      price: "650000000",
      state: "Cundinamarca",
      city: "Bogotá D.C.",
      neighborhood: "Chapinero",
      area: "92",
      bedrooms: "3",
      bathrooms: "2",
      parking: "1",
      description:
        "Propiedad de demostración. Apartamento iluminado con balcón, cocina abierta y sala comedor amplia, cerca de parques y restaurantes.",
    },
  },
  {
    slug: "demo-casa-envigado",
    published: true,
    photos: ["dining-room", "kitchen"],
    visits: 11,
    shares: 4,
    whatsappClicks: 2,
    input: {
      ...EMPTY,
      title: "Casa en conjunto cerrado en Envigado",
      type: "house",
      transactionType: "sale",
      price: "690000000",
      state: "Antioquia",
      city: "Envigado",
      area: "180",
      landArea: "240",
      bedrooms: "4",
      bathrooms: "4",
      parking: "2",
      gatedCommunity: true,
      description: "Propiedad de demostración. Casa de dos pisos en conjunto cerrado, con patio y zona social.",
    },
  },
  {
    slug: "demo-oficina-poblado",
    published: true,
    photos: ["living-room", "balcony-view"],
    visits: 6,
    shares: 2,
    whatsappClicks: 1,
    input: {
      ...EMPTY,
      title: "Oficina tipo loft en El Poblado",
      type: "office",
      transactionType: "rent",
      price: "4800000",
      state: "Antioquia",
      city: "Medellín",
      neighborhood: "El Poblado",
      area: "75",
      bathrooms: "1",
      parking: "1",
      description: "Propiedad de demostración. Oficina abierta con techos altos y buena luz natural.",
    },
  },
  {
    slug: "demo-apartaestudio-granada",
    published: false,
    photos: ["kitchen", "living-room"],
    visits: 3,
    shares: 1,
    whatsappClicks: 0,
    input: {
      ...EMPTY,
      title: "Apartaestudio amoblado en Granada",
      type: "apartment",
      transactionType: "rent_furnished",
      price: "2600000",
      state: "Valle del Cauca",
      city: "Cali",
      neighborhood: "Granada",
      area: "42",
      bedrooms: "1",
      bathrooms: "1",
      description: "Propiedad de demostración. Apartaestudio amoblado, listo para habitar.",
    },
  },
  {
    slug: "demo-lote-rionegro",
    published: false,
    photos: ["balcony-view"],
    visits: 0,
    shares: 0,
    whatsappClicks: 0,
    input: {
      ...EMPTY,
      title: "Lote con vista verde en Rionegro",
      type: "lot",
      transactionType: "sale",
      price: "450000000",
      state: "Antioquia",
      city: "Rionegro",
      landArea: "1200",
      description: "Propiedad de demostración. Lote rodeado de árboles, con acceso por vía pavimentada.",
    },
  },
]
