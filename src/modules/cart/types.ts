export interface CartLine {
  variantId: string;
  quantity: number;
}

export interface CartItem {
  variantId: string;
  productName: string;
  productSlug: string;
  variantName: string;
  quantity: number;
  unitPriceMinor: number;
  currency: "INR";
  lineTotalMinor: number;
  stockQuantity: number;
  image: string;
  altText: string;
  priceChanged: boolean;
}

export interface CartSummary {
  items: CartItem[];
  itemCount: number;
  subtotalMinor: number;
  currency: "INR";
  changedPrices: boolean;
  unavailableItems: boolean;
}
