import { PlugZap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatColombiaDate } from "@/lib/dates"
import type { ConnectedApp } from "@/lib/services/connected-apps"
import { revokeConnectedApp } from "./actions"

export default function ConnectedAppsCard({ apps }: { apps: ConnectedApp[] }) {
  return (
    <div className="bg-white rounded-2xl border border-hairline p-6">
      <div className="flex items-center gap-2 mb-3">
        <PlugZap className="w-4 h-4 text-ink" strokeWidth={1.75} />
        <h2 className="text-base font-bold text-ink">Apps conectadas</h2>
      </div>
      {apps.length === 0 ? (
        <p className="text-xs text-body leading-relaxed">
          No has conectado ningún asistente de IA a tu cuenta.
        </p>
      ) : (
        <>
          <p className="text-xs text-body leading-relaxed mb-4">
            Estos asistentes de IA pueden acceder a tu cuenta. Si revocas uno, deja de tener acceso de
            inmediato y tendrías que volver a conectarlo.
          </p>
          <ul className="space-y-3">
            {apps.map((app) => (
              <li key={app.id} className="flex items-center gap-3 bg-canvas-soft rounded-xl px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink truncate">{app.name}</p>
                  <span className="inline-block my-1 text-[11px] font-semibold text-body bg-white border border-hairline rounded-full px-2 py-0.5">
                    {app.canManageProperties ? "Puede gestionar propiedades" : "Solo lectura"}
                  </span>
                  {app.connectedAt && (
                    <p className="text-xs text-body">
                      Conectada el{" "}
                      {formatColombiaDate(app.connectedAt, { day: "numeric", month: "long", year: "numeric" })}
                    </p>
                  )}
                </div>
                <form action={revokeConnectedApp}>
                  <input type="hidden" name="consentId" value={app.id} />
                  <Button type="submit" variant="outline" size="sm" aria-label={`Revocar acceso de ${app.name}`}>
                    Revocar
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
