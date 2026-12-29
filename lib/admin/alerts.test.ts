import { describe, expect, test } from "bun:test"
import { buildAlerts, type AlertInput } from "./alerts"

const now = new Date("2026-12-29T12:00:00Z")
const quiet: AlertInput = {
  lastSignupAt: now,
  failedPayments: 0,
  errors: 0,
  pendingFeedback: 0,
  atLimit: 0,
  notShared: 0,
}

describe("buildAlerts", () => {
  test("stays silent when nothing needs attention", () => {
    expect(buildAlerts(quiet, now)).toEqual([])
    expect(buildAlerts({ ...quiet, lastSignupAt: null }, now)).toEqual([])
  })

  test("puts payments and errors first", () => {
    const alerts = buildAlerts(
      { lastSignupAt: new Date("2026-12-09T12:00:00Z"), failedPayments: 1, errors: 3, pendingFeedback: 2, atLimit: 1, notShared: 4 },
      now,
    )
    expect(alerts.map(({ text }) => text)).toEqual([
      "1 pago fallido",
      "3 errores en 7 días",
      "20 días sin registros",
      "1 agente en el límite gratis",
      "4 agentes sin compartir",
      "2 comentarios por revisar",
    ])
    expect(alerts.filter(({ urgent }) => urgent)).toHaveLength(2)
  })
})
