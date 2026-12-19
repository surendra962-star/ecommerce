export function getCanonicalBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!configured) return "http://localhost:3000";
  try {
    return new URL(configured).origin;
  } catch {
    return "http://localhost:3000";
  }
}

export function validateImageAltText(altText: unknown):
  | { valid: true; value: string }
  | { valid: false; message: string } {
  if (typeof altText !== "string" || altText.trim().length < 3) {
    return { valid: false, message: "Image alt text must contain at least 3 characters." };
  }
  if (altText.trim().length > 300) {
    return { valid: false, message: "Image alt text must not exceed 300 characters." };
  }
  return { valid: true, value: altText.trim() };
}

export function createProductStructuredData(product: {
  name: string;
  description: string;
  slug: string;
  images: { src: string; alt: string }[];
  variants: { sku: string; priceMinor: number; currency: "INR"; stockQuantity: number }[];
}) {
  const base = getCanonicalBaseUrl();
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    sku: product.variants.map((variant) => variant.sku),
    image: product.images.map((image) => new URL(image.src, base).toString()),
    url: `${base}/products/${product.slug}`,
    offers: product.variants.map((variant) => ({
      "@type": "Offer",
      sku: variant.sku,
      priceCurrency: variant.currency,
      price: (variant.priceMinor / 100).toFixed(2),
      availability: variant.stockQuantity > 0
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
    })),
  };
}
