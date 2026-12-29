import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test"
import { whenPageIsIdle } from "./when-page-is-idle"

const original = { window: globalThis.window, document: globalThis.document }

let listeners: Record<string, () => void>
let idleCallbacks: (() => void)[]

function fakePage(readyState: string, { idle = true } = {}) {
  const fakeWindow = {
    addEventListener: (name: string, listener: () => void) => {
      listeners[name] = listener
    },
    removeEventListener: (name: string) => {
      delete listeners[name]
    },
    ...(idle && { requestIdleCallback: (callback: () => void) => idleCallbacks.push(callback) }),
  }
  Object.assign(globalThis, { window: fakeWindow, document: { readyState } })
}

describe("whenPageIsIdle", () => {
  beforeEach(() => {
    listeners = {}
    idleCallbacks = []
  })

  afterEach(() => {
    Object.assign(globalThis, original)
  })

  test("waits for the load event and an idle moment", () => {
    fakePage("interactive")
    const callback = mock()
    whenPageIsIdle(callback)
    expect(idleCallbacks).toHaveLength(0)

    listeners.load()
    expect(callback).not.toHaveBeenCalled()

    idleCallbacks[0]()
    expect(callback).toHaveBeenCalledTimes(1)
  })

  test("skips the load event on a page that already loaded", () => {
    fakePage("complete")
    const callback = mock()
    whenPageIsIdle(callback)
    idleCallbacks[0]()
    expect(callback).toHaveBeenCalledTimes(1)
  })

  test("doesn't run after being cancelled", () => {
    fakePage("complete")
    const callback = mock()
    whenPageIsIdle(callback)()
    idleCallbacks[0]()
    expect(callback).not.toHaveBeenCalled()
  })

  test("falls back to a timer without requestIdleCallback", async () => {
    fakePage("complete", { idle: false })
    const callback = mock()
    whenPageIsIdle(callback)
    await Bun.sleep(5)
    expect(callback).toHaveBeenCalledTimes(1)
  })
})
