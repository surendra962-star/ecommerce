import { describe, expect, it } from "vitest";
import { formatPriceMinor, validateVariantSelection } from "../../src/modules/catalog/validation";
import { getProductBySlug, getProductsByCollection } from "../../src/modules/catalog/data";

describe("catalogue money", () => {
  it("formats integer INR minor units", () => {
    expect(formatPriceMinor(149000, "INR")).toBe("₹1,490");
  });
  it("rejects unsafe and negative prices", () => {
    expect(() => formatPriceMinor(-1)).toThrow(RangeError);
    expect(() => formatPriceMinor(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });
});

describe("catalogue variants", () => {
  it("validates an available variant and quantity", () => {
    expect(validateVariantSelection("cup-clay", 2, ["cup-clay"], 8)).toEqual({ valid: true });
  });
  it("rejects quantities above available stock", () => {
    expect(validateVariantSelection("cup-clay", 9, ["cup-clay"], 8)).toEqual({
      valid: false,
      message: "Only 8 units are available.",
    });
  });
  it("rejects unavailable variant IDs", () => {
    expect(validateVariantSelection("cup-olive", 1, ["cup-clay"], 0).valid).toBe(false);
  });
});

describe("catalogue records", () => {
  it("finds a demo product by slug", () => {
    expect(getProductBySlug("stoneware-cup")?.name).toBe("Stoneware Cup");
  });
  it("filters published products by collection", () => {
    expect(getProductsByCollection("linen").map((product) => product.slug)).toContain("washed-linen-throw");
  });
});
