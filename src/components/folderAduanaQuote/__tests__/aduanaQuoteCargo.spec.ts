import { describe, expect, test } from "vitest";
import { chargeableWeight, isAir, isFcl, pieceTotals, sumPieces, volumetricWeight } from "@/components/folderAduanaQuote/aduanaQuoteCargo";

describe("pieceTotals", () => {
  test("converts the row's units and rounds weight to cents and volume to 4 decimals", () => {
    expect(
      pieceTotals({ packages: 2, length: 50, width: 40, height: 30, lengthUnit: 1, weightPerPackage: 10, weightUnit: 1 }),
    ).toEqual({ packages: 2, weight_kg: 20, volume_m3: 0.12 });
    expect(
      pieceTotals({ packages: 1, length: 1, width: 1, height: 1, lengthUnit: 2, weightPerPackage: 2, weightUnit: 2 }),
    ).toEqual({ packages: 1, weight_kg: 0.91, volume_m3: 1 });
  });
});

describe("sumPieces", () => {
  test("adds the rows as edited, typed as text or left empty, without float noise", () => {
    expect(
      sumPieces([
        { packages: "2", weight_kg: "20.1", volume_m3: 0.1 },
        { packages: 1, weight_kg: 0.2, volume_m3: "0.2" },
        { packages: "", weight_kg: null, volume_m3: "" },
      ]),
    ).toEqual({ packages: 3, weight_kg: 20.3, volume_m3: 0.3 });
    expect(sumPieces([])).toEqual({ packages: 0, weight_kg: 0, volume_m3: 0 });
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
