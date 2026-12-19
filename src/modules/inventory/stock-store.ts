import type { StockLedgerEntry, StockMovementType } from "./types";

const stock = new Map<string, number>([
  ["cup-clay", 8],
  ["cup-olive", 0],
  ["tote-natural", 12],
  ["throw-olive", 5],
  ["throw-oat", 9],
]);

const reserved = new Map<string, number>();
const ledger = new Map<string, StockLedgerEntry[]>();
const idempotency = new Map<string, StockLedgerEntry>();

export function getAvailableStock(variantId: string): number {
  return Math.max(0, (stock.get(variantId) ?? 0) - (reserved.get(variantId) ?? 0));
}

export function getCommittedStock(variantId: string): number {
  return reserved.get(variantId) ?? 0;
}

export function reserveStock(
  variantId: string,
  quantity: number,
  idempotencyKey?: string,
): { ok: true; available: number } | { ok: false; message: string } {
  if (idempotencyKey) {
    const previous = idempotency.get(`${variantId}:${idempotencyKey}`);
    if (previous) return { ok: true, available: getAvailableStock(variantId) };
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { ok: false, message: "Reservation quantity must be a positive integer." };
  }
  if (quantity > getAvailableStock(variantId)) {
    return { ok: false, message: "Not enough available stock to reserve." };
  }
  reserved.set(variantId, (reserved.get(variantId) ?? 0) + quantity);
  const entry: StockLedgerEntry = {
    variantId,
    movementType: "reservation",
    quantityDelta: -quantity,
    balanceAfter: getAvailableStock(variantId),
  };
  ledger.set(variantId, [...(ledger.get(variantId) ?? []), entry]);
  if (idempotencyKey) idempotency.set(`${variantId}:${idempotencyKey}`, entry);
  return { ok: true, available: getAvailableStock(variantId) };
}

export function releaseReservation(variantId: string, quantity: number): { ok: true; available: number } | { ok: false; message: string } {
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { ok: false, message: "Release quantity must be a positive integer." };
  }
  const current = reserved.get(variantId) ?? 0;
  if (quantity > current) return { ok: false, message: "Reservation quantity cannot exceed the committed quantity." };
  reserved.set(variantId, current - quantity);
  const entry: StockLedgerEntry = {
    variantId,
    movementType: "reservation_release",
    quantityDelta: quantity,
    balanceAfter: getAvailableStock(variantId),
  };
  ledger.set(variantId, [...(ledger.get(variantId) ?? []), entry]);
  return { ok: true, available: getAvailableStock(variantId) };
}

export function recordStockMovement(
  variantId: string,
  movementType: StockMovementType,
  quantityDelta: number,
  reason?: string,
  idempotencyKey?: string,
): { ok: true; balanceAfter: number } | { ok: false; message: string } {
  if (idempotencyKey) {
    const previous = idempotency.get(`${variantId}:${idempotencyKey}`);
    if (previous) return { ok: true, balanceAfter: previous.balanceAfter };
  }
  const current = stock.get(variantId) ?? 0;
  if (quantityDelta === 0 || !Number.isInteger(quantityDelta)) {
    return { ok: false, message: "Stock movement quantity must be a non-zero integer." };
  }
  if (quantityDelta < 0 && Math.abs(quantityDelta) > current) {
    return { ok: false, message: "Stock cannot become negative." };
  }
  const balanceAfter = current + quantityDelta;
  stock.set(variantId, balanceAfter);
  const entry: StockLedgerEntry = {
    variantId,
    movementType,
    quantityDelta,
    balanceAfter,
    reason,
  };
  ledger.set(variantId, [...(ledger.get(variantId) ?? []), entry]);
  if (idempotencyKey) idempotency.set(`${variantId}:${idempotencyKey}`, entry);
  return { ok: true, balanceAfter };
}

export function getStockLedger(variantId: string): readonly StockLedgerEntry[] {
  return [...(ledger.get(variantId) ?? [])];
}
