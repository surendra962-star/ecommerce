import type { DeliveryDetails } from "./types";

export type DeliveryValidation =
  | { valid: true; value: DeliveryDetails }
  | { valid: false; message: string };

export function validateDelivery(value: unknown): DeliveryValidation {
  if (!value || typeof value !== "object") {
    return { valid: false, message: "Delivery details are required." };
  }
  const data = value as Record<string, unknown>;
  const requiredText = ["fullName", "email", "phone", "addressLine1", "city", "state", "postalCode"] as const;

  for (const key of requiredText) {
    if (typeof data[key] !== "string" || data[key].trim().length < 2) {
      return { valid: false, message: "Complete all required delivery fields." };
    }
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(data.email).trim())) {
    return { valid: false, message: "Enter a valid email address." };
  }
  if (!/^[6-9]\d{9}$/.test(String(data.phone).replace(/\D/g, ""))) {
    return { valid: false, message: "Enter a valid 10-digit Indian mobile number." };
  }
  if (!/^[1-9]\d{5}$/.test(String(data.postalCode).trim())) {
    return { valid: false, message: "Enter a valid 6-digit Indian PIN code." };
  }
  if (data.country !== "India") {
    return { valid: false, message: "Checkout currently supports delivery within India only." };
  }

  return {
    valid: true,
    value: {
      fullName: String(data.fullName).trim(),
      email: String(data.email).trim(),
      phone: String(data.phone).replace(/\D/g, ""),
      addressLine1: String(data.addressLine1).trim(),
      addressLine2: typeof data.addressLine2 === "string" ? data.addressLine2.trim() : "",
      city: String(data.city).trim(),
      state: String(data.state).trim(),
      postalCode: String(data.postalCode).trim(),
      country: "India",
    },
  };
}
