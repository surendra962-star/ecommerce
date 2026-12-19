import { NextRequest } from "next/server";
import { guardAdmin } from "@/modules/admin/guard";
import { createAdminConfirmation } from "@/modules/admin/confirmation";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as {
    action?: unknown;
    resourceType?: unknown;
    resourceId?: unknown;
  } | null;

  if (!body || typeof body.action !== "string" || typeof body.resourceType !== "string") {
    return Response.json({ message: "Action and resource type are required." }, { status: 400 });
  }

  const guard = await guardAdmin("catalogue:write");
  if (!guard.allowed) return Response.json({ message: guard.message }, { status: guard.status });

  const confirmation = createAdminConfirmation(
    body.action,
    body.resourceType,
    typeof body.resourceId === "string" ? body.resourceId : undefined,
  );
  return Response.json({
    confirmationToken: confirmation.token,
    expiresAt: new Date(confirmation.expiresAt).toISOString(),
  }, { status: 201 });
}
