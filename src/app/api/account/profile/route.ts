import { NextRequest } from "next/server";
import { getAccountSession } from "@/modules/customers/account-store";
import { validateProfile } from "@/modules/customers/validation";
import { getDatabase } from "@/lib/sqlite";

export async function GET() {
  const session = await getAccountSession();
  if (!session.authenticated) {
    return Response.json({ message: "Sign-in is required." }, { status: 401 });
  }
  const profile = getDatabase().prepare(`
    select full_name, phone, marketing_consent, transactional_consent
    from customer_profiles where user_id = ?
  `).get(session.customerId) as {
    full_name: string;
    phone: string | null;
    marketing_consent: number;
    transactional_consent: number;
  } | undefined;
  return Response.json({
    customerId: session.customerId,
    profile: profile ? {
      fullName: profile.full_name,
      phone: profile.phone,
      marketingConsent: Boolean(profile.marketing_consent),
      transactionalConsent: Boolean(profile.transactional_consent),
    } : null,
  });
}

export async function PATCH(request: NextRequest) {
  const session = await getAccountSession();
  if (!session.authenticated) {
    return Response.json({ message: "Sign-in is required." }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const profile = validateProfile(body);
  if (!profile.valid) return Response.json({ message: profile.message }, { status: 422 });
  getDatabase().prepare(`
    insert into customer_profiles (
      user_id, full_name, phone, marketing_consent, transactional_consent, updated_at
    ) values (?, ?, ?, ?, 1, ?)
    on conflict(user_id) do update set
      full_name = excluded.full_name,
      phone = excluded.phone,
      marketing_consent = excluded.marketing_consent,
      updated_at = excluded.updated_at
  `).run(
    session.customerId,
    profile.value.fullName,
    profile.value.phone,
    profile.value.marketingConsent ? 1 : 0,
    new Date().toISOString(),
  );
  return Response.json({ saved: true, customerId: session.customerId, profile: profile.value });
}
