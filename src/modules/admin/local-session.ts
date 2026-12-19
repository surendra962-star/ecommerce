import { getDatabase } from "@/lib/sqlite";
import { clearSession, getSession } from "@/modules/customers/local-auth-store";
import type { StaffRole, StaffSession } from "./types";

export async function getLocalStaffSession(): Promise<StaffSession> {
  const user = await getSession();
  if (!user) {
    return { authenticated: false, staffId: null, role: null };
  }

  const staff = getDatabase().prepare(`
    select id, role
    from staff_members
    where user_id = ? and active = 1
  `).get(user.id) as { id: string; role: StaffRole } | undefined;

  if (!staff) {
    return { authenticated: false, staffId: null, role: null };
  }

  return { authenticated: true, staffId: staff.id, role: staff.role };
}

export async function logoutLocalSession(): Promise<void> {
  await clearSession();
}
