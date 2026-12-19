import { NextRequest } from "next/server";
import { guardAdmin } from "@/modules/admin/guard";
import { recordStockMovement, reserveStock, releaseReservation } from "@/modules/inventory/stock-store";
import type { StockMovementType } from "@/modules/inventory/types";

const movementTypes = new Set<StockMovementType>([
  "opening", "receipt", "adjustment", "reservation", "reservation_release",
  "commit", "return", "restock", "damage", "shrinkage",
]);

export async function POST(request: NextRequest) {
  const guard = await guardAdmin("inventory:write");
  if (!guard.allowed) return Response.json({ message: guard.message }, { status: guard.status });

  const body = await request.json().catch(() => null) as {
    action?: unknown;
    variantId?: unknown;
    quantity?: unknown;
    movementType?: unknown;
    reason?: unknown;
    idempotencyKey?: unknown;
  } | null;
  if (
    !body
    || typeof body.action !== "string"
    || typeof body.variantId !== "string"
    || typeof body.quantity !== "number"
  ) {
    return Response.json({ message: "Action, variant ID and quantity are required." }, { status: 400 });
  }

  if (body.action === "reserve") {
    const result = reserveStock(
      body.variantId,
      body.quantity,
      typeof body.idempotencyKey === "string" ? body.idempotencyKey : undefined,
    );
    return result.ok
      ? Response.json(result)
      : Response.json({ message: result.message }, { status: 422 });
  }
  if (body.action === "release") {
    const result = releaseReservation(body.variantId, body.quantity);
    return result.ok
      ? Response.json(result)
      : Response.json({ message: result.message }, { status: 422 });
  }
  if (
    body.action === "movement"
    && typeof body.movementType === "string"
    && movementTypes.has(body.movementType as StockMovementType)
  ) {
    const result = recordStockMovement(
      body.variantId,
      body.movementType as StockMovementType,
      body.quantity,
      typeof body.reason === "string" ? body.reason : undefined,
      typeof body.idempotencyKey === "string" ? body.idempotencyKey : undefined,
    );
    return result.ok
      ? Response.json(result)
      : Response.json({ message: result.message }, { status: 422 });
  }
  return Response.json({ message: "Unsupported inventory action." }, { status: 400 });
}
