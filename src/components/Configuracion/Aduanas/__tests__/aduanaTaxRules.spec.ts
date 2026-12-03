import { describe, expect, test } from "vitest";
import {
  amountRule,
  baseTaxOptions,
  emptyTaxForm,
  goodsTaxesFor,
  taxOptionTitle,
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
  test("sends only what the form asks: code, name, rate, direction, options and the base", () => {
    const form = { ...emptyTaxForm(), code: " igv ", name: " IGV  16% ", rate: "16", modality_id: 1, base_tax_ids: ["7"] };

    expect(taxPayload(form)).toEqual({
      code: "IGV",
      name: "IGV  16%",
      rate: 16,
      rate_editable: false,
      applies_by_default: true,
      modality_id: 1,
      base: [
        { component: "FOB", ref_tax_id: null },
        { component: "FREIGHT", ref_tax_id: null },
        { component: "INSURANCE", ref_tax_id: null },
        { component: "TAX", ref_tax_id: "7" },
      ],
      active: true,
    });
  });
});

describe("baseTaxOptions", () => {
  const goods = (id: string, refs: string[] = [], fields: Partial<AduanaTax> = {}) =>
    tax({ id, code: `T${id}`, scope: "GOODS", suggested_nature: null, base: refs.map((ref) => ({ component: "TAX", ref_tax_id: ref })), ...fields });
  // 3 uses 2, which uses 1; 5 is a concept tax from before the simplification.
  const taxes = [goods("1"), goods("2", ["1"]), goods("3", ["2"]), goods("4"), tax({ id: "5" })];

  test("offers every other goods tax, created before or after, except the ones that already use this one", () => {
    expect(baseTaxOptions(taxes, { ...emptyTaxForm(), id: "1" }).map((item) => item.id)).toEqual(["4"]);
    expect(baseTaxOptions(taxes, { ...emptyTaxForm(), id: "4" }).map((item) => item.id)).toEqual(["1", "2", "3"]);
    expect(baseTaxOptions(taxes, emptyTaxForm()).map((item) => item.id)).toEqual(["1", "2", "3", "4"]);
  });

  test("hides inactive taxes unless the base already uses them", () => {
    const withInactive = [goods("1"), goods("6", [], { active: false }), goods("7", [], { active: false })];

    expect(baseTaxOptions(withInactive, { ...emptyTaxForm(), base_tax_ids: ["7"] }).map((item) => item.id)).toEqual(["1", "7"]);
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
