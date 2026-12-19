import { Text } from "@react-email/components"
import { EmailButton, EmailLayout, emailStyles } from "@/emails/components/layout"
import { FREE_PROPERTY_LIMIT, PRO_PROPERTY_LIMIT } from "@/lib/plans"

export function TrialEndedEmail({
  name,
  unpublishedCount,
  appUrl,
}: {
  name: string
  unpublishedCount: number
  appUrl: string
}) {
  const firstName = name.split(" ")[0]
  return (
    <EmailLayout preview="Tu prueba de Conexory Pro terminó" appUrl={appUrl}>
      <Text style={emailStyles.heading}>Hola, {firstName}</Text>
      <Text style={emailStyles.text}>
        Tu prueba gratis de Conexory Pro terminó y tu cuenta pasó al plan
        gratuito, que permite {FREE_PROPERTY_LIMIT} propiedades publicadas.
      </Text>
      {unpublishedCount > 0 ? (
        <Text style={emailStyles.text}>
          {unpublishedCount === 1
            ? "Despublicamos 1 propiedad"
            : `Despublicamos ${unpublishedCount} propiedades`}{" "}
          para quedar dentro del límite. Siguen guardadas: si te suscribes a
          Pro, puedes volver a publicarlas y tener hasta {PRO_PROPERTY_LIMIT}{" "}
          propiedades activas.
        </Text>
      ) : (
        <Text style={emailStyles.text}>
          Todas tus propiedades siguen publicadas. Si te suscribes a Pro, puedes
          tener hasta {PRO_PROPERTY_LIMIT} propiedades activas.
        </Text>
      )}
      <EmailButton href={`${appUrl}/dashboard/upgrade`}>Volver a Pro</EmailButton>
    </EmailLayout>
  )
}

export default TrialEndedEmail
