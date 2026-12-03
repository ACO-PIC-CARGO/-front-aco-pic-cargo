import { describe, expect, test } from "vitest";
import {
  costFormFrom,
  costPayload,
  emptyCostForm,
  endDateRule,
  isCurrentOn,
  nextSale,
  selectableOptions,
} from "@/components/Configuracion/Aduanas/aduanaCostRules";
import type { AduanaPredefinedCost } from "@/types/aduanaCatalog";

describe("nextSale", () => {
  test("a reimbursement copies the cost until the user types a sale", () => {
    expect(nextSale("THIRD_PARTY", 80, 10, false)).toBe(80);
    expect(nextSale("GOVERNMENT_FEE", 80, 10, false)).toBe(80);
    expect(nextSale("THIRD_PARTY", 80, 95, true)).toBe(95);
  });

  test("an agent fee never copies the cost", () => {
    expect(nextSale("AGENT_FEE", 80, 150, false)).toBe(150);
  });
});

describe("costPayload", () => {
  test("only the chosen basis' fields travel, so switching basis never sends a stale value", () => {
    const form = {
      ...emptyCostForm("2026-11-27"),
      basis: "TARIFF_LINE" as const,
      multiplier_code: "7",
      quantity_unit: "hora",
      default_quantity: "3",
      included_lines: "5",
    };

    expect(costPayload(form)).toMatchObject({
      basis: "TARIFF_LINE",
      multiplier_code: null,
      quantity_unit: null,
      default_quantity: null,
      included_lines: 5,
    });
  });

  test("numbers typed as text become numbers, an empty minimum is 0 and an empty end date is open", () => {
    const form = { ...emptyCostForm("2026-11-27"), cost: "12.5", sale: "", minimum: "", valid_to: "" };

    expect(costPayload(form)).toMatchObject({ cost: 12.5, sale: null, minimum: 0, valid_to: null });
  });

  test("a cost saves without regime, so one that had a regime loads for every regime once edited", () => {
    const withRegime = { ...emptyCostForm("2026-11-27"), id: 9, regime_id: 347 } as unknown as AduanaPredefinedCost;

    expect(costPayload(costFormFrom(withRegime)).regime_id).toBeNull();
  });
});

describe("isCurrentOn", () => {
  const cost = { active: true, valid_from: "2026-01-01", valid_to: "2026-06-30" };

  test("both validity ends count as current", () => {
    expect(isCurrentOn(cost, "2026-01-01")).toBe(true);
    expect(isCurrentOn(cost, "2026-06-30")).toBe(true);
    expect(isCurrentOn(cost, "2026-07-01")).toBe(false);
    expect(isCurrentOn(cost, "2025-12-31")).toBe(false);
  });

  test("an open end stays current and an inactive cost never is", () => {
    expect(isCurrentOn({ ...cost, valid_to: null }, "2030-01-01")).toBe(true);
    expect(isCurrentOn({ ...cost, active: false }, "2026-03-01")).toBe(false);
  });
});

describe("selectableOptions", () => {
  test("inactive options are hidden unless the edited cost already uses them", () => {
    const items = [
      { id: 1, active: true },
      { id: 2, active: false },
    ];

    expect(selectableOptions(items, null).map((item) => item.id)).toEqual([1]);
    expect(selectableOptions(items, 2).map((item) => item.id)).toEqual([1, 2]);
  });
});

describe("endDateRule", () => {
  const END_BEFORE_START = "La fecha de fin debe ser igual o posterior a la fecha de inicio.";

  test("compares the ISO dates, so an early-month end date after the start is accepted", () => {
    expect(endDateRule("2026-11-27", "2026-12-15")).toBe(true);
    expect(endDateRule("2026-11-27", "2026-11-27")).toBe(true);
  });

  test("an end before the start is refused, and an open end is fine", () => {
    expect(endDateRule("2026-11-27", "2026-11-26")).toBe(END_BEFORE_START);
    expect(endDateRule("2026-11-27", null)).toBe(true);
    expect(endDateRule(null, "2026-01-01")).toBe(true);
  });
});

describe("costPayload taxes", () => {
  test("a cost carries no concept taxes, so the server keeps the links it had", () => {
    expect(costPayload(emptyCostForm("2026-11-27"))).not.toHaveProperty("tax_ids");
  });
});
