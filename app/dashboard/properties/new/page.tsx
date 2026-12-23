import { getSession } from "@/lib/auth"
import { redirectToLogin } from "@/lib/redirect-to-login"
import { hasProAccess } from "@/lib/plans"
import NewPropertyForm from "./new-property-form"

export default async function NewPropertyPage() {
  const session = await getSession()
  if (!session) return redirectToLogin()

  return <NewPropertyForm isPremium={hasProAccess(session.user)} />
}
