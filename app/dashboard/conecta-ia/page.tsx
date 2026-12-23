import type { Metadata } from "next"
import ConnectAiGuide from "@/components/connect-ai-guide"

export const metadata: Metadata = {
  title: "Conecta tu IA",
}

export default function DashboardConnectAiPage() {
  return (
    <main className="flex-1 bg-white overflow-x-hidden">
      <ConnectAiGuide heroClassName="pt-10" />
    </main>
  )
}
