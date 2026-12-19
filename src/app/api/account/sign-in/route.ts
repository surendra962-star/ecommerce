import { NextRequest } from "next/server";
import { checkRateLimit, getClientIdentifier } from "@/modules/security/rate-limit";
import { createSession, createUser, verifyPassword } from "@/modules/customers/local-auth-store";

export async function POST(request: NextRequest) {
  const rateLimit = checkRateLimit(`sign-in:${getClientIdentifier(request)}`, 10, 60_000);
  if (!rateLimit.allowed) {
    return Response.json(
      { message: "Too many sign-in requests. Please retry later." },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSeconds) } },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    email?: unknown;
    password?: unknown;
    action?: "password" | "register";
  } | null;

  if (
    !body ||
    typeof body.email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)
  ) {
    return Response.json({ message: "Enter a valid email address." }, { status: 400 });
  }
  if (typeof body.password !== "string") {
    return Response.json({ message: "A password is required." }, { status: 400 });
  }

  if (body.action === "register") {
    const created = createUser(body.email, body.password);
    if (!created.ok) return Response.json({ message: created.message }, { status: 400 });
    await createSession(created.user.id);
    return Response.json({ message: "Account created successfully.", user: created.user });
  }

  if (body.action === "password") {
    const verified = verifyPassword(body.email, body.password);
    if (!verified.ok) return Response.json({ message: verified.message }, { status: 401 });
    await createSession(verified.user.id);
    return Response.json({ message: "Signed in successfully.", user: verified.user });
  }

  return Response.json({ message: "Password sign-in or registration is required." }, { status: 400 });
}
