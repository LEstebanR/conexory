const IDLE_TIMEOUT_MS = 3000

// Runs the callback once the page has loaded and the main thread is free.
// Returns a function that cancels it. Safari has no requestIdleCallback.
export function whenPageIsIdle(callback: () => void): () => void {
  let cancelled = false
  const run = () => {
    if (!cancelled) callback()
  }
  const schedule = () => {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS })
    } else {
      setTimeout(run, 1)
    }
  }

  if (document.readyState === "complete") schedule()
  else window.addEventListener("load", schedule, { once: true })

  return () => {
    cancelled = true
    window.removeEventListener("load", schedule)
  }
}
