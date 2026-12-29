import { getSession } from "@/lib/auth"
import { redirectToLogin } from "@/lib/redirect-to-login"
import { hasProAccess } from "@/lib/plans"
import { prisma } from "@/lib/prisma"
import NewPropertyForm from "./new-property-form"

export default async function NewPropertyPage() {
  const session = await getSession()
  if (!session) return redirectToLogin()

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { phone: true },
  })

  return <NewPropertyForm isPremium={hasProAccess(session.user)} askWhatsapp={!user?.phone} />
}
