const DAY_MS = 24 * 60 * 60 * 1000
const QUIET_SIGNUP_DAYS = 7

export type Alert = { text: string; href: string; urgent?: boolean }

export type AlertInput = {
  lastSignupAt: Date | null
  failedPayments: number
  errors: number
  pendingFeedback: number
  atLimit: number
  notShared: number
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function buildAlerts(input: AlertInput, now: Date = new Date()): Alert[] {
  const alerts: Alert[] = []
  if (input.failedPayments > 0)
    alerts.push({ text: count(input.failedPayments, "pago fallido", "pagos fallidos"), href: "/admin/dinero", urgent: true })
  if (input.errors > 0)
    alerts.push({ text: `${count(input.errors, "error", "errores")} en 7 días`, href: "/admin/errores", urgent: true })

  const quietDays = input.lastSignupAt ? Math.floor((now.getTime() - input.lastSignupAt.getTime()) / DAY_MS) : 0
  if (quietDays >= QUIET_SIGNUP_DAYS) alerts.push({ text: `${quietDays} días sin registros`, href: "/admin/crecimiento" })
  if (input.atLimit > 0)
    alerts.push({
      text: `${count(input.atLimit, "agente", "agentes")} en el límite gratis`,
      href: "/admin/usuarios?estado=en-el-limite",
    })
  if (input.notShared > 0)
    alerts.push({
      text: `${count(input.notShared, "agente", "agentes")} sin compartir`,
      href: "/admin/usuarios?estado=sin-compartir",
    })
  if (input.pendingFeedback > 0)
    alerts.push({ text: `${count(input.pendingFeedback, "comentario", "comentarios")} por revisar`, href: "/admin/feedback" })
  return alerts
}
