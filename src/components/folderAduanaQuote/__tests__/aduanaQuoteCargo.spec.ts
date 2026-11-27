import { describe, expect, test } from "vitest";
import { chargeableWeight, isAir, isFcl, pieceTotals, volumetricWeight } from "@/components/folderAduanaQuote/aduanaQuoteCargo";

describe("pieceTotals", () => {
  test("adds packages, converts each row's units and rounds weight to cents and volume to 4 decimals", () => {
    const totals = pieceTotals([
      { packages: 2, length: 50, width: 40, height: 30, lengthUnit: 1, weightPerPackage: 10, weightUnit: 1 },
      { packages: 1, length: 1, width: 1, height: 1, lengthUnit: 2, weightPerPackage: 2, weightUnit: 2 },
    ]);

    expect(totals).toEqual({ packages: 3, weight_kg: 20.91, volume_m3: 1.12 });
  });

  test("no rows give zeros", () => {
    expect(pieceTotals([])).toEqual({ packages: 0, weight_kg: 0, volume_m3: 0 });
  });
});

describe("air weights", () => {
  test("volumetric weight is m³ × 166.66 and the chargeable weight is the larger of it and the real weight", () => {
    expect(volumetricWeight(1.5)).toBe(249.99);
    expect(chargeableWeight(300, 1.5)).toBe(300);
    expect(chargeableWeight(100, 1.5)).toBe(249.99);
  });
});

describe("shipment kinds", () => {
  test("FCL and air are read from the shipment code", () => {
    expect(isFcl({ code: "FCL" })).toBe(true);
    expect(isFcl({ code: "LCL" })).toBe(false);
    expect(isFcl(null)).toBe(false);
    expect(isAir({ code: "Aéreo" })).toBe(true);
    expect(isAir({ code: "LCL" })).toBe(false);
  });
});
