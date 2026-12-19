import type { AccountSession } from "./types";
import { getSession } from "./local-auth-store";

export async function getAccountSession(): Promise<AccountSession> {
  const user = await getSession();
  if (!user) return { authenticated: false, reason: "not_signed_in" };
  return { authenticated: true, customerId: user.id, email: user.email };
}

export function isAccountAuthConfigured(): boolean {
  return true;
}
