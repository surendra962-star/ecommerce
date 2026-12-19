import type { CatalogueCollection, CatalogueProduct } from "./types";

export const collections: CatalogueCollection[] = [
  { name: "The Kitchen", slug: "kitchen", description: "Quiet tools for daily preparation.", image: "/store/kitchen.svg" },
  { name: "Everyday Carry", slug: "carry", description: "Useful companions for work and travel.", image: "/store/carry.svg" },
  { name: "Quiet Linen", slug: "linen", description: "Natural textiles for unhurried spaces.", image: "/store/linen.svg" },
];

export const demoProducts: CatalogueProduct[] = [
  {
    id: "demo-stoneware-cup",
    name: "Stoneware Cup",
    slug: "stoneware-cup",
    description: "A balanced everyday cup with a softly irregular glaze and a comfortable curved handle.",
    specifications: { Material: "High-fired stoneware", Capacity: "240 ml", Origin: "India", Care: "Dishwasher safe" },
    seoTitle: "Demo Stoneware Cup",
    seoDescription: "Clearly labelled demonstration product for the Common Goods catalogue.",
    collectionSlugs: ["kitchen"],
    tags: ["cup", "ceramic", "tableware"],
    publicationStatus: "published",
    variants: [
      { id: "cup-clay", sku: "DEMO-CUP-CLAY", name: "Clay", options: { Colour: "Clay" }, priceMinor: 149000, currency: "INR", stockQuantity: 8, image: "/store/hero.svg", altText: "Clay-coloured stoneware cup demonstration image" },
      { id: "cup-olive", sku: "DEMO-CUP-OLIVE", name: "Olive", options: { Colour: "Olive" }, priceMinor: 149000, currency: "INR", stockQuantity: 0, image: "/store/kitchen.svg", altText: "Olive stoneware cup demonstration image" },
    ],
    images: [{ src: "/store/hero.svg", alt: "Stoneware cup arranged on a wood-toned table" }],
  },
  {
    id: "demo-canvas-tote",
    name: "Canvas Field Tote",
    slug: "canvas-field-tote",
    description: "A structured cotton canvas tote with broad straps and a simple interior pocket.",
    specifications: { Material: "Heavy cotton canvas", Dimensions: "38 × 34 × 12 cm", Origin: "India", Care: "Hand wash cold" },
    seoTitle: "Demo Canvas Field Tote",
    seoDescription: "Clearly labelled demonstration product for the Common Goods catalogue.",
    collectionSlugs: ["carry"],
    tags: ["bag", "canvas", "carry"],
    publicationStatus: "published",
    variants: [
      { id: "tote-natural", sku: "DEMO-TOTE-NATURAL", name: "Natural", options: { Colour: "Natural" }, priceMinor: 289000, currency: "INR", stockQuantity: 12, image: "/store/carry.svg", altText: "Natural cotton field tote demonstration image" },
    ],
    images: [{ src: "/store/carry.svg", alt: "Natural canvas field tote demonstration" }],
  },
  {
    id: "demo-linen-throw",
    name: "Washed Linen Throw",
    slug: "washed-linen-throw",
    description: "Softened linen with a relaxed drape and subtle woven texture for sofas and spare beds.",
    specifications: { Material: "100% flax linen", Dimensions: "140 × 200 cm", Origin: "India", Care: "Gentle machine wash" },
    seoTitle: "Demo Washed Linen Throw",
    seoDescription: "Clearly labelled demonstration product for the Common Goods catalogue.",
    collectionSlugs: ["linen"],
    tags: ["linen", "throw", "textile"],
    publicationStatus: "published",
    variants: [
      { id: "throw-olive", sku: "DEMO-LINEN-OLIVE", name: "Moss", options: { Colour: "Moss" }, priceMinor: 349000, currency: "INR", stockQuantity: 5, image: "/store/linen.svg", altText: "Moss washed linen throw demonstration" },
      { id: "throw-oat", sku: "DEMO-LINEN-OAT", name: "Oat", options: { Colour: "Oat" }, priceMinor: 349000, currency: "INR", stockQuantity: 9, image: "/store/linen.svg", altText: "Oat washed linen throw demonstration" },
    ],
    images: [{ src: "/store/linen.svg", alt: "Washed linen textile demonstration" }],
  },
];

export function getPublishedProducts(): CatalogueProduct[] {
  return demoProducts.filter((product) => product.publicationStatus === "published");
}

export function getProductBySlug(slug: string): CatalogueProduct | undefined {
  return getPublishedProducts().find((product) => product.slug === slug);
}

export function getCollectionBySlug(slug: string): CatalogueCollection | undefined {
  return collections.find((collection) => collection.slug === slug);
}

export function getProductsByCollection(slug: string): CatalogueProduct[] {
  return getPublishedProducts().filter((product) => product.collectionSlugs.includes(slug));
}
