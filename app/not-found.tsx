import type { Metadata } from "next"
import { PageNotFound } from "@/components/not-found-shell"

export const metadata: Metadata = {
  title: "Página no encontrada",
  description: "La página que buscas no existe o fue movida.",
  openGraph: {
    title: { absolute: "Página no encontrada — Conexory" },
    description: "La página que buscas no existe o fue movida.",
    locale: "es_CO",
    siteName: "Conexory",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: { absolute: "Página no encontrada — Conexory" },
    description: "La página que buscas no existe o fue movida.",
  },
}

// Next renders this inside every route: reading headers() or cookies() here
// would make the whole site dynamic, the landing included.
export default function NotFound() {
  return <PageNotFound />
}
