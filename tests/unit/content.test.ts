import { describe, expect, it } from "vitest";
import {
  createProductStructuredData,
  getCanonicalBaseUrl,
  validateImageAltText,
} from "../../src/modules/content/seo";
import { setContentEntry, getContentEntry } from "../../src/modules/content/content-store";

describe("content SEO", () => {
  it("validates meaningful image alt text", () => {
    expect(validateImageAltText("Stoneware cup on a wooden table")).toEqual({
      valid: true,
      value: "Stoneware cup on a wooden table",
    });
  });

  it("rejects missing image alt text", () => {
    expect(validateImageAltText("")).toEqual({
      valid: false,
      message: "Image alt text must contain at least 3 characters.",
    });
  });

  it("creates product structured data with INR offers", () => {
    const data = createProductStructuredData({
      name: "Stoneware Cup",
      description: "A balanced everyday cup.",
      slug: "stoneware-cup",
      images: [{ src: "/store/hero.svg", alt: "Stoneware cup" }],
      variants: [{ sku: "DEMO-CUP", priceMinor: 149000, currency: "INR", stockQuantity: 8 }],
    });
    expect(data["@type"]).toBe("Product");
    expect(data.offers[0].priceCurrency).toBe("INR");
  });

  it("uses a safe canonical fallback", () => {
    expect(getCanonicalBaseUrl()).toMatch(/^https?:\/\//);
  });
});

describe("managed content", () => {
  it("stores a published content entry", () => {
    setContentEntry({
      key: "homepage",
      type: "homepage",
      status: "published",
      title: "Common Goods",
      body: { heading: "Useful, beautiful, lasting." },
      canonicalPath: "/",
      noindex: false,
    });
    expect(getContentEntry("homepage")?.title).toBe("Common Goods");
  });

  it("rejects canonical paths outside the site", () => {
    expect(() => setContentEntry({
      key: "invalid-canonical",
      type: "story",
      status: "draft",
      title: "Invalid",
      body: {},
      canonicalPath: "https://example.com/story",
      noindex: false,
    })).toThrow(RangeError);
  });
});
