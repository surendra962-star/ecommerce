import { getAccountSession } from "@/modules/customers/account-store";

export async function GET() {
  const session = await getAccountSession();
  if (!session.authenticated) {
    return Response.json({ message: "Sign-in is required." }, { status: 401 });
  }
  return Response.json({ orders: [], customerId: session.customerId });
}
