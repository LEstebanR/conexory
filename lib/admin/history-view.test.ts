import { describe, expect, test } from "bun:test"
import { agentsToBreakEven, orDash, percent, previousNote, withoutEmptyTail } from "./history-view"
import type { MonthRow } from "./metrics"

const empty: MonthRow = {
  month: "2026-01", signups: 0, created: 0, shared: 0, activeAgents: null, visits: 0, payingAgents: 0,
  mrrCop: 0, revenueCop: 0, expensesCop: 0, resultCop: 0, landingVisits: null, signupClicks: null,
}

describe("history view", () => {
  test("tells missing data from zero", () => {
    expect(orDash(null)).toBe("—")
    expect(orDash(0)).toBe(0)
    expect(percent(1, null)).toBe("—")
    expect(percent(1, 0)).toBe("—")
    expect(percent(1, 4)).toBe("25 %")
    expect(previousNote(null)).toBeUndefined()
    expect(previousNote(0)).toBe("0 el mes pasado")
  })

  test("drops the empty months before launch but keeps the gaps after it", () => {
    const rows = [empty, { ...empty, signups: 2 }, empty, { ...empty, visits: 1 }, empty, empty]
    expect(withoutEmptyTail(rows)).toHaveLength(4)
    expect(withoutEmptyTail([empty, empty])).toHaveLength(1)
  })

  test("counts the Pro agents still missing to cover the expenses", () => {
    expect(agentsToBreakEven(100_000, 0, 49_900)).toBe(3)
    expect(agentsToBreakEven(100_000, 99_800, 49_900)).toBe(1)
    expect(agentsToBreakEven(0, 49_900, 49_900)).toBe(0)
  })
})
