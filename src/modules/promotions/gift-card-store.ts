import { createHash } from "node:crypto";

interface GiftCard {
  codeHash: string;
  originalMinor: number;
  balanceMinor: number;
  currency: "INR";
  expiresAt: number | null;
  status: "issued" | "partially_redeemed" | "redeemed" | "voided" | "expired";
}

const cards = new Map<string, GiftCard>();
const redemptionIdempotency = new Map<string, GiftCard>();

function hashCode(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

export function issueGiftCard(code: string, amountMinor: number, expiresAt: number | null = null): GiftCard {
  if (!/^[A-Z0-9_-]{8,40}$/i.test(code.trim())) {
    throw new RangeError("Gift card codes must contain 8–40 supported characters.");
  }
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 1) {
    throw new RangeError("Gift card balance must be a positive integer in paise.");
  }
  const card: GiftCard = {
    codeHash: hashCode(code),
    originalMinor: amountMinor,
    balanceMinor: amountMinor,
    currency: "INR",
    expiresAt,
    status: "issued",
  };
  cards.set(card.codeHash, card);
  return { ...card };
}

export function redeemGiftCard(
  code: string,
  amountMinor: number,
  idempotencyKey: string,
): { valid: true; balanceAfterMinor: number } | { valid: false; message: string } {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 1) {
    return { valid: false, message: "Redemption amount must be a positive integer." };
  }
  const previous = redemptionIdempotency.get(`${hashCode(code)}:${idempotencyKey}`);
  if (previous) return { valid: true, balanceAfterMinor: previous.balanceMinor };

  const card = cards.get(hashCode(code));
  if (!card) return { valid: false, message: "Gift card was not found." };
  if (card.status === "voided") return { valid: false, message: "Gift card is void." };
  if (card.expiresAt !== null && card.expiresAt <= Date.now()) return { valid: false, message: "Gift card has expired." };
  if (amountMinor > card.balanceMinor) return { valid: false, message: "Gift card balance is insufficient." };

  card.balanceMinor -= amountMinor;
  card.status = card.balanceMinor === 0 ? "redeemed" : "partially_redeemed";
  redemptionIdempotency.set(`${card.codeHash}:${idempotencyKey}`, card);
  return { valid: true, balanceAfterMinor: card.balanceMinor };
}
