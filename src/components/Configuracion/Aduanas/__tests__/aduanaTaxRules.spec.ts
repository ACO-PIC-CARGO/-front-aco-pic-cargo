import { describe, expect, test } from "vitest";
import {
  amountRule,
  earlierTaxes,
  emptyTaxForm,
  goodsTaxesFor,
  taxOptionTitle,
  suggestedTaxIds,
  taxPayload,
} from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import type { AduanaTax } from "@/types/aduanaCatalog";

const tax = (fields: Partial<AduanaTax>): AduanaTax => ({
  id: "1",
  code: "IVA",
  name: "IVA 16%",
  scope: "CONCEPT",
  effect: "ADD",
  calc: "PERCENT",
  rate: "16.0000",
  inclusive: false,
  amount: null,
  unit: null,
  default_quantity: null,
  minimum: "0.00",
  sequence: 10,
  rate_editable: false,
  applies_by_default: true,
  suggested_nature: "AGENT_FEE",
  modality_id: null,
  modality: null,
  regime_id: null,
  regime: null,
  base: [{ component: "LINE_AMOUNT", ref_tax_id: null }],
  in_use: false,
  active: true,
  created_at: null,
  updated_at: null,
  ...fields,
});

describe("taxPayload", () => {
  test("only the fields of the chosen calculation and scope travel", () => {
    const form = {
      ...emptyTaxForm(10),
      scope: "GOODS" as const,
      calc: "FIXED" as const,
      rate: "16",
      inclusive: true,
      amount: "5",
      unit: "litro",
      default_quantity: "3",
      minimum: "10",
      suggested_nature: "AGENT_FEE" as const,
      components: ["FOB" as const],
      base_tax_ids: ["4"],
    };

    expect(taxPayload(form)).toMatchObject({
      calc: "FIXED",
      rate: null,
      inclusive: false,
      amount: 5,
      unit: null,
      default_quantity: null,
      minimum: 0,
      suggested_nature: null,
      base: [],
    });
  });

  test("a percent tax sends its components and earlier taxes as one base list", () => {
    const form = { ...emptyTaxForm(40), scope: "GOODS" as const, rate: "16", components: ["FOB" as const, "FREIGHT" as const], base_tax_ids: ["7"] };

    expect(taxPayload(form).base).toEqual([
      { component: "FOB", ref_tax_id: null },
      { component: "FREIGHT", ref_tax_id: null },
      { component: "TAX", ref_tax_id: "7" },
    ]);
  });
});

describe("earlierTaxes", () => {
  test("offers only other taxes of the same scope with a lower sequence", () => {
    const taxes = [
      tax({ id: "1", sequence: 10, scope: "GOODS" }),
      tax({ id: "2", sequence: 20, scope: "CONCEPT" }),
      tax({ id: "3", sequence: 30, scope: "GOODS" }),
      tax({ id: "4", sequence: 40, scope: "GOODS" }),
    ];
    const form = { ...emptyTaxForm(30), id: "3", scope: "GOODS" as const };

    expect(earlierTaxes(taxes, form).map((item) => item.id)).toEqual(["1"]);
  });

  test("hides inactive taxes unless the base already uses them", () => {
    const taxes = [
      tax({ id: "1", sequence: 10, scope: "GOODS" }),
      tax({ id: "5", sequence: 10, scope: "GOODS", active: false }),
      tax({ id: "6", sequence: 10, scope: "GOODS", active: false }),
    ];
    const form = { ...emptyTaxForm(30), scope: "GOODS" as const, base_tax_ids: ["6"] };

    expect(earlierTaxes(taxes, form).map((item) => item.id)).toEqual(["1", "6"]);
  });
});

describe("suggestedTaxIds", () => {
  test("picks the active concept taxes suggested for the nature", () => {
    const taxes = [
      tax({ id: "1", suggested_nature: "AGENT_FEE" }),
      tax({ id: "2", suggested_nature: "THIRD_PARTY" }),
      tax({ id: "3", suggested_nature: "AGENT_FEE", active: false }),
      tax({ id: "4", suggested_nature: null }),
    ];

    expect(suggestedTaxIds(taxes, "AGENT_FEE")).toEqual(["1"]);
  });
});

describe("goodsTaxesFor", () => {
  test("keeps the active goods taxes whose direction and regime match or are left open", () => {
    const taxes = [
      tax({ id: "1", scope: "GOODS", suggested_nature: null }),
      tax({ id: "2", scope: "GOODS", suggested_nature: null, modality_id: 1 }),
      tax({ id: "3", scope: "GOODS", suggested_nature: null, modality_id: 2 }),
      tax({ id: "4", scope: "GOODS", suggested_nature: null, regime_id: "9" }),
      tax({ id: "5", scope: "GOODS", suggested_nature: null, active: false }),
      tax({ id: "6", scope: "CONCEPT" }),
    ];

    expect(goodsTaxesFor(taxes, 1, "7").map((item) => item.id)).toEqual(["1", "2"]);
    expect(goodsTaxesFor(taxes, 1, "9").map((item) => item.id)).toEqual(["1", "2", "4"]);
  });
});

describe("minor rules", () => {
  test("a fixed tax never sends an editable rate", () => {
    const form = { ...emptyTaxForm(10), calc: "FIXED" as const, amount: "5", rate_editable: true };

    expect(taxPayload(form).rate_editable).toBe(false);
  });

  test("an inactive tax says so in its option title", () => {
    expect(taxOptionTitle(tax({ code: "IVA", name: "IVA 16%" }))).toBe("IVA · IVA 16%");
    expect(taxOptionTitle(tax({ code: "IVA", name: "IVA 16%", active: false }))).toBe("IVA · IVA 16% (inactivo)");
  });

  test("an amount rule names the empty field, or lets an optional one stay empty", () => {
    const rate = amountRule("Escribe la tasa del impuesto.");
    const minimum = amountRule(null);

    expect(rate("")).toBe("Escribe la tasa del impuesto.");
    expect(rate("-1")).toBe("Escribe un número de 0 o más.");
    expect(rate("16")).toBe(true);
    expect(minimum("")).toBe(true);
    expect(minimum("abc")).toBe("Escribe un número de 0 o más.");
  });
});
