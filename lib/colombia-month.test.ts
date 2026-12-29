import { describe, test, expect } from "bun:test"
import { monthKey, monthLabel, monthStart, recentMonths, shiftMonth } from "./colombia-month"

describe("month keys", () => {
  test("follow Colombia time", () => {
    expect(monthKey(new Date("2026-11-01T02:00:00Z"))).toBe("2026-10")
    expect(monthStart("2026-11").toISOString()).toBe("2026-11-01T05:00:00.000Z")
  })

  test("cross the year in both directions", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01")
    expect(recentMonths(3, new Date("2027-01-15T12:00:00Z"))).toEqual(["2027-01", "2026-12", "2026-11"])
  })

  test("have a short label", () => {
    expect(monthLabel("2026-12")).toBe("dic 2026")
  })
})
