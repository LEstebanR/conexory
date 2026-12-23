import { FREE_PROPERTY_LIMIT, PRO_PRICE_LABEL, PRO_PROPERTY_LIMIT } from "@/lib/plans"

export const faqs = [
  {
    q: "¿Mis clientes necesitan registrarse para ver la propiedad?",
    a: "No. El link que compartes es completamente público. Tu cliente abre el link en el navegador y ve la ficha al instante, sin crear cuenta ni descargar nada.",
  },
  {
    q: "¿Funciona desde el celular?",
    a: "Sí, 100%. Conexory está diseñado para usarse desde el celular: subes las fotos, escribes el precio y obtienes el link para compartir donde quieras, todo sin necesidad de un computador.",
  },
  {
    q: "¿Puedo cancelar cuando quiera?",
    a: "Sí. El plan Pro no tiene permanencia. Cancela en cualquier momento desde tu perfil y no se te cobra el siguiente mes. El plan gratuito es para siempre sin ningún costo.",
  },
  {
    q: "¿Cómo se ve la propiedad cuando la comparto?",
    a: "Cuando compartes el link, aparece automáticamente una preview con la foto principal de la propiedad, el precio y el título. Tu cliente ve la información antes de abrir el link, lo que genera más clics e interés. Funciona en WhatsApp, Telegram, correo y la mayoría de plataformas.",
  },
  {
    q: "¿Puedo usar Conexory si tengo muchas propiedades?",
    a: `El plan gratuito incluye hasta ${FREE_PROPERTY_LIMIT} propiedades activas, ideal para empezar. Si manejas más propiedades, el plan Pro soporta hasta ${PRO_PROPERTY_LIMIT} por ${PRO_PRICE_LABEL} COP al mes. Para agencias o equipos grandes, contáctanos para un plan personalizado.`,
  },
  {
    q: "¿Puedo saber cuántas personas visitan mis propiedades?",
    a: "Sí. Cada propiedad tiene su propio panel de estadísticas con visitas totales, visitas de la última semana y, en el plan Pro, clics en WhatsApp, redes sociales y contacto directo — para que sepas qué propiedad está generando interés real.",
  },
  {
    q: "¿Puedo compartir una propiedad sin que se vean mis datos de contacto?",
    a: "Sí. Cada propiedad tiene dos enlaces: uno con tu nombre y contacto visibles, y otro sin ellos, ideal para publicar en portales o redes donde prefieres que el interesado te escriba por tu canal.",
  },
  {
    q: "¿Conexory me ayuda a escribir el mensaje para WhatsApp?",
    a: "Sí, si tienes el plan Pro. Eliges el tipo de mensaje (presentación, seguimiento, rebaja de precio, invitación a visita, entre otros) y la IA lo redacta con los datos reales de la propiedad. Siempre puedes editarlo antes de enviarlo.",
  },
  {
    q: "¿Puedo manejar mis propiedades desde ChatGPT o Claude?",
    a: "Sí. Conectas tu cuenta de Conexory una sola vez y desde el chat puedes publicar, editar y ocultar propiedades, o preguntar cuántas visitas tienen. En ChatGPT también puedes agregar las fotos que adjuntes; en Claude recibes un link para subirlas. Conexory no cobra por la conexión, aunque ChatGPT puede limitarla según tu plan.",
  },
  {
    q: "¿Hay alguna forma de conseguir el plan Pro más barato?",
    a: "Sí. Desde tu perfil obtienes un link de referido para compartir con otros agentes. Cuando alguien se registra con tu link y pasa a Pro, recibes un mes de Pro gratis.",
  },
]
