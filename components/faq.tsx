import Reveal from "@/components/reveal"
import { faqs } from "@/lib/faq-data"

export default function FAQ() {
  return (
    <section id="faq" className="py-14 lg:py-16 bg-canvas-softer">
      <div className="max-w-6xl mx-auto px-5 sm:px-6 lg:px-8 lg:grid lg:grid-cols-[1fr_1.3fr] lg:gap-16">
        <Reveal className="mb-6 lg:mb-0">
          <h2 className="font-display text-4xl sm:text-5xl font-bold text-ink leading-none">
            Lo que nos preguntan
            <br />
            <span className="text-body">los asesores antes de empezar.</span>
          </h2>
        </Reveal>

        <div className="divide-y divide-hairline-strong">
          {faqs.map((faq, i) => (
            <Reveal key={faq.q} delay={i * 40}>
              <details className="group py-5">
                <summary className="flex items-center justify-between gap-4 cursor-pointer list-none">
                  <span className="text-base sm:text-lg font-bold text-ink leading-snug">
                    {faq.q}
                  </span>
                  <span className="flex-shrink-0 w-6 h-6 rounded-full border border-hairline-strong flex items-center justify-center text-ink transition-transform group-open:rotate-45">
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                      <path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                    </svg>
                  </span>
                </summary>
                <p className="mt-4 text-body leading-relaxed pr-10">
                  {faq.a}
                </p>
              </details>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
