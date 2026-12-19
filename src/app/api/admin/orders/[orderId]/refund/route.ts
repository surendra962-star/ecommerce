import { NextRequest } from "next/server";
import { guardAdmin } from "@/modules/admin/guard";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> },
) {
  const guard = await guardAdmin("orders:refund");
  if (!guard.allowed) return Response.json({ message: guard.message }, { status: guard.status });
  await request.json().catch(() => null);
  const { orderId } = await params;
  return Response.json({
    accepted: false,
    message: "Refund initiation requires verified Razorpay provider state and an audited manual-resolution workflow.",
    orderId,
  }, { status: 501 });
}
