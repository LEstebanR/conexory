import type { MetadataRoute } from "next"

// Only the production deployment is indexable. Preview hosts
// (*.vercel.app) were showing up as referrers in Search Console.
export function isProductionDeployment(vercelEnv: string | undefined): boolean {
  return vercelEnv === "production"
}

export function buildRobots(vercelEnv: string | undefined, sitemapUrl: string): MetadataRoute.Robots {
  if (!isProductionDeployment(vercelEnv)) {
    return { rules: { userAgent: "*", disallow: "/" } }
  }
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/dashboard", "/admin", "/api/"],
      },
    ],
    sitemap: sitemapUrl,
  }
}

export function noindexHeaders(vercelEnv: string | undefined) {
  if (isProductionDeployment(vercelEnv)) return []
  return [
    {
      source: "/:path*",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    },
  ]
}
