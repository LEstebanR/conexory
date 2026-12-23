import Link from "next/link"
import ConnectAiGuide, { connectAiFaqs } from "@/components/connect-ai-guide"
import Footer from "@/components/footer"
import Navbar from "@/components/navbar"
import TrackPageview from "@/components/track-pageview"
import { Button } from "@/components/ui/button"
import { serializeJsonLd } from "@/lib/json-ld"
import { pageMetadata } from "@/lib/page-metadata"
import { CONNECT_AI_PATH } from "@/lib/urls"

export const metadata = pageMetadata({
  title: "Conecta Conexory con Claude y ChatGPT",
  description:
    "Guía paso a paso para conectar tu cuenta de Conexory con Claude o ChatGPT y consultar, crear y compartir tus propiedades desde el chat.",
  path: CONNECT_AI_PATH,
})

function faqJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: connectAiFaqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  }
}

export default function ConnectAiPage() {
  return (
    <main className="min-h-screen bg-white overflow-x-hidden">
      <Navbar />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd()) }} />

      <ConnectAiGuide heroClassName="pt-32 lg:pt-40" />

      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-ink px-6 py-12 text-center text-white sm:px-12">
          <h2 className="text-2xl font-bold sm:text-3xl">¿Todavía no tienes cuenta en Conexory?</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/70">
            Créala gratis, publica tu primera propiedad y conéctala con tu asistente.
          </p>
          <Button asChild size="lg" className="mt-6 bg-white text-ink hover:bg-white/90">
            <Link href="/register">Crear cuenta gratis</Link>
          </Button>
        </div>
      </section>

      <Footer />
      <TrackPageview />
    </main>
  )
}
