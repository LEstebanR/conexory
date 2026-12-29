import type { PropertyViewData } from "@/app/p/[slug]/property-view"
import { EXAMPLE_PHOTOS } from "@/components/example-listing"
import { SUPPORT_EMAIL } from "@/lib/urls"

// The landing mocks' listing as a full property. Keep the price in sync with EXAMPLE_LISTING.
export const EXAMPLE_PROPERTY: PropertyViewData = {
  id: "example",
  slug: "apto-el-poblado",
  title: "Apartamento con balcón y vista en El Poblado",
  titleEn: null,
  type: "apartment",
  transactionType: "sale",
  price: 780_000_000,
  previousPrice: 820_000_000,
  state: "Antioquia",
  city: "Medellín",
  neighborhood: "El Poblado",
  area: 95,
  landArea: null,
  bedrooms: 3,
  bathrooms: 2,
  parking: 1,
  gatedCommunity: true,
  description:
    "Apartamento iluminado, con balcón y vista a las montañas. Sala y comedor amplios, cocina abierta y tres habitaciones.\n\nEstá en unidad cerrada, con parqueadero cubierto, cerca de parques, restaurantes y transporte.",
  descriptionEn: null,
  images: Object.values(EXAMPLE_PHOTOS).map(({ src }) => src),
  videoUrl: null,
  latitude: 6.2103,
  longitude: -75.5703,
  showContact: true,
  user: {
    name: "Ana Restrepo",
    email: SUPPORT_EMAIL,
    image: "/marketing/agent-avatar.jpg",
    location: "Medellín, Antioquia",
    bio: "Te ayudo a encontrar o vender tu próximo hogar en Medellín.",
    bioEn: null,
    phone: "3000000000",
    phoneIsWhatsapp: true,
    instagram: null,
    facebook: null,
    tiktok: null,
    linkedin: null,
    youtube: null,
  },
}
