import type { Metadata } from "next"
import Link from "next/link"
import { getFeaturedProperties } from "@/lib/featured-properties"
import { getAppUrl } from "@/lib/urls"
import { faqs } from "@/lib/faq-data"
import Navbar from "@/components/navbar"
import Hero from "@/components/hero"
import Features from "@/components/features"
import FeaturedProperties from "@/components/featured-properties"
import FAQ from "@/components/faq"
import PricingTeaser from "@/components/pricing-teaser"
import SignupCTA from "@/components/signup-cta"
import Footer from "@/components/footer"
import AccountDeletedToast from "@/components/account-deleted-toast"
import TrackPageview from "@/components/track-pageview"
import { reportError } from "@/lib/report-error"

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
}

// Explicit so a build-time DB failure (featured falls back to []) can't
// freeze an empty landing until the next deploy.
export const revalidate = 86400

export default async function Home() {
  const appUrl = getAppUrl()

  const featuredProperties = await getFeaturedProperties().catch(async (err) => {
    await reportError("Landing featured properties failed to load", err)
    return []
  })

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": new URL("/#website", appUrl).href,
    name: "Conexory",
    url: new URL("/", appUrl).href,
    inLanguage: "es-CO",
    publisher: { "@id": new URL("/#organization", appUrl).href },
  }

  const softwareAppSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Conexory",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description:
      "Herramienta para asesores inmobiliarios en Colombia. Crea fichas de propiedades y compártelas por WhatsApp en menos de 60 segundos.",
    url: appUrl,
    publisher: { "@id": new URL("/#organization", appUrl).href },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "COP",
      name: "Plan Gratuito",
    },
    featureList: [
      "Fichas de propiedad con link único",
      "Preview enriquecida al compartir por WhatsApp",
      "Perfil público del agente",
      "Subida de fotos desde el celular",
      "Conexión con ChatGPT y Claude para manejar propiedades desde el chat",
    ],
  }

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.a,
      },
    })),
  }

  return (
    <main className="min-h-screen bg-white overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareAppSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <Navbar />
      <Hero />
      <Features />
      <FeaturedProperties properties={featuredProperties} />
      <PricingTeaser />
      <FAQ />
      <SignupCTA />
      <section aria-labelledby="about-conexory" className="max-w-5xl mx-auto w-full px-5 sm:px-6 lg:px-8 py-12 border-t border-hairline">
        <h2 id="about-conexory" className="text-xl font-bold text-ink mb-3">¿Qué es Conexory?</h2>
        <p className="text-sm text-body leading-relaxed max-w-2xl">
          Conexory es una herramienta digital para asesores inmobiliarios en Colombia. Crea fichas de propiedades con fotos, precio y un enlace único para compartir por WhatsApp. No actúa como intermediario inmobiliario.
        </p>
        <p className="text-sm text-body leading-relaxed max-w-2xl mt-3">
          La plataforma es operada por Luis Esteban Ramírez desde Medellín, Colombia. Consulta los <Link href="/terms" className="underline text-ink">términos de uso</Link> o <Link href="/contacto" className="underline text-ink">contacta con Conexory</Link>.
        </p>
      </section>
      <Footer />
      <AccountDeletedToast />
      <TrackPageview />
    </main>
  )
}
