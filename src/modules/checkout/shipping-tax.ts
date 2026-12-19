export interface TaxBreakdown {
  taxableAmountMinor: number;
  cgstMinor: number;
  sgstMinor: number;
  igstMinor: number;
  totalTaxMinor: number;
  gstRatePercent: number;
}

const STORE_ORIGIN_STATE = "Karnataka";

export function calculateGST(
  amountMinor: number,
  destinationState: string,
  gstRatePercent: number = 18
): TaxBreakdown {
  if (amountMinor <= 0) {
    return {
      taxableAmountMinor: 0,
      cgstMinor: 0,
      sgstMinor: 0,
      igstMinor: 0,
      totalTaxMinor: 0,
      gstRatePercent,
    };
  }

  const isIntraState =
    destinationState.trim().toLowerCase() === STORE_ORIGIN_STATE.toLowerCase();

  // Price in store is inclusive of GST
  const taxableAmountMinor = Math.round((amountMinor * 100) / (100 + gstRatePercent));
  const totalTaxMinor = amountMinor - taxableAmountMinor;

  if (isIntraState) {
    const halfTax = Math.round(totalTaxMinor / 2);
    return {
      taxableAmountMinor,
      cgstMinor: halfTax,
      sgstMinor: totalTaxMinor - halfTax,
      igstMinor: 0,
      totalTaxMinor,
      gstRatePercent,
    };
  }

  return {
    taxableAmountMinor,
    cgstMinor: 0,
    sgstMinor: 0,
    igstMinor: totalTaxMinor,
    totalTaxMinor,
    gstRatePercent,
  };
}

export function validatePincodeDelivery(pincode: string): {
  serviceable: boolean;
  state?: string;
  city?: string;
  standardDays?: number;
  codAvailable?: boolean;
} {
  const clean = pincode.trim();
  if (!/^\d{6}$/.test(clean)) {
    return { serviceable: false };
  }

  // Tier 1 and metro hubs prefix mapping
  const prefix = clean.substring(0, 2);
  const isSouth = ["56", "57", "58", "60", "61", "62", "63", "64", "67", "68", "69", "50", "51", "52", "53"].includes(prefix);
  const isWest = ["40", "41", "42", "43", "44", "38", "39"].includes(prefix);
  const isNorth = ["11", "12", "13", "14", "15", "16", "20", "21", "22", "23", "24", "25", "26", "27", "28", "30", "31", "32", "33", "34"].includes(prefix);

  if (isSouth || isWest || isNorth) {
    return {
      serviceable: true,
      standardDays: isSouth ? 3 : 5,
      codAvailable: true,
    };
  }

  // Standard pan-India fallback
  return {
    serviceable: true,
    standardDays: 6,
    codAvailable: false,
  };
}

