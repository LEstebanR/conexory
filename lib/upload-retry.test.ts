import { describe, expect, test } from "bun:test"
import {
  UploadFailedError,
  UploadResponseError,
  UploadTimeoutError,
  backoffDelay,
  createLimiter,
  isRetryableError,
  isRetryableStatus,
  uploadWithRetry,
  waitUntilVisible,
} from "./upload-retry"

const noSleep = () => Promise.resolve()

describe("isRetryableStatus", () => {
  test("retries 5xx, 408 and 429 only", () => {
    for (const s of [500, 502, 503, 504, 408, 429]) expect(isRetryableStatus(s)).toBe(true)
    for (const s of [400, 401, 403, 404, 413, 422]) expect(isRetryableStatus(s)).toBe(false)
  })
})

describe("isRetryableError", () => {
  test("network TypeError and timeouts are retryable", () => {
    expect(isRetryableError(new TypeError("Load failed"))).toBe(true)
    expect(isRetryableError(new UploadTimeoutError(10))).toBe(true)
  })
  test("response errors depend on the status", () => {
    expect(isRetryableError(new UploadResponseError(503))).toBe(true)
    expect(isRetryableError(new UploadResponseError(413))).toBe(false)
  })
  test("other errors are not retryable", () => {
    expect(isRetryableError(new Error("compression failed"))).toBe(false)
    expect(isRetryableError("boom")).toBe(false)
  })
})

describe("backoffDelay", () => {
  test("doubles and caps", () => {
    expect(backoffDelay(1)).toBe(1000)
    expect(backoffDelay(2)).toBe(2000)
    expect(backoffDelay(3)).toBe(4000)
    expect(backoffDelay(10)).toBe(8000)
  })
})

describe("uploadWithRetry", () => {
  test("returns the first success without sleeping", async () => {
    const sleeps: number[] = []
    const result = await uploadWithRetry(() => Promise.resolve("ok"), {
      sleep: (ms) => { sleeps.push(ms); return Promise.resolve() },
    })
    expect(result).toBe("ok")
    expect(sleeps).toEqual([])
  })

  test("retries network errors with backoff and then succeeds", async () => {
    let calls = 0
    const sleeps: number[] = []
    const result = await uploadWithRetry(
      () => (++calls < 3 ? Promise.reject(new TypeError("Load failed")) : Promise.resolve("ok")),
      { sleep: (ms) => { sleeps.push(ms); return Promise.resolve() }, isHidden: () => false },
    )
    expect(result).toBe("ok")
    expect(calls).toBe(3)
    expect(sleeps).toEqual([1000, 2000])
  })

  test("gives up after the max attempts and reports them", async () => {
    let calls = 0
    const error = await uploadWithRetry(
      () => { calls++; return Promise.reject(new TypeError("Load failed")) },
      { sleep: noSleep, isHidden: () => false },
    ).catch((e: UploadFailedError) => e)
    expect(calls).toBe(3)
    expect(error).toBeInstanceOf(UploadFailedError)
    expect(error.attempts).toBe(3)
    expect(error.wasHidden).toBe(false)
    expect(error.cause).toBeInstanceOf(TypeError)
  })

  test("does not retry a 4xx response", async () => {
    let calls = 0
    const error = await uploadWithRetry(
      () => { calls++; return Promise.reject(new UploadResponseError(413)) },
      { sleep: noSleep, isHidden: () => false },
    ).catch((e: UploadFailedError) => e)
    expect(calls).toBe(1)
    expect(error.attempts).toBe(1)
    expect((error.cause as UploadResponseError).status).toBe(413)
  })

  test("retries a 503 response", async () => {
    let calls = 0
    const result = await uploadWithRetry(
      () => (++calls < 2 ? Promise.reject(new UploadResponseError(503)) : Promise.resolve(1)),
      { sleep: noSleep, isHidden: () => false },
    )
    expect(result).toBe(1)
    expect(calls).toBe(2)
  })

  test("aborts an attempt that exceeds the timeout and retries it", async () => {
    let calls = 0
    const signals: AbortSignal[] = []
    const result = await uploadWithRetry(
      (signal) => {
        signals.push(signal)
        if (++calls > 1) return Promise.resolve("ok")
        return new Promise((_, reject) =>
          signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))),
        )
      },
      { timeoutMs: 5, sleep: noSleep, isHidden: () => false },
    )
    expect(result).toBe("ok")
    expect(signals[0].aborted).toBe(true)
    expect(calls).toBe(2)
  })

  test("a timeout on every attempt ends as UploadTimeoutError", async () => {
    const error = await uploadWithRetry(
      (signal) =>
        new Promise<never>((_, reject) =>
          signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))),
        ),
      { timeoutMs: 1, maxAttempts: 2, sleep: noSleep, isHidden: () => false },
    ).catch((e: UploadFailedError) => e)
    expect(error.attempts).toBe(2)
    expect(error.cause).toBeInstanceOf(UploadTimeoutError)
  })

  test("waits for the page to be visible before retrying and flags it", async () => {
    let calls = 0
    const order: string[] = []
    const error = await uploadWithRetry(
      () => { calls++; order.push("send"); return Promise.reject(new TypeError("Load failed")) },
      {
        maxAttempts: 2,
        sleep: noSleep,
        isHidden: () => true,
        waitVisible: () => { order.push("wait"); return Promise.resolve() },
      },
    ).catch((e: UploadFailedError) => e)
    expect(order).toEqual(["send", "wait", "send"])
    expect(calls).toBe(2)
    expect(error.wasHidden).toBe(true)
  })

  test("does not wait when the page is visible", async () => {
    let waited = false
    await uploadWithRetry(
      () => Promise.reject(new TypeError("Load failed")),
      { maxAttempts: 2, sleep: noSleep, isHidden: () => false, waitVisible: () => { waited = true; return Promise.resolve() } },
    ).catch(() => {})
    expect(waited).toBe(false)
  })
})

describe("waitUntilVisible", () => {
  function fakeDoc(state: string) {
    const listeners = new Set<() => void>()
    return {
      visibilityState: state,
      addEventListener: (_: string, l: () => void) => void listeners.add(l),
      removeEventListener: (_: string, l: () => void) => void listeners.delete(l),
      listeners,
      fire() { listeners.forEach((l) => l()) },
    }
  }

  test("resolves immediately when visible or without a document", async () => {
    await waitUntilVisible(null)
    await waitUntilVisible(fakeDoc("visible") as never)
  })

  test("resolves once the page becomes visible and cleans up", async () => {
    const doc = fakeDoc("hidden")
    let done = false
    const p = waitUntilVisible(doc as never).then(() => { done = true })
    doc.fire()
    await Promise.resolve()
    expect(done).toBe(false)
    doc.visibilityState = "visible"
    doc.fire()
    await p
    expect(done).toBe(true)
    expect(doc.listeners.size).toBe(0)
  })
})

describe("createLimiter", () => {
  test("never runs more than max tasks at once and runs all of them", async () => {
    const run = createLimiter(2)
    let active = 0
    let peak = 0
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        run(async () => {
          active++
          peak = Math.max(peak, active)
          await new Promise((r) => setTimeout(r, 5))
          active--
          return i
        }),
      ),
    )
    expect(results).toEqual([0, 1, 2, 3, 4, 5])
    expect(peak).toBe(2)
  })

  test("a failing task frees its slot", async () => {
    const run = createLimiter(1)
    const failing = run(() => Promise.reject(new Error("x"))).catch(() => "failed")
    const after = run(() => Promise.resolve("ran"))
    expect(await failing).toBe("failed")
    expect(await after).toBe("ran")
  })
})
