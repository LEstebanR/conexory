// Client-side helpers for uploading photos over flaky mobile connections:
// a concurrency cap, per-attempt timeouts and retries with backoff.

export const MAX_UPLOAD_ATTEMPTS = 3
export const MAX_CONCURRENT_UPLOADS = 2
export const UPLOAD_ATTEMPT_TIMEOUT_MS = 45_000
const BACKOFF_BASE_MS = 1_000
const BACKOFF_MAX_MS = 8_000

export class UploadResponseError extends Error {
  status: number
  constructor(status: number) {
    super(`Upload failed with status ${status}`)
    this.name = "UploadResponseError"
    this.status = status
  }
}

export class UploadTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Upload attempt timed out after ${timeoutMs} ms`)
    this.name = "UploadTimeoutError"
  }
}

// Thrown once every attempt failed (or the error is not worth retrying).
// `cause` is the last underlying error.
export class UploadFailedError extends Error {
  attempts: number
  wasHidden: boolean
  cause: unknown
  constructor(cause: unknown, attempts: number, wasHidden: boolean) {
    super(cause instanceof Error ? cause.message : "Upload failed")
    this.name = "UploadFailedError"
    this.cause = cause
    this.attempts = attempts
    this.wasHidden = wasHidden
  }
}

export function isRetryableStatus(status: number): boolean {
  return status >= 500 || status === 408 || status === 429
}

// Network failures surface as TypeError ("Load failed" in Safari, "Failed to
// fetch" in Chrome, "NetworkError..." in Firefox); our own timeout is retryable
// too. Any other HTTP status (400, 401, 413...) will fail the same way again.
export function isRetryableError(error: unknown): boolean {
  if (error instanceof UploadResponseError) return isRetryableStatus(error.status)
  if (error instanceof UploadTimeoutError) return true
  return error instanceof TypeError
}

export function backoffDelay(attempt: number): number {
  return Math.min(BACKOFF_BASE_MS * 2 ** (attempt - 1), BACKOFF_MAX_MS)
}

type PageVisibility = { visibilityState: string; addEventListener: Document["addEventListener"]; removeEventListener: Document["removeEventListener"] }

function browserDocument(): PageVisibility | null {
  return typeof document === "undefined" ? null : document
}

// iOS suspends Safari in the background, which kills in-flight requests;
// retrying while hidden would just fail again.
export function waitUntilVisible(doc: PageVisibility | null = browserDocument()): Promise<void> {
  if (!doc || doc.visibilityState !== "hidden") return Promise.resolve()
  return new Promise((resolve) => {
    const onChange = () => {
      if (doc.visibilityState === "hidden") return
      doc.removeEventListener("visibilitychange", onChange)
      resolve()
    }
    doc.addEventListener("visibilitychange", onChange)
  })
}

export type RetryOptions = {
  maxAttempts?: number
  timeoutMs?: number
  sleep?: (ms: number) => Promise<void>
  waitVisible?: () => Promise<void>
  isHidden?: () => boolean
}

function defaultIsHidden(): boolean {
  return browserDocument()?.visibilityState === "hidden"
}

// Runs `send` with a fresh AbortSignal per attempt that aborts after `timeoutMs`.
export async function uploadWithRetry<T>(
  send: (signal: AbortSignal) => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const {
    maxAttempts = MAX_UPLOAD_ATTEMPTS,
    timeoutMs = UPLOAD_ATTEMPT_TIMEOUT_MS,
    sleep = (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    waitVisible = waitUntilVisible,
    isHidden = defaultIsHidden,
  } = options

  let wasHidden = false
  for (let attempt = 1; ; attempt++) {
    const controller = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)
    try {
      return await send(controller.signal)
    } catch (err) {
      const error = timedOut ? new UploadTimeoutError(timeoutMs) : err
      if (isHidden()) wasHidden = true
      if (attempt >= maxAttempts || !isRetryableError(error)) {
        throw new UploadFailedError(error, attempt, wasHidden)
      }
    } finally {
      clearTimeout(timer)
    }
    await sleep(backoffDelay(attempt))
    if (isHidden()) {
      wasHidden = true
      await waitVisible()
    }
  }
}

// Runs at most `max` tasks at a time; the rest wait in FIFO order.
export function createLimiter(max: number) {
  let active = 0
  const queue: Array<() => void> = []

  function next() {
    if (active >= max) return
    const start = queue.shift()
    if (!start) return
    active++
    start()
  }

  return function run<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        task()
          .then(resolve, reject)
          .finally(() => {
            active--
            next()
          })
      })
      next()
    })
  }
}
