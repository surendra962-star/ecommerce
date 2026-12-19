export type PublicationStatus = "draft" | "published" | "archived";

export interface CatalogueVariant {
  id: string;
  sku: string;
  name: string;
  options: Record<string, string>;
  priceMinor: number;
  currency: "INR";
  stockQuantity: number;
  image: string;
  altText: string;
}

export interface CatalogueProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  specifications: Record<string, string>;
  seoTitle: string;
  seoDescription: string;
  collectionSlugs: string[];
  tags: string[];
  variants: CatalogueVariant[];
  images: { src: string; alt: string }[];
  publicationStatus: PublicationStatus;
}

export interface CatalogueCollection {
  name: string;
  slug: string;
  description: string;
  image: string;
}
