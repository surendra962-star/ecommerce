import type { CatalogueProduct } from "./types";
import { collections, getPublishedProducts } from "./data";

export const SEARCH_SORTS = ["featured", "price-asc", "price-desc", "name"] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export interface CatalogueSearchParams {
  q: string;
  category: string[];
  material: string;
  min: number | null;
  max: number | null;
  availability: "all" | "in-stock";
  sort: SearchSort;
  page: number;
  perPage: number;
}

const categorySlugs = new Set(collections.map((collection) => collection.slug));

export function parseCatalogueSearchParams(
  searchParams: Record<string, string | string[] | undefined>,
): CatalogueSearchParams {
  const single = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;

  const rawCategories = Array.isArray(searchParams.category)
    ? searchParams.category
    : typeof searchParams.category === "string"
      ? [searchParams.category]
      : [];

  const parseMinorUnitPrice = (value: string | undefined, fallback: number | null) => {
    if (!value) return fallback;
    if (!/^\d{1,7}$/.test(value)) return fallback;
    const rupees = Number(value);
    if (!Number.isSafeInteger(rupees) || rupees < 0) return fallback;
    return rupees * 100;
  };

  const sortValue = single(searchParams.sort);
  const sort: SearchSort = SEARCH_SORTS.includes(sortValue as SearchSort)
    ? (sortValue as SearchSort)
    : "featured";

  const pageValue = Number(single(searchParams.page));
  const page = Number.isInteger(pageValue) && pageValue > 0 ? pageValue : 1;
  const perPageValue = Number(single(searchParams.perPage));
  const perPage = Number.isInteger(perPageValue) && perPageValue >= 1 && perPageValue <= 24
    ? perPageValue
    : 12;

  return {
    q: (single(searchParams.q) ?? "").trim().slice(0, 100),
    category: [...new Set(rawCategories)].filter((slug) => categorySlugs.has(slug)).slice(0, 10),
    material: (single(searchParams.material) ?? "").trim().slice(0, 50),
    min: parseMinorUnitPrice(single(searchParams.min), null),
    max: parseMinorUnitPrice(single(searchParams.max), null),
    availability: single(searchParams.availability) === "in-stock" ? "in-stock" : "all",
    sort,
    page,
    perPage,
  };
}

function lowestPrice(product: CatalogueProduct): number {
  return Math.min(...product.variants.map((variant) => variant.priceMinor));
}

function totalStock(product: CatalogueProduct): number {
  return product.variants.reduce((total, variant) => total + variant.stockQuantity, 0);
}

export function searchCatalogue(params: CatalogueSearchParams): {
  products: CatalogueProduct[];
  total: number;
  pageCount: number;
} {
  const query = params.q.toLowerCase();
  let products = getPublishedProducts().filter((product) => {
    const searchable = [
      product.name,
      product.description,
      product.seoTitle,
      ...product.tags,
      ...Object.values(product.specifications),
      ...product.variants.flatMap((variant) => [variant.name, variant.sku, ...Object.values(variant.options)]),
    ].join(" ").toLowerCase();

    if (query && !searchable.includes(query)) return false;
    if (params.category.length && !product.collectionSlugs.some((slug) => params.category.includes(slug))) return false;
    if (params.material && !(Object.entries(product.specifications).some(([key, value]) =>
      key.toLowerCase() === "material" && value.toLowerCase().includes(params.material.toLowerCase()),
    ) || searchable.includes(params.material.toLowerCase()))) return false;
    if (params.availability === "in-stock" && totalStock(product) === 0) return false;

    const price = lowestPrice(product);
    if (params.min !== null && price < params.min) return false;
    if (params.max !== null && price > params.max) return false;
    return true;
  });

  products = [...products].sort((a, b) => {
    if (params.sort === "price-asc") return lowestPrice(a) - lowestPrice(b);
    if (params.sort === "price-desc") return lowestPrice(b) - lowestPrice(a);
    if (params.sort === "name") return a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name);
  });

  const total = products.length;
  const pageCount = Math.max(1, Math.ceil(total / params.perPage));
  const currentPage = Math.min(params.page, pageCount);
  const start = (currentPage - 1) * params.perPage;

  return {
    products: products.slice(start, start + params.perPage),
    total,
    pageCount,
  };
}

export function getActiveFilterCount(params: CatalogueSearchParams): number {
  return params.category.length
    + (params.material ? 1 : 0)
    + (params.min !== null ? 1 : 0)
    + (params.max !== null ? 1 : 0)
    + (params.availability === "in-stock" ? 1 : 0);
}
