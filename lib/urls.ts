// Canonical public URL, resolved server-side. Prefers the production domain
// even from a preview so shared property links stay stable, not ephemeral.
// (better-auth's origin check is separate — it needs the current deploy host.)
export function getAppUrl(): string {
  if (process.env.APP_URL) return process.env.APP_URL
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return "http://localhost:3000"
}

export const SUPPORT_EMAIL = "hola@conexory.com"

export const FLYER_TOOL_PATH = "/herramientas/generador-de-flyers"

export const EXAMPLE_PROPERTY_PATH = "/ejemplo"

export const CONNECT_AI_PATH = "/conecta-ia"
export const DASHBOARD_CONNECT_AI_PATH = `/dashboard${CONNECT_AI_PATH}`
export const DASHBOARD_INSTALL_APP_PATH = "/dashboard/instalar-app"
export const CLAUDE_DIRECTORY_URL = "https://claude.ai/directory/conexory"
