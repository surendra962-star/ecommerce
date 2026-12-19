import { guardAdmin } from "@/modules/admin/guard";
import { getDatabase } from "@/lib/sqlite";

export async function GET() {
  const guard = await guardAdmin("staff:audit");
  if (!guard.allowed) return Response.json({ message: guard.message }, { status: guard.status });
  const data = getDatabase().prepare(`
    select id, email, event, created_at
    from auth_audit_events
    order by created_at desc
    limit 100
  `).all() as Array<{ id: string; email: string; event: string; created_at: string }>;
  const logs = data.map((event) => ({
    id: event.id,
    email: "",
    loginType: "password" as const,
    status: "verified" as const,
    timestamp: event.created_at,
  }));
  return Response.json({ logs });
}

