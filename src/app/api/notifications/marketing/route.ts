import { NextRequest } from "next/server";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { customerId?: unknown; consent?: unknown } | null;
  if (!body || typeof body.customerId !== "string" || typeof body.consent !== "boolean") {
    return Response.json({ message: "Customer ID and explicit consent are required." }, { status: 400 });
  }
  return Response.json({
    accepted: false,
    message: "Marketing delivery is not configured; consent must remain separate from transactional messages.",
  }, { status: 501 });
}
