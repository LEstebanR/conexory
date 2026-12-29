import { FREE_PROPERTY_LIMIT, PRO_PRICE_LABEL, PRO_PROPERTY_LIMIT } from "@/lib/plans"

export const faqs = [
  {
    q: "¿Mis clientes necesitan registrarse para ver la propiedad?",
    a: "No. Tu cliente abre el link y ve la propiedad al instante, sin crear cuenta ni descargar nada.",
  },
  {
    q: "¿Puedo compartir una propiedad sin que se vean mis datos de contacto?",
    a: "Sí. Cada propiedad tiene dos links: uno con tu nombre y contacto, y otro sin ellos.",
  },
  {
    q: "¿Puedo usar Conexory si tengo muchas propiedades?",
    a: `Sí. El plan gratuito incluye ${FREE_PROPERTY_LIMIT} propiedades activas y el plan Pro, ${PRO_PROPERTY_LIMIT} por ${PRO_PRICE_LABEL} COP al mes. Si tienes una agencia o un equipo grande, contáctanos para un plan personalizado.`,
  },
  {
    q: "¿Puedo cancelar cuando quiera?",
    a: "Sí. El plan Pro no tiene permanencia: cancelas desde tu cuenta y no se te cobra el siguiente mes.",
  },
  {
    q: "¿Puedo manejar mis propiedades desde ChatGPT o Claude?",
    a: "Sí. Conectas tu cuenta una sola vez y desde el chat publicas, editas u ocultas propiedades. Conexory no cobra por la conexión, aunque ChatGPT puede limitarla según tu plan.",
  },
]
