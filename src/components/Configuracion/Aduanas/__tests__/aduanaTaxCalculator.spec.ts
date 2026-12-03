import { describe, expect, test } from "vitest";
import { computeTaxes, roundMoney, sumTaxes } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";
import type { BaseComponent, TaxDefinition } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";

const CIF: BaseComponent[] = ["FOB", "FREIGHT", "INSURANCE"];

const percent = (
  id: number,
  code: string,
  rate: number,
  sequence: number,
  components: BaseComponent[],
  refs: number[] = [],
  extra: Partial<TaxDefinition> = {},
): TaxDefinition => ({
  id,
  code,
  name: code,
  effect: "ADD",
  calc: "PERCENT",
  rate,
  inclusive: false,
  amount: null,
  default_quantity: null,
  minimum: 0,
  sequence,
  base: [
    ...components.map((component) => ({ component, ref_tax_id: null })),
    ...refs.map((ref) => ({ component: "TAX" as const, ref_tax_id: ref })),
  ],
  ...extra,
});

const amounts = (results: { code: string; amount: number }[]) =>
  Object.fromEntries(results.map((result) => [result.code, result.amount]));

describe("goods taxes", () => {
  test("a tax is calculated after the taxes its base adds, whatever their order", () => {
    const igvFirst = [percent(1, "IGV", 16, 0, ["FOB"], [2]), percent(2, "AD_VALOREM", 6, 0, ["FOB"])];

    expect(amounts(computeTaxes(igvFirst, { FOB: 1000 }))).toEqual({ IGV: 169.6, AD_VALOREM: 60 });
  });

  test("Peru: ad valorem, IPM, IGV and perception cascade on the CIF", () => {
    const peru = [
      percent(1, "AD_VALOREM", 6, 10, CIF),
      percent(2, "IPM", 2, 30, CIF, [1]),
      percent(3, "IGV", 16, 40, CIF, [1]),
      percent(4, "PERCEPCION", 3.5, 50, CIF, [1, 2, 3]),
    ];

    const results = computeTaxes(peru, { FOB: 9000, FREIGHT: 850, INSURANCE: 150 });

    expect(amounts(results)).toEqual({ AD_VALOREM: 600, IPM: 212, IGV: 1696, PERCEPCION: 437.78 });
    expect(sumTaxes(results)).toBe(2945.78);
  });

  test("Venezuela: VAT is computed on CIF plus tariff plus the 1% fee", () => {
    const venezuela = [
      percent(1, "ARANCEL", 10, 10, CIF),
      percent(2, "TASA_REGIMEN", 1, 20, CIF),
      percent(3, "IVA", 16, 30, CIF, [1, 2]),
    ];

    const results = computeTaxes(venezuela, { FOB: 12200, FREIGHT: 0, INSURANCE: 0 });

    expect(amounts(results)).toEqual({ ARANCEL: 1220, TASA_REGIMEN: 122, IVA: 2166.72 });
    expect(sumTaxes(results)).toBe(3508.72);
  });

  test("Mexico: the DTA floor applies before it enters the VAT base", () => {
    const mexico = [
      percent(1, "IGI", 10, 10, CIF),
      percent(2, "DTA", 0.8, 20, CIF, [], { minimum: 461.61 }),
      percent(3, "IVA", 16, 30, CIF, [1, 2]),
    ];

    expect(amounts(computeTaxes(mexico, { FOB: 10000, FREIGHT: 0, INSURANCE: 0 }))).toEqual({
      IGI: 1000,
      DTA: 461.61,
      IVA: 1833.86,
    });
  });

  test("Ecuador: the tariff base leaves the freight out", () => {
    const ecuador = [percent(1, "AD_VALOREM", 10, 10, ["FOB", "INSURANCE"])];

    expect(amounts(computeTaxes(ecuador, { FOB: 9000, FREIGHT: 800, INSURANCE: 200 }))).toEqual({ AD_VALOREM: 920 });
  });

  test("Bolivia: an inclusive rate grosses the base up", () => {
    const bolivia = [percent(1, "GA", 10, 10, CIF), percent(2, "IVA", 13, 20, CIF, [1], { inclusive: true })];

    expect(amounts(computeTaxes(bolivia, { FOB: 10000, FREIGHT: 0, INSURANCE: 0 }))).toEqual({ GA: 1000, IVA: 1643.68 });
  });
});

describe("concept taxes", () => {
  test("VAT adds, ISR withholds, and the VAT withholding is computed on the VAT", () => {
    const concept = [
      percent(1, "IVA", 16, 10, ["LINE_AMOUNT"]),
      percent(2, "ISR", 10, 20, ["LINE_AMOUNT"], [], { effect: "WITHHOLD" }),
      percent(3, "RET_IVA", 66.6667, 30, [], [1], { effect: "WITHHOLD" }),
    ];

    const results = computeTaxes(concept, { LINE_AMOUNT: 1000 });

    expect(amounts(results)).toEqual({ IVA: 160, ISR: -100, RET_IVA: -106.67 });
    expect(1000 + sumTaxes(results)).toBe(953.33);
  });

  test("a withholding inside another base counts by its size, not its sign", () => {
    const taxes = [
      percent(1, "ISR", 10, 10, ["LINE_AMOUNT"], [], { effect: "WITHHOLD" }),
      percent(2, "SOBRE_ISR", 50, 20, [], [1]),
    ];

    expect(amounts(computeTaxes(taxes, { LINE_AMOUNT: 1000 }))).toEqual({ ISR: -100, SOBRE_ISR: 50 });
  });
});

describe("fixed and per-unit taxes", () => {
  test("a fixed fee and a per-unit duty need no base", () => {
    const taxes: TaxDefinition[] = [
      { ...percent(1, "DUA", 0, 10, []), calc: "FIXED", rate: null, amount: 5, base: [] },
      { ...percent(2, "IEPS", 0, 20, []), calc: "PER_UNIT", rate: null, amount: 3.08, default_quantity: 120, base: [] },
    ];

    expect(amounts(computeTaxes(taxes, {}))).toEqual({ DUA: 5, IEPS: 369.6 });
  });
});

describe("quote overrides", () => {
  const peru = [
    percent(1, "ARANCEL", 10, 10, CIF),
    percent(2, "IPM", 2, 30, CIF, [1]),
    percent(3, "IGV", 16, 40, CIF, [1, 2]),
  ];

  test("an edited rate and a switched-off tax feed the later bases", () => {
    const results = computeTaxes(peru, { FOB: 10000, FREIGHT: 0, INSURANCE: 0 }, { "1": { rate: 15 }, "2": { applied: false } });

    expect(amounts(results)).toEqual({ ARANCEL: 1500, IPM: 0, IGV: 1840 });
    expect(results.find((result) => result.code === "IPM")?.applied).toBe(false);
  });

  test("a manual amount replaces the computed one", () => {
    const igv = computeTaxes(peru, { FOB: 10000, FREIGHT: 0, INSURANCE: 0 }, { "3": { manualAmount: 1700 } })[2];

    expect(igv).toMatchObject({ amount: 1700, formula: "Monto manual = 1,700.00" });
  });

  test("a per-unit quantity can be changed in the quote", () => {
    const taxes: TaxDefinition[] = [
      { ...percent(1, "IEPS", 0, 10, []), calc: "PER_UNIT", rate: null, amount: 3.08, default_quantity: 1, base: [] },
    ];

    expect(amounts(computeTaxes(taxes, {}, { "1": { quantity: 50 } }))).toEqual({ IEPS: 154 });
  });
});

describe("rounding and minimums", () => {
  test("every amount is rounded to cents before it feeds another base", () => {
    const taxes = [
      percent(1, "A1", 0.1004, 10, ["LINE_AMOUNT"]),
      percent(2, "A2", 0.1004, 20, ["LINE_AMOUNT"]),
      percent(3, "B", 100, 30, [], [1, 2]),
    ];

    expect(amounts(computeTaxes(taxes, { LINE_AMOUNT: 1000 }))).toEqual({ A1: 1, A2: 1, B: 2 });
  });

  test("the formula says when the minimum was charged", () => {
    const [dta] = computeTaxes([percent(1, "DTA", 0.8, 10, CIF, [], { minimum: 461.61 })], { FOB: 10000, FREIGHT: 0, INSURANCE: 0 });

    expect(dta?.formula).toBe("0.8% × 10,000.00 (CIF), mínimo = 461.61");
  });
});

describe("roundMoney", () => {
  test("rounds half up to cents, also where binary floats fall short", () => {
    expect(roundMoney(1.005)).toBe(1.01);
    expect(roundMoney(106.66672)).toBe(106.67);
    expect(roundMoney(437.78000000000003)).toBe(437.78);
  });
});
