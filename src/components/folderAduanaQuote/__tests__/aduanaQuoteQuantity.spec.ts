import { describe, expect, test } from "vitest";
import { quantityFor } from "@/components/folderAduanaQuote/aduanaQuoteQuantity";
import type { QuoteCargo, QuoteMultiplier } from "@/types/aduanaQuote";

const FCL = 2;
const LCL = 3;
const cargo = (fields: Partial<QuoteCargo> = {}): QuoteCargo => ({
  containers: [],
  packages: 2,
  weight_kg: 500,
  volume_m3: 4,
  tariff_lines: 3,
  fob: 10000,
  freight: 1000,
  insurance: 50,
  ...fields,
});
const multipliers: QuoteMultiplier[] = [
  { code: "1", name: "EMBARQUE", id_shipment: FCL, id_container: null, valor: 2 },
  { code: "7", name: "20 ST CONTENEDOR", id_shipment: FCL, id_container: 1, valor: 1 },
];
const byMultiplier = (code: string) => ({ basis: "MULTIPLIER" as const, multiplier_code: code, included_lines: null, quantity: null });

describe("quantityFor on a multiplier", () => {
  test.each([
    ["2", 4],
    ["3", 4],
    ["4", 0.5],
    ["6", 666.64],
    ["18", 500],
    ["24", 0.5],
    ["99", 1],
  ])("code %s mirrors Pricing's factor: %s", (code, expected) => {
    expect(quantityFor(byMultiplier(code), cargo(), multipliers, LCL)).toBe(expected);
  });

  test("code 24 on 15 m³ or more takes the largest of tons, a third of the m³ and 1", () => {
    expect(quantityFor(byMultiplier("24"), cargo({ weight_kg: 5000, volume_m3: 30 }), multipliers, LCL)).toBe(10);
  });

  test("percent codes 5 and 13 use FOB + freight, 14 and 15 add the captured insurance, all over 100", () => {
    expect(quantityFor(byMultiplier("5"), cargo(), multipliers, LCL)).toBe(110);
    expect(quantityFor(byMultiplier("13"), cargo(), multipliers, LCL)).toBe(110);
    expect(quantityFor(byMultiplier("14"), cargo(), multipliers, LCL)).toBe(110.5);
    expect(quantityFor(byMultiplier("15"), cargo(), multipliers, LCL)).toBe(110.5);
  });

  test("code 1 uses the multiplier's valor for the quote's shipment, or 1 when it has none", () => {
    expect(quantityFor(byMultiplier("1"), cargo(), multipliers, FCL)).toBe(2);
    expect(quantityFor(byMultiplier("1"), cargo(), multipliers, LCL)).toBe(1);
  });

  test("a container-coded multiplier counts that container type only", () => {
    expect(quantityFor(byMultiplier("7"), cargo({ containers: [{ container_id: 1, quantity: "3" }] }), multipliers, FCL)).toBe(3);
    expect(quantityFor(byMultiplier("7"), cargo({ containers: [{ container_id: 4, quantity: 2 }] }), multipliers, FCL)).toBe(0);
  });
});

describe("quantityFor on the other bases", () => {
  test("QUANTITY uses the typed quantity", () => {
    expect(quantityFor({ basis: "QUANTITY", multiplier_code: null, included_lines: null, quantity: "2.5" }, cargo(), [], LCL)).toBe(2.5);
  });

  test("TARIFF_LINE charges the lines above the included ones, never below 0", () => {
    const tariff = (included: number) => ({ basis: "TARIFF_LINE" as const, multiplier_code: null, included_lines: included, quantity: null });
    expect(quantityFor(tariff(1), cargo(), [], LCL)).toBe(2);
    expect(quantityFor(tariff(5), cargo(), [], LCL)).toBe(0);
  });
});
