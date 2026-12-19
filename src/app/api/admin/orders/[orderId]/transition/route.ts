import { NextRequest } from "next/server";
import { guardAdmin } from "@/modules/admin/guard";
import { transitionOrder } from "@/modules/inventory/state-machine";
import type { OrderStatus } from "@/modules/inventory/types";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> },
) {
  const guard = await guardAdmin("orders:fulfil");
  if (!guard.allowed) return Response.json({ message: guard.message }, { status: guard.status });
  const body = await request.json().catch(() => null) as {
    from?: unknown;
    to?: unknown;
  } | null;
  if (typeof body?.from !== "string" || typeof body.to !== "string") {
    return Response.json({ message: "Both order states are required." }, { status: 400 });
  }
  const result = transitionOrder(body.from as OrderStatus, body.to as OrderStatus);
  if (!result.valid) return Response.json({ message: result.message }, { status: 422 });
  const { orderId } = await params;
  return Response.json({ orderId, from: body.from, to: body.to, accepted: true });
}
