import type { MetadataRoute } from "next"
import { buildRobots } from "@/lib/indexing"
import { getAppUrl } from "@/lib/urls"

const BASE_URL = getAppUrl()

export default function robots(): MetadataRoute.Robots {
  return buildRobots(process.env.VERCEL_ENV, `${BASE_URL}/sitemap.xml`)
}
