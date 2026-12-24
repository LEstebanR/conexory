import Image from "next/image"
import { redirect } from "next/navigation"
import { headers } from "next/headers"
import { BarChart3, Building2, Eye, PencilLine, ShieldCheck, Trash2, Upload, UserRound } from "lucide-react"
import { auth, getSession } from "@/lib/auth"
import { MCP_WRITE_SCOPE } from "@/lib/oauth"
import { redirectTarget, signedOAuthQuery } from "@/lib/oauth-query"
import { pageMetadata } from "@/lib/page-metadata"
import { ConsentForm } from "./consent-form"

export const metadata = pageMetadata({
  title: "Autorizar acceso",
  description: "Autoriza a tu asistente de IA a acceder a tu cuenta de Conexory.",
  path: "/oauth/consentimiento",
  noindex: true,
})

const READ_ACCESS = [
  { icon: UserRound, text: "Tu nombre y el link de tu perfil público, si lo publicaste" },
  { icon: ShieldCheck, text: "Tu plan, cuántas propiedades usas y tus límites" },
  { icon: Building2, text: "Tus propiedades y sus datos" },
  { icon: BarChart3, text: "Las visitas y los compartidos de cada propiedad" },
]

const WRITE_ACCESS = [
  { icon: PencilLine, text: "Crear y editar tus propiedades" },
  { icon: Upload, text: "Publicar u ocultar tus propiedades" },
  { icon: Trash2, text: "Borrar propiedades" },
]

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function toSearch(params: Awaited<SearchParams>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    for (const v of Array.isArray(value) ? value : [value]) if (v !== undefined) search.append(key, v)
  }
  return search.toString()
}

async function clientName(clientId: string): Promise<string | undefined> {
  try {
    const client = await auth.api.getOAuthClientPublic({
      query: { client_id: clientId },
      headers: await headers(),
    })
    return client?.client_name ?? undefined
  } catch {
    return undefined
  }
}

export default async function ConsentPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const search = toSearch(params)
  const session = await getSession()
  if (!session) redirect(`/login?${search}`)

  const oauthQuery = signedOAuthQuery(search)
  const clientId = typeof params.client_id === "string" ? params.client_id : undefined
  const name = (clientId && (await clientName(clientId))) || "Tu asistente de IA"
  const scopes = typeof params.scope === "string" ? params.scope.split(" ") : []
  const canWrite = scopes.includes(MCP_WRITE_SCOPE)
  const destination = redirectTarget(
    typeof params.redirect_uri === "string" ? params.redirect_uri : undefined
  )

  return (
    <main className="min-h-screen bg-white flex flex-col items-center justify-center px-5 py-12">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-center gap-2.5 mb-8">
          <div className="w-9 h-9 rounded-lg bg-ink flex items-center justify-center">
            <Image src="/mark-white.png" alt="Conexory" width={22} height={22} className="w-5.5 h-5.5" />
          </div>
          <span className="text-xl font-bold text-ink">Conexory</span>
        </div>

        <div className="bg-white border border-hairline rounded-3xl p-7 sm:p-9 shadow-xl shadow-black/5">
          {oauthQuery && destination ? (
            <>
              <div className="text-center mb-6">
                <h1 className="text-2xl font-bold text-ink mb-1.5">
                  {name} quiere acceder a tu cuenta
                </h1>
                <p className="text-body text-sm">
                  Conectado como <span className="font-semibold text-ink">{session.user.email}</span>
                </p>
                {destination && (
                  <p className="text-body text-xs mt-2">
                    Si permites el acceso, volverás a{" "}
                    <span className="font-semibold text-ink break-all">{destination}</span>
                  </p>
                )}
              </div>

              <div className="rounded-2xl bg-canvas-soft p-5 mb-6">
                <p className="flex items-center gap-2 text-sm font-semibold text-ink mb-3">
                  <Eye className="w-4 h-4" /> Podrá ver:
                </p>
                <ul className="space-y-2.5">
                  {READ_ACCESS.map(({ icon: Icon, text }) => (
                    <li key={text} className="flex items-start gap-2.5 text-sm text-body">
                      <Icon className="w-4 h-4 mt-0.5 shrink-0 text-ink" />
                      {text}
                    </li>
                  ))}
                </ul>
                {canWrite ? (
                  <>
                    <p className="flex items-center gap-2 text-sm font-semibold text-ink mt-5 mb-3">
                      <PencilLine className="w-4 h-4" /> Podrá hacer por ti:
                    </p>
                    <ul className="space-y-2.5">
                      {WRITE_ACCESS.map(({ icon: Icon, text }) => (
                        <li key={text} className="flex items-start gap-2.5 text-sm text-body">
                          <Icon className="w-4 h-4 mt-0.5 shrink-0 text-ink" />
                          {text}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="text-xs text-body mt-4">
                    Solo lectura: no podrá crear, editar ni borrar nada.
                  </p>
                )}
              </div>

              <ConsentForm oauthQuery={oauthQuery} />
            </>
          ) : (
            <div className="text-center">
              <h1 className="text-2xl font-bold text-ink mb-1.5">Enlace no válido</h1>
              <p className="text-body text-sm">
                Vuelve a conectar Conexory desde tu asistente de IA para empezar de nuevo.
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
