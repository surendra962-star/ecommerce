// The supplied catalogue contains one document image in a product photo slot.
// Use a category illustration until the store replaces that photo in the admin.
const documentImage = "/uploads/51bacb238f03f0b0d809bd27dd43135c.jpg";

export function productImages(product) {
  const category = (product.category || "").toLowerCase();
  const art = /cake|pastry/.test(category) ? "cakes"
    : /biscuit|cookie/.test(category) ? "biscuits"
    : /chocolat/.test(category) ? "chocolates"
    : /bread|loaf/.test(category) ? "breads"
    : /gift|bundle/.test(category) ? "gifts" : "snacks";
  const fallback = { url: `/store/illustrations/${art}.svg`, alt: `${product.name} illustration` };
  const images = (product.images || []).filter((image) => image.url && image.url !== documentImage);
  return images.length ? images : [fallback];
}
