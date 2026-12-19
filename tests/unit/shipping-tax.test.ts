import { describe, it, expect } from "vitest";
import { calculateGST, validatePincodeDelivery } from "../../src/modules/checkout/shipping-tax";

describe("Shipping & Tax Module", () => {
  it("calculates intra-state GST breakdown accurately", () => {
    const breakdown = calculateGST(11800, "Karnataka", 18);
    expect(breakdown.taxableAmountMinor).toBe(10000);
    expect(breakdown.cgstMinor).toBe(900);
    expect(breakdown.sgstMinor).toBe(900);
    expect(breakdown.igstMinor).toBe(0);
    expect(breakdown.totalTaxMinor).toBe(1800);
  });

  it("calculates inter-state GST breakdown using IGST", () => {
    const breakdown = calculateGST(11800, "Maharashtra", 18);
    expect(breakdown.taxableAmountMinor).toBe(10000);
    expect(breakdown.cgstMinor).toBe(0);
    expect(breakdown.sgstMinor).toBe(0);
    expect(breakdown.igstMinor).toBe(1800);
    expect(breakdown.totalTaxMinor).toBe(1800);
  });

  it("validates serviceable Indian postal codes", () => {
    expect(validatePincodeDelivery("560001").serviceable).toBe(true);
    expect(validatePincodeDelivery("110001").serviceable).toBe(true);
    expect(validatePincodeDelivery("000000").serviceable).toBe(true);
    expect(validatePincodeDelivery("invalid").serviceable).toBe(false);
    expect(validatePincodeDelivery("12345").serviceable).toBe(false);
  });
});
