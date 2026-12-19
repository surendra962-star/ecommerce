import { NextRequest } from "next/server";
import { createSession, verifyPassword } from "@/modules/customers/local-auth-store";
import { getLocalStaffSession, logoutLocalSession } from "@/modules/admin/local-session";
import { getDatabase } from "@/lib/sqlite";

export async function GET() {
  return Response.json(await getLocalStaffSession());
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as {
    email?: unknown;
    password?: unknown;
    action?: string;
  } | null;

  if (body?.action === "logout") {
    await logoutLocalSession();
    return Response.json({ success: true, message: "Logged out successfully." });
  }

  if (typeof body?.email !== "string" || typeof body?.password !== "string") {
    return Response.json({ message: "Staff email and password are required." }, { status: 400 });
  }

  const verified = verifyPassword(body.email, body.password);
  if (!verified.ok) return Response.json({ message: verified.message }, { status: 401 });

  const staff = getDatabase().prepare(`
    select id, role
    from staff_members
    where user_id = ? and active = 1
  `).get(verified.user.id) as { id: string; role: string } | undefined;

  if (!staff) {
    return Response.json({ message: "This account has no active staff role." }, { status: 403 });
  }

  await createSession(verified.user.id);
  return Response.json({
    success: true,
    session: { authenticated: true, staffId: staff.id, role: staff.role },
  });
}
