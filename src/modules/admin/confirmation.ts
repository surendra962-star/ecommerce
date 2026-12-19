import { randomUUID } from "node:crypto";

interface ConfirmationToken {
  token: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  expiresAt: number;
  consumed: boolean;
}

const confirmations = new Map<string, ConfirmationToken>();
const lifetimeMs = 10 * 60 * 1000;

export function createAdminConfirmation(
  action: string,
  resourceType: string,
  resourceId?: string,
): ConfirmationToken {
  if (!action.trim() || !resourceType.trim()) {
    throw new RangeError("Confirmation action and resource type are required.");
  }
  const token: ConfirmationToken = {
    token: randomUUID(),
    action,
    resourceType,
    resourceId,
    expiresAt: Date.now() + lifetimeMs,
    consumed: false,
  };
  confirmations.set(token.token, token);
  return token;
}

export function consumeAdminConfirmation(
  tokenValue: string,
  action: string,
  resourceType: string,
  resourceId?: string,
): { valid: true } | { valid: false; message: string } {
  const token = confirmations.get(tokenValue);
  if (!token) return { valid: false, message: "Confirmation token is invalid." };
  if (token.consumed) return { valid: false, message: "Confirmation token was already used." };
  if (token.expiresAt <= Date.now()) return { valid: false, message: "Confirmation token expired." };
  if (
    token.action !== action
    || token.resourceType !== resourceType
    || token.resourceId !== resourceId
  ) {
    return { valid: false, message: "Confirmation does not match this action." };
  }
  token.consumed = true;
  return { valid: true };
}
