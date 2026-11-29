import { describe, expect, test } from "vitest";
import { chargeChoiceOf, chargeChoices, isPercentCharge, withCharge } from "@/components/folderAduanaQuote/aduanaQuoteCharge";
import type { QuoteLine, QuoteMultiplier } from "@/types/aduanaQuote";

const multiplier = (code: string, name: string, id_shipment: number): QuoteMultiplier => ({
  code, name, id_shipment, id_container: null, valor: null,
});
const MULTIPLIERS = [multiplier("1", "EMBARQUE", 3), multiplier("1", "EMBARQUE", 3), multiplier("2", "CBM", 3), multiplier("18", "KG", 4)];
const line = (fields: Partial<QuoteLine> = {}): QuoteLine => ({
  key: "l1", service_id: 1, predefined_cost_id: null, concept: "Honorario", billing_nature: "AGENT_FEE", provider_id: null,
  provider: null, basis: "MULTIPLIER", multiplier_code: "1", quantity_unit: null, included_lines: null, quantity: null,
  unit_cost: 5, unit_sale: 10, minimum: 0, use_minimum: false, taxes: [], ...fields,
});
const values = (current: string | null) => chargeChoices(MULTIPLIERS, "3", current).map((choice) => choice.value);

describe("chargeChoices", () => {
  test("offers the shipment's multipliers once each, then charging by quantity or tariff line", () => {
    expect(values(null)).toEqual(["1", "2", "QUANTITY", "TARIFF_LINE"]);
  });

  test("keeps the line's multiplier when the shipment changed and no longer has it", () => {
    expect(values("18")).toEqual(["18", "1", "2", "QUANTITY", "TARIFF_LINE"]);
    expect(values("QUANTITY")).toHaveLength(4);
  });
});

describe("withCharge", () => {
  test("each choice leaves only the fields its way of charging uses", () => {
    expect(withCharge(line(), "QUANTITY")).toMatchObject({
      basis: "QUANTITY", multiplier_code: null, quantity: 1, quantity_unit: "unidad", included_lines: null,
    });
    expect(withCharge(line(), "TARIFF_LINE")).toMatchObject({
      basis: "TARIFF_LINE", multiplier_code: null, quantity: null, quantity_unit: null, included_lines: 0,
    });
    expect(withCharge(line({ basis: "QUANTITY", multiplier_code: null, quantity: 4, quantity_unit: "hora" }), "2")).toMatchObject({
      basis: "MULTIPLIER", multiplier_code: "2", quantity: null, quantity_unit: null, included_lines: null,
    });
  });

  test("choosing the current way again keeps its quantity and unit, and the prices never change", () => {
    const hours = line({ basis: "QUANTITY", multiplier_code: null, quantity: 4, quantity_unit: "hora" });

    expect(withCharge(hours, chargeChoiceOf(hours)!)).toEqual(hours);
    expect(withCharge(line(), "QUANTITY")).toMatchObject({ unit_cost: 5, unit_sale: 10 });
  });
});

describe("isPercentCharge", () => {
  test.each([
    ["5", true],
    ["15", true],
    ["2", false],
  ])("multiplier %s charges a percent: %s", (code, expected) => {
    expect(isPercentCharge(line({ multiplier_code: code }))).toBe(expected);
  });

  test("a leftover percent code does not count on another basis", () => {
    expect(isPercentCharge(line({ basis: "QUANTITY", multiplier_code: "5" }))).toBe(false);
  });
});
