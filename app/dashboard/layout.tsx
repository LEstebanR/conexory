import type { Metadata } from "next"
import { getSession } from "@/lib/auth"
import { redirectToLogin } from "@/lib/redirect-to-login"
import { touchLastSeen } from "@/lib/last-seen"
import Sidebar from "@/components/dashboard/sidebar"
import VerifyEmailGate from "./verify-email-gate"

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getSession()

  if (!session) return redirectToLogin()

  await touchLastSeen(session.user.id)

  if (!session.user.emailVerified) {
    return <VerifyEmailGate email={session.user.email} />
  }

  const user = {
    name: session.user.name,
    email: session.user.email,
    image: session.user.image ?? null,
    isPremium: session.user.isPremium,
    role: session.user.role,
  }

  return (
    <div className="min-h-screen bg-canvas-softer">
      <Sidebar user={user} />

      {/* Content — offset sidebar on desktop, add top padding on mobile */}
      <div className="lg:pl-60 pt-14 lg:pt-0 min-h-screen flex flex-col">
        {children}
      </div>
    </div>
  )
}
