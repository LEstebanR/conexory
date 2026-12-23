import { Text } from "@react-email/components"
import { EmailButton, EmailLayout, emailStyles } from "@/emails/components/layout"
import { FREE_PROPERTY_LIMIT, PRO_PRICE_LABEL } from "@/lib/plans"

export function TrialEndingEmail({
  name,
  date,
  appUrl,
}: {
  name: string
  date: string
  appUrl: string
}) {
  const firstName = name.split(" ")[0]
  return (
    <EmailLayout preview={`Tu prueba de Conexory Pro termina el ${date}`} appUrl={appUrl}>
      <Text style={emailStyles.heading}>Hola, {firstName}</Text>
      <Text style={emailStyles.text}>
        Tu prueba gratis de Conexory Pro termina el {date}. Después de esa
        fecha tu cuenta pasa al plan gratuito y solo quedan publicadas tus{" "}
        {FREE_PROPERTY_LIMIT} propiedades más recientes.
      </Text>
      <Text style={emailStyles.text}>
        Si quieres seguir en Pro, suscríbete con tu tarjeta por {PRO_PRICE_LABEL} COP
        al mes. Sin permanencia: cancelas cuando quieras.
      </Text>
      <EmailButton href={`${appUrl}/dashboard/upgrade`}>Seguir en Pro</EmailButton>
    </EmailLayout>
  )
}

export default TrialEndingEmail
