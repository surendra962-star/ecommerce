import type { StaffPermission, StaffSession } from "./types";
import { hasPermission } from "./permissions";
import { getLocalStaffSession } from "./local-session";

export type AdminGuardResult =
  | { allowed: true; session: StaffSession }
  | { allowed: false; status: 401 | 403 | 503; message: string };

export async function guardAdmin(permission: StaffPermission): Promise<AdminGuardResult> {
  const session = await getLocalStaffSession();
  if (!session.authenticated) {
    return { allowed: false, status: 401, message: "Staff sign-in is required." };
  }
  if (!hasPermission(session, permission)) {
    return { allowed: false, status: 403, message: "This staff role cannot perform that action." };
  }
  return { allowed: true, session };
}
