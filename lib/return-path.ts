export const RETURN_PATH_HEADER = "x-return-path"
export const DEFAULT_RETURN_PATH = "/dashboard"

const BASE = "http://internal"

// Browsers resolve "//host", "/\host" and "/<tab>/host" to another site, so
// checking that it starts with "/" isn't enough to rule out an open redirect.
export function safeReturnPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return DEFAULT_RETURN_PATH
  try {
    const url = new URL(value, BASE)
    const path = `${url.pathname}${url.search}${url.hash}`
    return url.origin === BASE && !path.startsWith("//") ? path : DEFAULT_RETURN_PATH
  } catch {
    return DEFAULT_RETURN_PATH
  }
}

export function withReturnPath(authPath: "/login" | "/register", value: unknown): string {
  const path = safeReturnPath(value)
  return path === DEFAULT_RETURN_PATH ? authPath : `${authPath}?redirect=${encodeURIComponent(path)}`
}
