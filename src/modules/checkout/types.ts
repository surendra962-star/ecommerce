export interface DeliveryDetails {
  fullName: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: "India";
}

export interface CheckoutItemSnapshot {
  variantId: string;
  sku: string;
  name: string;
  variantName: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
  currency: "INR";
}

export interface CheckoutSnapshot {
  id: string;
  publicReference: string;
  cartId: string;
  currency: "INR";
  items: CheckoutItemSnapshot[];
  delivery: DeliveryDetails;
  subtotalMinor: number;
  shippingMinor: number | null;
  taxMinor: number | null;
  totalMinor: number | null;
  shippingStatus: "rules_pending";
  taxStatus: "rules_pending";
  reservationExpiresAt: string;
  createdAt: string;
  status: "checkout_snapshot";
}
