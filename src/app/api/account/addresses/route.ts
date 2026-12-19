import { NextRequest } from "next/server";
import { getAccountSession } from "@/modules/customers/account-store";
import { validateAddress } from "@/modules/customers/validation";
import { getDatabase } from "@/lib/sqlite";
import { randomBytes } from "node:crypto";

export async function GET() {
  const session = await getAccountSession();
  if (!session.authenticated) return Response.json({ message: "Sign-in is required." }, { status: 401 });
  const addresses = getDatabase().prepare(`
    select id, label, full_name, phone, address_line1, address_line2,
      city, state, postal_code, country, is_default
    from customer_addresses
    where user_id = ?
    order by is_default desc, created_at desc
  `).all(session.customerId);
  return Response.json({ addresses, customerId: session.customerId });
}

export async function POST(request: NextRequest) {
  const session = await getAccountSession();
  if (!session.authenticated) return Response.json({ message: "Sign-in is required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const address = validateAddress(body);
  if (!address.valid) return Response.json({ message: address.message }, { status: 422 });
  const database = getDatabase();
  if (address.value.isDefault) {
    database.prepare("update customer_addresses set is_default = 0 where user_id = ?").run(session.customerId);
  }
  const timestamp = new Date().toISOString();
  database.prepare(`
    insert into customer_addresses (
      id, user_id, label, full_name, phone, address_line1, address_line2,
      city, state, postal_code, country, is_default, created_at, updated_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    randomBytes(16).toString("hex"),
    session.customerId,
    address.value.label,
    address.value.fullName,
    address.value.phone,
    address.value.addressLine1,
    address.value.addressLine2,
    address.value.city,
    address.value.state,
    address.value.postalCode,
    "IN",
    address.value.isDefault ? 1 : 0,
    timestamp,
    timestamp,
  );
  return Response.json({ saved: true, customerId: session.customerId, address: address.value }, { status: 201 });
}
