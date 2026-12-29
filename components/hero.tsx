import HeroChat from "@/components/hero-chat";
import { Button } from "@/components/ui/button";
import TrackedLink from "@/components/tracked-link";
import { FREE_PROPERTY_LIMIT } from "@/lib/plans";
import { FLYER_TOOL_PATH } from "@/lib/urls";

export default function Hero() {
  return (
    <section className="pt-28 pb-10 lg:pt-28 lg:pb-12 bg-white">
      <div className="max-w-6xl mx-auto px-5 sm:px-6 lg:px-8 grid lg:grid-cols-[1.1fr_1fr] gap-14 lg:gap-12 items-center">
        <div>
          <p className="mb-5 text-sm font-semibold text-body sm:text-base">Para asesores inmobiliarios en Colombia</p>
          <h1 className="font-display text-5xl max-[374px]:text-4xl sm:text-6xl xl:text-7xl font-bold leading-none text-ink text-balance">
            Cada propiedad, en{" "}
            <span className="relative whitespace-nowrap">
              un solo link.
              <svg
                aria-hidden="true"
                className="absolute -bottom-2 sm:-bottom-3 left-0 w-full animate-type text-ink [animation-delay:600ms] [animation-timing-function:ease-out]"
                height="14"
                viewBox="0 0 200 14"
                fill="none"
                preserveAspectRatio="none"
              >
                <path
                  d="M3 8.5C44 3.2 92 2.4 132 4.1c25 1 47 2.6 65 5.3"
                  stroke="currentColor"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </h1>

          <p className="text-lg sm:text-xl text-body leading-relaxed max-w-xl mt-8">
            Tu cliente ve fotos, precio y ubicación sin preguntarte dato por dato. La publicas en menos de 60 segundos y la mandas por WhatsApp.
          </p>

          <div
            className="mt-10 flex flex-col sm:flex-row gap-3 animate-fade-up"
            style={{ animationDelay: "240ms" }}
          >
            <Button size="xl" className="h-14 px-8 w-full sm:w-auto" asChild>
              <TrackedLink href="/register" cta="register" location="hero">
                Crear cuenta gratis
              </TrackedLink>
            </Button>
            <Button size="xl" variant="secondary" className="h-14 px-8 w-full sm:w-auto" asChild>
              <TrackedLink href={FLYER_TOOL_PATH} cta="flyer_tool" location="hero">
                Crear un flyer gratis
              </TrackedLink>
            </Button>
          </div>
          <p
            className="text-sm text-body mt-5 animate-fade-up"
            style={{ animationDelay: "300ms" }}
          >
            {FREE_PROPERTY_LIMIT} propiedades gratis para siempre · Sin tarjeta de crédito
          </p>
        </div>

        <div className="animate-fade-up" style={{ animationDelay: "360ms" }}>
          <HeroChat />
        </div>
      </div>
    </section>
  );
}
