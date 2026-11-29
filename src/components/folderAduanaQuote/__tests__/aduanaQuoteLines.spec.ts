import { describe, expect, test } from "vitest";
import {
  copyOption,
  firstOption,
  lineFormFrom,
  lineFromCandidate,
  lineFromForm,
  manualTax,
  newOption,
  optionProviders,
  optionSections,
  optionTotals,
  reloadCatalogLines,
  reloadGoodsTaxes,
  serviceLineCount,
  servicesFromCandidates,
  servicesWithLines,
  sideTotal,
  taxResults,
  toggleService,
  withoutOption,
  type LineContext,
} from "@/components/folderAduanaQuote/aduanaQuoteLines";
import type { AduanaTax } from "@/types/aduanaCatalog";
import type { CostCandidate, QuoteCargo, QuoteLine, QuoteOption, QuoteService } from "@/types/aduanaQuote";

const TODAY = "2026-11-27";

const tax = (fields: Partial<AduanaTax> = {}): AduanaTax => ({
  id: "1", code: "IVA", name: "IVA 16%", scope: "CONCEPT", effect: "ADD", calc: "PERCENT", rate: "16", inclusive: false,
  amount: null, unit: null, default_quantity: null, minimum: "0", sequence: 10, rate_editable: false, applies_by_default: true,
  suggested_nature: null, modality_id: null, modality: null, regime_id: null, regime: null,
  base: [{ component: "LINE_AMOUNT", ref_tax_id: null }], in_use: false, active: true, created_at: null, updated_at: null,
  ...fields,
});
const IVA = tax();
const ISR = tax({ id: "2", code: "ISR", name: "ISR 10%", effect: "WITHHOLD", rate: "10", sequence: 20 });
const RET = tax({ id: "4", code: "RET", name: "Retención", effect: "WITHHOLD", rate: "4", sequence: 30 });
const IGV = tax({
  id: "3", code: "IGV", name: "IGV", scope: "GOODS", sequence: 10,
  base: [{ component: "FOB", ref_tax_id: null }, { component: "FREIGHT", ref_tax_id: null }, { component: "INSURANCE", ref_tax_id: null }],
});
const TAXES = [IVA, ISR, RET, IGV];

const candidate = (fields: Partial<CostCandidate> = {}): CostCandidate => ({
  id: "100", service_id: "1", service: "Despacho", service_position: 1, concept: "Honorario", billing_nature: "AGENT_FEE",
  provider_id: null, provider: null, basis: "QUANTITY", multiplier_code: null, quantity_unit: "trámite", default_quantity: "1",
  included_lines: null, cost: "0", sale: "1000", minimum: "0", use_minimum: false, preloaded: true, tax_ids: ["1", "2"],
  ...fields,
});

const cargo: QuoteCargo = { containers: [], packages: 2, weight_kg: 500, volume_m3: 4, tariff_lines: 1, fob: 10000, freight: 1000, insurance: 50 };
const context: LineContext = { cargo, multipliers: [], shipmentId: 3 };

const manualLine = (serviceId: string): QuoteLine => ({
  ...lineFromCandidate(candidate({ service_id: serviceId, concept: "Manual", tax_ids: [] }), TAXES),
  predefined_cost_id: null,
});
const optionWith = (lines: QuoteLine[]): QuoteOption => ({ ...newOption(1, TODAY), lines });
const concepts = (option: QuoteOption) => option.lines.map((line) => line.concept);

describe("sideTotal", () => {
  test.each([
    [2, 50, 0, false, 100],
    [110.5, 0.5, 80, true, 80],
    [110.5, 0.5, 80, false, 55.25],
    [1, 0, 200, true, 0],
    [0, 0.35, 80, true, 0],
    [1, 300, 461.61, true, 461.61],
    [3, 300, 461.61, true, 900],
  ])("%s × %s with minimum %s (used: %s) = %s", (quantity, unit, minimum, useMinimum, expected) => {
    expect(sideTotal(quantity, unit, minimum, useMinimum)).toBe(expected);
  });
});

describe("lineFromCandidate", () => {
  test("copies the cost and loads its concept taxes, skipping taxes missing from the catalog", () => {
    const line = lineFromCandidate(candidate({ tax_ids: ["1", "2", "99"] }), TAXES);

    expect(line).toMatchObject({ predefined_cost_id: "100", concept: "Honorario", quantity: "1", unit_sale: "1000" });
    expect(line.taxes.map((item) => [item.definition.code, item.applied])).toEqual([["IVA", true], ["ISR", true]]);
  });
});

describe("servicesFromCandidates", () => {
  const candidates = [
    candidate(),
    candidate({ id: "101", service_id: "2", service: "Almacén", service_position: 2, preloaded: false }),
  ];

  test("a service starts checked only when it has preloaded costs", () => {
    expect(servicesFromCandidates(candidates, [], []).map((service) => [service.name, service.included])).toEqual([
      ["Despacho", true],
      ["Almacén", false],
    ]);
  });

  test("keeps what the user checked, takes the new route's default for the rest, and drops services left without costs", () => {
    const previous: QuoteService[] = [
      { service_id: "1", name: "Despacho", position: 1, included: false, by_user: true },
      { service_id: "2", name: "Almacén", position: 2, included: true },
      { service_id: 8, name: "Otra ruta", position: 8, included: true },
      { service_id: 9, name: "Manual", position: 9, included: true, by_user: true },
    ];

    const services = servicesFromCandidates(candidates, previous, [optionWith([manualLine("9")])]);

    expect(services.map((service) => [service.name, service.included])).toEqual([
      ["Despacho", false],
      ["Almacén", false],
      ["Manual", true],
    ]);
  });

  test("a service with costs is always checked, so none of them is charged out of sight", () => {
    const services = servicesFromCandidates(candidates, [], [optionWith([manualLine("2")])]);

    expect(services.map((service) => [service.name, service.included])).toEqual([
      ["Despacho", true],
      ["Almacén", true],
    ]);
  });
});

describe("services added by hand", () => {
  const added: QuoteService = { service_id: 9, name: "Agregado", position: 9, included: true, by_user: true, added: true };

  test("stay after a route change even without costs, until they are unchecked", () => {
    const names = (service: QuoteService) => servicesFromCandidates([candidate()], [service], []).map((item) => item.name);

    expect(names(added)).toEqual(["Despacho", "Agregado"]);
    expect(names({ ...added, included: false })).toEqual(["Despacho"]);
  });
});

describe("servicesWithLines", () => {
  test("unchecks the services without costs, except the ones the user checked", () => {
    const services: QuoteService[] = [
      { service_id: "1", name: "Con costos", position: 1, included: true },
      { service_id: "2", name: "Sin costos", position: 2, included: true },
      { service_id: "3", name: "Elegido", position: 3, included: true, by_user: true },
    ];

    expect(servicesWithLines(services, [optionWith([manualLine("1")])]).map((service) => service.included)).toEqual([
      true,
      false,
      true,
    ]);
  });
});

describe("withoutOption", () => {
  const option = (number: number, selected: boolean): QuoteOption => ({ ...newOption(number, TODAY), selected });
  const used = (options: QuoteOption[]) => options.map((item) => [item.number, item.selected]);

  test("removing the last used option marks the first one left as used", () => {
    expect(used(withoutOption([option(1, false), option(2, false), option(3, true)], 3))).toEqual([[1, true], [2, false]]);
  });

  test("the rest keep their mark while one of them is used", () => {
    expect(used(withoutOption([option(1, false), option(2, true), option(3, true)], 3))).toEqual([[1, false], [2, true]]);
  });
});

describe("options", () => {
  const candidates = [
    candidate({ concept: "A" }),
    candidate({ id: "101", concept: "B opcional", preloaded: false }),
    candidate({ id: "102", service_id: "2", concept: "C", service: "Almacén" }),
  ];
  const services: QuoteService[] = [
    { service_id: "1", name: "Despacho", position: 1, included: true },
    { service_id: "2", name: "Almacén", position: 2, included: false },
  ];

  test("the first option loads the preloaded costs of checked services and the goods taxes, valid 7 days with 35 transit days", () => {
    const option = firstOption(candidates, services, TAXES, [IGV], TODAY);

    expect(concepts(option)).toEqual(["A"]);
    expect(option.goods_taxes.map((item) => item.definition.code)).toEqual(["IGV"]);
    expect(option).toMatchObject({ number: 1, valid_until: "2026-12-04", transit_days: 35, selected: true });
  });

  test("a new option copies the lines deeply, so editing the copy leaves the original alone", () => {
    const original = firstOption(candidates, services, TAXES, [IGV], TODAY);
    const copy = copyOption(original, 2, TODAY);
    copy.lines[0]!.unit_sale = "1";

    expect(copy).toMatchObject({ number: 2, selected: false });
    expect(original.lines[0]!.unit_sale).toBe("1000");
    expect(copy.lines[0]!.key).not.toBe(original.lines[0]!.key);
  });

  test("unchecking a service removes only its lines; checking it again never duplicates catalog lines", () => {
    const start = [optionWith([lineFromCandidate(candidates[0]!, TAXES), manualLine("1"), manualLine("2")])];

    const off = toggleService(start, "1", false, candidates, TAXES);
    const on = toggleService(off, "1", true, candidates, TAXES);
    const again = toggleService(on, "1", true, candidates, TAXES);

    expect(off[0]!.lines.map((line) => String(line.service_id))).toEqual(["2"]);
    expect(concepts(on[0]!)).toEqual(["Manual", "A"]);
    expect(concepts(again[0]!)).toEqual(["Manual", "A"]);
  });

  test("a route reload replaces catalog lines and goods taxes and keeps manual ones", () => {
    const start: QuoteOption = {
      ...optionWith([lineFromCandidate(candidates[0]!, TAXES), manualLine("1")]),
      goods_taxes: [manualTax({ name: "Tasa", effect: "ADD", calc: "FIXED", rate: null, amount: 5, components: [] }, "GOODS", 1)],
    };
    const fresh = [candidate({ id: "200", concept: "A nueva ruta" })];

    const reloaded = reloadGoodsTaxes(reloadCatalogLines([start], fresh, services, TAXES), [IGV]);

    expect(reloaded[0]!.lines.map((line) => [line.concept, line.predefined_cost_id])).toEqual([
      ["Manual", null],
      ["A nueva ruta", "200"],
    ]);
    expect(reloaded[0]!.goods_taxes.map((item) => item.definition.name)).toEqual(["Tasa", "IGV"]);
  });
});

describe("optionSections", () => {
  const services: QuoteService[] = [
    { service_id: "1", name: "Despacho", position: 1, included: true },
    { service_id: 2, name: "Almacén", position: 2, included: true },
    { service_id: "3", name: "Desmarcado", position: 3, included: false },
  ];
  const candidates = [
    candidate({ id: "100", cost: "40", sale: "100" }),
    candidate({ id: "101", concept: "Opcional", preloaded: false }),
    candidate({ id: "102", concept: "Opcional ya agregado", preloaded: false }),
    candidate({ id: "103", service_id: "3", preloaded: false }),
  ];

  test("one section per checked service with its lines, totals and the optional concepts still to add", () => {
    const option = optionWith([
      lineFromCandidate(candidates[0]!, TAXES),
      { ...manualLine("1"), unit_cost: 5, unit_sale: 7.5 },
      { ...lineFromCandidate(candidates[2]!, TAXES), unit_cost: 0, unit_sale: 0 },
    ]);

    const sections = optionSections(option, services, candidates, context);

    expect(sections.map(({ service, lines, cost, sale }) => [service.name, lines.length, cost, sale])).toEqual([
      ["Despacho", 3, 45, 107.5],
      ["Almacén", 0, 0, 0],
    ]);
    expect(sections[0]!.optional.map((item) => item.concept)).toEqual(["Opcional"]);
    expect(sections[1]!.optional).toEqual([]);
  });
});

describe("optionProviders", () => {
  test("names each provider once and skips costs without one", () => {
    const from = (provider: string | null) => ({ ...manualLine("1"), provider });

    expect(optionProviders(optionWith([from("AGENCIA A"), from(null), from("AGENCIA B"), from("AGENCIA A")]))).toBe(
      "AGENCIA A, AGENCIA B",
    );
    expect(optionProviders(optionWith([from(null)]))).toBe("");
  });
});

describe("totals", () => {
  test("an option adds sale, cost, concept taxes (VAT minus withholding) and goods taxes on the CIF", () => {
    const option: QuoteOption = { ...optionWith([lineFromCandidate(candidate(), TAXES)]), goods_taxes: firstOption([], [], TAXES, [IGV], TODAY).goods_taxes };

    expect(optionTotals(option, context)).toEqual({
      cost: 0,
      sale: 1000,
      profit: 1000,
      conceptTaxes: 60,
      goodsTaxes: 1768,
      total: 2828,
    });
  });

  test("a manual percent tax uses the chosen components and a fixed one its amount", () => {
    const percent = manualTax({ name: "Tasa municipal", effect: "ADD", calc: "PERCENT", rate: 2, amount: null, components: ["FOB"] }, "GOODS", 1);
    const fixed = manualTax({ name: "Sello", effect: "ADD", calc: "FIXED", rate: null, amount: 35, components: ["FOB"] }, "GOODS", 2);

    expect(taxResults([percent, fixed], { FOB: 10000 }).map((result) => result.amount)).toEqual([200, 35]);
    expect(fixed.definition.base).toEqual([]);
  });
});

describe("lineFromForm", () => {
  test("editing keeps manual taxes and the overrides of kept taxes, adds new ones and drops unchecked ones", () => {
    const previous = lineFromCandidate(candidate(), TAXES);
    previous.taxes[0]!.manual_amount = "5";
    const manual = manualTax({ name: "Ajuste", effect: "ADD", calc: "FIXED", rate: null, amount: 1, components: [] }, "CONCEPT", 99);
    previous.taxes.push(manual);

    const line = lineFromForm({ ...lineFormFrom(previous), tax_ids: ["1", "4"] }, previous, TAXES, null);

    expect(line.taxes.map((item) => [item.definition.code, item.manual_amount])).toEqual([
      ["IVA", "5"],
      ["MANUAL", null],
      ["RET", null],
    ]);
    expect(line.key).toBe(previous.key);
    expect(line.predefined_cost_id).toBe("100");
  });

  test("only the chosen basis keeps its fields", () => {
    const line = lineFromForm(
      { ...lineFormFrom(lineFromCandidate(candidate(), TAXES)), basis: "MULTIPLIER", multiplier_code: "2", quantity_unit: "hora" },
      null,
      TAXES,
      null,
    );

    expect(line).toMatchObject({ basis: "MULTIPLIER", multiplier_code: "2", quantity_unit: null, quantity: null, included_lines: null });
  });
});

describe("serviceLineCount", () => {
  test("counts a service's lines across every option, catalog and manual alike", () => {
    const options = [
      optionWith([lineFromCandidate(candidate(), TAXES), manualLine("1"), manualLine("2")]),
      optionWith([manualLine("1")]),
    ];

    expect(serviceLineCount(options, "1")).toBe(3);
    expect(serviceLineCount(options, 2)).toBe(1);
    expect(serviceLineCount(options, "9")).toBe(0);
  });
});
