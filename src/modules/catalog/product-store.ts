import type { CatalogueProduct } from "./types";
import { demoProducts } from "./data";

// In-memory product repository for runtime administration
const activeProducts: CatalogueProduct[] = [...demoProducts];

export function getAllProducts(): CatalogueProduct[] {
  return [...activeProducts];
}

export function addProduct(product: CatalogueProduct): CatalogueProduct {
  activeProducts.unshift(product);
  return product;
}

export function updateProductStock(variantId: string, quantity: number): boolean {
  for (const product of activeProducts) {
    const variant = product.variants.find((v) => v.id === variantId);
    if (variant) {
      variant.stockQuantity = quantity;
      return true;
    }
  }
  return false;
}

