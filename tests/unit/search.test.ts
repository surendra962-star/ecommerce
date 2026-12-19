import { describe, expect, it } from "vitest";
import { parseCatalogueSearchParams, searchCatalogue } from "../../src/modules/catalog/search";

describe("catalogue search parameters", () => {
  it("uses safe defaults", () => {
    const params = parseCatalogueSearchParams({ page: "-1", sort: "invalid", min: "bad" });
    expect(params.page).toBe(1);
    expect(params.sort).toBe("featured");
    expect(params.min).toBeNull();
  });

  it("accepts only known categories and valid numeric ranges", () => {
    const params = parseCatalogueSearchParams({
      category: ["kitchen", "unknown"],
      min: "100",
      max: "400",
      availability: "in-stock",
    });
    expect(params.category).toEqual(["kitchen"]);
    expect(params.min).toBe(10000);
    expect(params.max).toBe(40000);
  });

  it("trims and limits query text", () => {
    const params = parseCatalogueSearchParams({ q: `  ${"a".repeat(200)}  ` });
    expect(params.q).toHaveLength(100);
  });
});

describe("catalogue search", () => {
  it("finds linen products by text", () => {
    const params = parseCatalogueSearchParams({ q: "linen" });
    const result = searchCatalogue(params);
    expect(result.total).toBe(1);
    expect(result.products[0].slug).toBe("washed-linen-throw");
  });

  it("filters unavailable products", () => {
    const params = parseCatalogueSearchParams({ availability: "in-stock" });
    const result = searchCatalogue(params);
    expect(result.total).toBe(3);
  });

  it("sorts prices ascending", () => {
    const params = parseCatalogueSearchParams({ sort: "price-asc" });
    const result = searchCatalogue(params);
    expect(result.products.map((product) => product.slug)).toEqual([
      "stoneware-cup",
      "canvas-field-tote",
      "washed-linen-throw",
    ]);
  });

  it("paginates deterministically", () => {
    const params = parseCatalogueSearchParams({ perPage: "1", page: "2" });
    const result = searchCatalogue(params);
    expect(result.pageCount).toBe(3);
    expect(result.products).toHaveLength(1);
  });
});
