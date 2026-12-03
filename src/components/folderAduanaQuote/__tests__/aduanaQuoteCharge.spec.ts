import { describe, expect, test } from "vitest";
import { chargeChoices, isPercentCharge } from "@/components/folderAduanaQuote/aduanaQuoteCharge";
import type { QuoteMultiplier } from "@/types/aduanaQuote";

const multiplier = (code: string, name: string, id_shipment: number): QuoteMultiplier => ({
  code, name, id_shipment, id_container: null, valor: null,
});
const MULTIPLIERS = [multiplier("1", "EMBARQUE", 3), multiplier("1", "EMBARQUE", 3), multiplier("2", "CBM", 3), multiplier("18", "KG", 4)];
const values = (current: string | null) => chargeChoices(MULTIPLIERS, "3", current).map((choice) => choice.value);

describe("chargeChoices", () => {
  test("offers the shipment's multipliers once each, and nothing else", () => {
    expect(values(null)).toEqual(["1", "2"]);
  });

  test("keeps the line's multiplier when the shipment changed and no longer has it", () => {
    expect(values("18")).toEqual(["18", "1", "2"]);
  });
});

describe("isPercentCharge", () => {
  test.each([
    ["5", true],
    ["15", true],
    ["2", false],
    [null, false],
  ])("multiplier %s charges a percent: %s", (code, expected) => {
    expect(isPercentCharge({ multiplier_code: code })).toBe(expected);
  });
});
