export interface CustomerProfile {
  customerId: string;
  fullName: string;
  email: string;
  phone: string;
  marketingConsent: boolean;
  transactionalConsent: boolean;
}

export interface CustomerAddress {
  id: string;
  label: "Home" | "Work" | "Other";
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: "India";
  isDefault: boolean;
}

export type AccountSession = {
  authenticated: false;
  reason: "auth_not_configured" | "not_signed_in";
} | {
  authenticated: true;
  customerId: string;
  email: string;
};
