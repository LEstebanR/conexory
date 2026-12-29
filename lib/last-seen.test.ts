import { afterAll, beforeEach, expect, mock, spyOn, test } from "bun:test"

const executeRaw = mock((...args: unknown[]) => {
  void args
  return Promise.resolve(1)
})
mock.module("@/lib/prisma", () => ({ prisma: { $executeRaw: executeRaw } }))
const consoleError = spyOn(console, "error").mockImplementation(() => {})
afterAll(() => consoleError.mockRestore())

const { touchLastSeen } = await import("./last-seen")

beforeEach(() => executeRaw.mockClear())

test("writes at most once an hour and leaves updatedAt alone", async () => {
  const now = new Date("2026-12-29T12:00:00Z")
  await touchLastSeen("u1", now)
  const [strings, ...values] = executeRaw.mock.calls[0] as [TemplateStringsArray, ...unknown[]]
  expect(strings.join("?")).not.toContain("updatedAt")
  expect(values).toEqual([now, "u1", new Date("2026-12-29T11:00:00Z")])
})

test("a database failure doesn't break the request", async () => {
  executeRaw.mockImplementationOnce(() => Promise.reject(new Error("down")))
  await expect(touchLastSeen("u1")).resolves.toBeUndefined()
  expect(consoleError).toHaveBeenCalled()
})
