import type { OrderStatus, ReturnStatus, StockMovementType } from "./types";

const orderTransitions: Record<OrderStatus, readonly OrderStatus[]> = {
  checkout_snapshot: ["awaiting_payment", "cancelled"],
  awaiting_payment: ["paid", "cancelled"],
  paid: ["packed", "cancelled", "refunded"],
  packed: ["shipped", "cancelled"],
  shipped: ["delivered", "returned"],
  delivered: ["returned", "refunded"],
  cancelled: [],
  returned: ["refunded"],
  refunded: [],
};

export function canTransitionOrder(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  return orderTransitions[from].includes(to);
}

export function transitionOrder(
  from: OrderStatus,
  to: OrderStatus,
): { valid: true } | { valid: false; message: string } {
  return canTransitionOrder(from, to)
    ? { valid: true }
    : { valid: false, message: `Cannot transition order from ${from} to ${to}.` };
}

const returnTransitions: Record<ReturnStatus, readonly ReturnStatus[]> = {
  requested: ["approved", "cancelled", "rejected"],
  approved: ["received", "cancelled", "rejected"],
  received: ["inspected", "cancelled"],
  inspected: ["restocked", "rejected"],
  restocked: [],
  rejected: [],
  cancelled: [],
};

export function transitionReturn(
  from: ReturnStatus,
  to: ReturnStatus,
): { valid: true } | { valid: false; message: string } {
  return returnTransitions[from].includes(to)
    ? { valid: true }
    : { valid: false, message: `Cannot transition return from ${from} to ${to}.` };
}

export function validateStockMovement(
  movementType: StockMovementType,
  quantityDelta: number,
  currentStock: number,
): { valid: true } | { valid: false; message: string } {
  if (!Number.isInteger(quantityDelta) || quantityDelta === 0) {
    return { valid: false, message: "Stock movement quantity must be a non-zero integer." };
  }
  if (["reservation", "commit", "damage", "shrinkage"].includes(movementType) && quantityDelta >= 0) {
    return { valid: false, message: "This movement type must reduce stock." };
  }
  if (["receipt", "reservation_release", "return", "restock"].includes(movementType) && quantityDelta <= 0) {
    return { valid: false, message: "This movement type must increase stock." };
  }
  if (quantityDelta < 0 && Math.abs(quantityDelta) > currentStock) {
    return { valid: false, message: "Stock cannot become negative." };
  }
  return { valid: true };
}
