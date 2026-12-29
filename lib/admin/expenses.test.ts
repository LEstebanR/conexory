import { describe, expect, test } from "bun:test"
import { appliesTo, ExpenseSchema, expensesInMonth } from "./expenses"

const form = { name: "Vercel", amount: "20", currency: "USD", rate: "4000", recurring: "true", month: "2026-12" }

describe("ExpenseSchema", () => {
  test("converts dollars to pesos and keeps the original amount", () => {
    expect(ExpenseSchema.parse(form)).toEqual({
      name: "Vercel",
      amountCop: 80_000,
      amountUsd: 20,
      recurring: true,
      startMonth: "2026-12",
    })
  })

  test("ignores the rate for pesos", () => {
    const expense = ExpenseSchema.parse({ ...form, currency: "COP", amount: "50000", rate: "", recurring: "false" })
    expect(expense).toMatchObject({ amountCop: 50_000, amountUsd: null, recurring: false })
  })

  test.each([
    [{ ...form, rate: "" }, "Escribe a cuánto está el dólar."],
    [{ ...form, name: " " }, "Escribe el nombre del gasto."],
    [{ ...form, amount: "0" }, "Escribe el valor."],
    [{ ...form, amount: "abc" }, "Escribe el valor."],
    [{ ...form, amount: "999999999" }, "Revisa el valor."],
    [{ ...form, month: "2026-13" }, "Elige el mes."],
  ])("rejects %o", (input, message) => {
    expect(ExpenseSchema.safeParse(input).error?.issues[0].message).toBe(message)
  })
})

describe("expenses by month", () => {
  const monthly = { amountCop: 100, recurring: true, startMonth: "2026-10", endMonth: "2026-11" }
  const ongoing = { ...monthly, amountCop: 10, endMonth: null }
  const once = { amountCop: 1, recurring: false, startMonth: "2026-10", endMonth: null }

  test("a monthly expense counts from its first to its last month", () => {
    expect(["2026-09", "2026-10", "2026-11", "2026-12"].map((month) => appliesTo(monthly, month))).toEqual([
      false, true, true, false,
    ])
  })

  test("adds only what applies to the month", () => {
    expect(expensesInMonth([monthly, ongoing, once], "2026-10")).toBe(111)
    expect(expensesInMonth([monthly, ongoing, once], "2026-12")).toBe(10)
  })
})
