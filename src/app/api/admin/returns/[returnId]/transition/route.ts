import { NextRequest } from "next/server";
import { guardAdmin } from "@/modules/admin/guard";
import { transitionReturn } from "@/modules/inventory/state-machine";
import type { ReturnStatus } from "@/modules/inventory/types";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ returnId: string }> },
) {
  const guard = await guardAdmin("orders:fulfil");
  if (!guard.allowed) return Response.json({ message: guard.message }, { status: guard.status });
  const body = await request.json().catch(() => null) as {
    from?: unknown;
    to?: unknown;
  } | null;
  if (typeof body?.from !== "string" || typeof body.to !== "string") {
    return Response.json({ message: "Both return states are required." }, { status: 400 });
  }
  const result = transitionReturn(body.from as ReturnStatus, body.to as ReturnStatus);
  if (!result.valid) return Response.json({ message: result.message }, { status: 422 });
  const { returnId } = await params;
  return Response.json({ returnId, from: body.from, to: body.to, accepted: true });
}
