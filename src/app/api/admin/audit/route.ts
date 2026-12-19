import { guardAdmin } from "@/modules/admin/guard";
import { getAdminAuditEvents } from "@/modules/admin/audit-store";

export async function GET(request: Request) {
  const guard = await guardAdmin("staff:audit");
  if (!guard.allowed) return Response.json({ message: guard.message }, { status: guard.status });
  const limit = Number(new URL(request.url).searchParams.get("limit") ?? "50");
  return Response.json({ events: getAdminAuditEvents(limit) });
}
