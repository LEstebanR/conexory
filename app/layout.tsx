import type { Metadata } from "next"
import { Bricolage_Grotesque, Inter } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { Toaster } from "sonner"
import "./globals.css"
import { getAppUrl } from "@/lib/urls"

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
})

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
})

const APP_URL = getAppUrl()

const HOME_TITLE = "Conexory — Fichas de propiedades para asesores inmobiliarios en Colombia"

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: HOME_TITLE,
    template: "%s — Conexory",
  },
  description:
    "La herramienta más rápida para asesores inmobiliarios en Colombia. Publica tu propiedad en 60 segundos y compártela por WhatsApp con un link único.",
  keywords: [
    "asesor inmobiliario Colombia",
    "compartir propiedades WhatsApp",
    "publicar propiedades online",
    "ficha de propiedad digital",
    "link propiedad inmobiliaria",
    "CRM inmobiliario Colombia",
    "vender propiedades WhatsApp",
    "inmobiliaria digital Colombia",
  ],
  authors: [{ name: "Conexory" }],
  creator: "Conexory",
  publisher: "Conexory",
  openGraph: {
    title: { absolute: HOME_TITLE },
    description:
      "Crea la ficha de tu propiedad en 60 segundos y compártela por WhatsApp. Diseñado para asesores inmobiliarios colombianos.",
    url: APP_URL,
    type: "website",
    locale: "es_CO",
    siteName: "Conexory",
  },
  twitter: {
    card: "summary_large_image",
    title: { absolute: HOME_TITLE },
    description:
      "Crea la ficha de tu propiedad en 60 segundos y compártela por WhatsApp. Diseñado para asesores inmobiliarios colombianos.",
  },
  verification: {
    google: "3L9SqbwkEe2EMtjeK8_ife3MMmCukkGx1us6Z0f65WA",
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Conexory",
  },
}

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": new URL("/#organization", APP_URL).href,
  name: "Conexory",
  url: APP_URL,
  logo: `${APP_URL}/logo.png`,
  description:
    "Herramienta para asesores inmobiliarios en Colombia. Crea fichas de propiedades y compártelas por WhatsApp en menos de 60 segundos.",
  sameAs: [
    "https://www.instagram.com/conexory/",
    "https://www.facebook.com/conexory",
    "https://www.youtube.com/@Conexory",
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="es" data-scroll-behavior="smooth" className={`${inter.variable} ${bricolage.variable} h-full`}>
      <body className="min-h-full flex flex-col antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        {children}
        <Toaster position="top-center" />
        <Analytics />
      </body>
    </html>
  )
}
