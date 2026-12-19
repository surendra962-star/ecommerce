import { describe, expect, it } from "vitest";
import { validateAddress, validateProfile } from "../../src/modules/customers/validation";
import { isAccountAuthConfigured } from "../../src/modules/customers/account-store";

describe("customer profile validation", () => {
  it("accepts explicit marketing consent", () => {
    expect(validateProfile({
      fullName: "Anita Rao",
      phone: "9876543210",
      marketingConsent: false,
    })).toEqual({
      valid: true,
      value: {
        fullName: "Anita Rao",
        phone: "9876543210",
        marketingConsent: false,
      },
    });
  });

  it("requires explicit marketing consent", () => {
    expect(validateProfile({
      fullName: "Anita Rao",
      phone: "9876543210",
    }).valid).toBe(false);
  });
});

describe("customer address validation", () => {
  it("accepts a complete Indian address", () => {
    const result = validateAddress({
      label: "Home",
      fullName: "Anita Rao",
      phone: "9876543210",
      addressLine1: "18 Market Road",
      addressLine2: "",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560001",
      country: "India",
      isDefault: true,
    });
    expect(result.valid).toBe(true);
  });

  it("rejects a non-Indian address", () => {
    expect(validateAddress({
      label: "Home",
      fullName: "Anita Rao",
      phone: "9876543210",
      addressLine1: "18 Market Road",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560001",
      country: "United States",
    }).valid).toBe(false);
  });
});

describe("customer authentication configuration", () => {
  it("reports local SQLite authentication as enabled", () => {
    expect(isAccountAuthConfigured()).toBe(true);
  });
});
