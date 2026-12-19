export type StockMovementType =
  | "opening"
  | "receipt"
  | "adjustment"
  | "reservation"
  | "reservation_release"
  | "commit"
  | "return"
  | "restock"
  | "damage"
  | "shrinkage";

export type OrderStatus =
  | "checkout_snapshot"
  | "awaiting_payment"
  | "paid"
  | "packed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "returned"
  | "refunded";

export type ReturnStatus =
  | "requested"
  | "approved"
  | "received"
  | "inspected"
  | "restocked"
  | "rejected"
  | "cancelled";

export interface StockLedgerEntry {
  variantId: string;
  movementType: StockMovementType;
  quantityDelta: number;
  balanceAfter: number;
  reason?: string;
  orderId?: string;
  idempotencyKey?: string;
}
