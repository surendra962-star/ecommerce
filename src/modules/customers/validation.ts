import type { CustomerAddress, CustomerProfile } from "./types";

export function validateProfile(value: unknown):
  | { valid: true; value: Pick<CustomerProfile, "fullName" | "phone" | "marketingConsent"> }
  | { valid: false; message: string } {
  if (!value || typeof value !== "object") return { valid: false, message: "Profile details are required." };
  const data = value as Record<string, unknown>;
  if (typeof data.fullName !== "string" || data.fullName.trim().length < 2) {
    return { valid: false, message: "Enter a valid full name." };
  }
  if (typeof data.phone !== "string" || !/^[6-9]\d{9}$/.test(data.phone.replace(/\D/g, ""))) {
    return { valid: false, message: "Enter a valid 10-digit Indian mobile number." };
  }
  if (typeof data.marketingConsent !== "boolean") {
    return { valid: false, message: "Marketing consent must be explicitly true or false." };
  }
  return {
    valid: true,
    value: {
      fullName: data.fullName.trim(),
      phone: data.phone.replace(/\D/g, ""),
      marketingConsent: data.marketingConsent,
    },
  };
}

export function validateAddress(value: unknown):
  | { valid: true; value: Omit<CustomerAddress, "id"> }
  | { valid: false; message: string } {
  if (!value || typeof value !== "object") return { valid: false, message: "Address details are required." };
  const data = value as Record<string, unknown>;
  const required = ["fullName", "phone", "addressLine1", "city", "state", "postalCode"] as const;
  for (const key of required) {
    if (typeof data[key] !== "string" || data[key].trim().length < 2) {
      return { valid: false, message: "Complete all required address fields." };
    }
  }
  if (!/^[6-9]\d{9}$/.test(String(data.phone).replace(/\D/g, ""))) {
    return { valid: false, message: "Enter a valid 10-digit Indian mobile number." };
  }
  if (!/^[1-9]\d{5}$/.test(String(data.postalCode).trim())) {
    return { valid: false, message: "Enter a valid 6-digit Indian PIN code." };
  }
  if (data.country !== "India") {
    return { valid: false, message: "The address country must be India." };
  }
  const label = data.label === "Work" || data.label === "Other" ? data.label : "Home";
  return {
    valid: true,
    value: {
      label,
      fullName: String(data.fullName).trim(),
      phone: String(data.phone).replace(/\D/g, ""),
      addressLine1: String(data.addressLine1).trim(),
      addressLine2: typeof data.addressLine2 === "string" ? data.addressLine2.trim() : "",
      city: String(data.city).trim(),
      state: String(data.state).trim(),
      postalCode: String(data.postalCode).trim(),
      country: "India",
      isDefault: data.isDefault === true,
    },
  };
}
