import { getAccountSession } from "@/modules/customers/account-store";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/account/orders/[orderId]">,
) {
  const session = await getAccountSession();
  if (!session.authenticated) {
    return Response.json({ message: "Sign-in is required." }, { status: 401 });
  }
  const { orderId } = await params;
  return Response.json({ orderId, customerId: session.customerId });
}
