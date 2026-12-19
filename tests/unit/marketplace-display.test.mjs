import { describe, expect, it } from "vitest";
import { formatPrice } from "../../client/src/api.js";
import { productImages } from "../../client/src/product-image.js";

describe("marketplace display", () => {
  it("preserves paise in prices", () => {
    expect(formatPrice(29998)).toContain("299.98");
    expect(formatPrice(30000)).toContain("300");
  });
  it("uses a category illustration when the supplied photo is a document", () => {
    const images = productImages({ name: "Cake", category: "cake", images: [
      { url: "/uploads/51bacb238f03f0b0d809bd27dd43135c.jpg" },
    ] });
    expect(images[0].url).toBe("/store/illustrations/cakes.svg");
  });
  it("keeps real product images", () => {
    expect(productImages({ name: "Cake", images: [{ url: "/cake.jpg" }] })[0].url).toBe("/cake.jpg");
  });
});
