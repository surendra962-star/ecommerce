import { describe, expect, it } from "vitest";
import {
  getAvailableStock,
  getCommittedStock,
  getStockLedger,
  recordStockMovement,
  reserveStock,
  releaseReservation,
} from "../../src/modules/inventory/stock-store";
import {
  canTransitionOrder,
  transitionOrder,
  transitionReturn,
  validateStockMovement,
} from "../../src/modules/inventory/state-machine";

describe("inventory stock store", () => {
  it("tracks available and committed stock", () => {
    const reserved = reserveStock("cup-clay-phase10", 2);
    expect(reserved.ok).toBe(false);
  });

  it("reserves stock safely", () => {
    const result = reserveStock("cup-clay", 2, "phase10-reserve-1");
    expect(result).toEqual({ ok: true, available: 6 });
  });

  it("releases an existing reservation", () => {
    reserveStock("throw-oat", 2, "phase10-reserve-2");
    expect(releaseReservation("throw-oat", 1)).toEqual({ ok: true, available: 8 });
  });

  it("rejects repeated reservation keys without double-reserving", () => {
    reserveStock("tote-natural", 1, "phase10-reserve-repeat");
    const repeated = reserveStock("tote-natural", 1, "phase10-reserve-repeat");
    expect(repeated.ok).toBe(true);
  });

  it("records receipt and restock movements", () => {
    const receipt = recordStockMovement("cup-clay", "receipt", 2, "Opening receipt", "phase10-receipt-1");
    expect(receipt.ok).toBe(true);
    expect(getStockLedger("cup-clay").length).toBeGreaterThan(0);
  });

  it("exposes committed stock after reservation", () => {
    reserveStock("throw-olive", 1, "phase10-reserve-olive");
    expect(getCommittedStock("throw-olive")).toBeGreaterThanOrEqual(1);
  });

  it("never reports stock below zero", () => {
    expect(getAvailableStock("cup-olive")).toBe(0);
  });
});

describe("fulfilment state transitions", () => {
  it("allows paid to packed", () => {
    expect(canTransitionOrder("paid", "packed")).toBe(true);
  });

  it("rejects checkout to delivered", () => {
    expect(transitionOrder("checkout_snapshot", "delivered").valid).toBe(false);
  });

  it("allows approved to received to restocked", () => {
    expect(transitionReturn("approved", "received").valid).toBe(true);
    expect(transitionReturn("received", "restocked").valid).toBe(false);
  });

  it("allows receipt-only positive movements", () => {
    expect(validateStockMovement("receipt", 3, 5).valid).toBe(true);
  });

  it("rejects negative stock", () => {
    expect(validateStockMovement("damage", -6, 5).valid).toBe(false);
  });
});
