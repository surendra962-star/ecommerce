export function formatPriceMinor(priceMinor: number, currency = "INR"): string {
  if (!Number.isSafeInteger(priceMinor) || priceMinor < 0) {
    throw new RangeError("Price must be a non-negative safe integer in minor units.");
  }

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(priceMinor / 100);
}

export function validateVariantSelection(
  variantId: string,
  quantity: number,
  availableVariantIds: string[],
  stockQuantity?: number,
): { valid: true } | { valid: false; message: string } {
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { valid: false, message: "Quantity must be a whole number greater than zero." };
  }
  if (quantity > 10) {
    return { valid: false, message: "A maximum of 10 units can be selected." };
  }
  if (!availableVariantIds.includes(variantId)) {
    return { valid: false, message: "Please select an available variant." };
  }
  if (stockQuantity !== undefined && quantity > stockQuantity) {
    return { valid: false, message: `Only ${stockQuantity} units are available.` };
  }
  return { valid: true };
}
