import { LISTED_PROPERTY } from "@/lib/demo-account"
import { prisma } from "@/lib/prisma"
import { cachePublicQuery } from "@/lib/public-cache"

export const getFeaturedProperties = cachePublicQuery(
  async () => {
    const properties = await prisma.property.findMany({
      where: LISTED_PROPERTY,
      orderBy: { shares: "desc" },
      take: 10,
      select: {
        id: true,
        slug: true,
        title: true,
        price: true,
        type: true,
        transactionType: true,
        city: true,
        neighborhood: true,
        images: true,
      },
    })

    return properties.map((property) => ({ ...property, price: Number(property.price) }))
  },
  "featured-properties",
)
