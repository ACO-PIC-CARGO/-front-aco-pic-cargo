import { describe, expect, test } from "vitest";
import {
  conceptEdited,
  conceptLines,
  copyOption,
  firstOption,
  lineFormFrom,
  lineFromConcept,
  lineFromForm,
  manualTax,
  newOption,
  optionProviders,
  optionSections,
  optionTotals,
  quoteTaxFrom,
  reloadGoodsTaxes,
  sectionChecked,
  sectionEdited,
  sectionsOf,
  sideTotal,
  taxResults,
  toggleSection,
  withoutOption,
  type LineContext,
} from "@/components/folderAduanaQuote/aduanaQuoteLines";
import type { AduanaTax } from "@/types/aduanaCatalog";
import type { ConceptCandidate, QuoteCargo, QuoteLine, QuoteOption } from "@/types/aduanaQuote";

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
const IGV = tax({
  id: "3", code: "IGV", name: "IGV", scope: "GOODS", sequence: 10,
  base: [{ component: "FOB", ref_tax_id: null }, { component: "FREIGHT", ref_tax_id: null }, { component: "INSURANCE", ref_tax_id: null }],
});

const candidate = (fields: Partial<ConceptCandidate> = {}): ConceptCandidate => ({
  id: "100", section_id: "1", section: "Aduana", concept: "Honorario", multiplier_code: "1", cost: "1000",
  minimum: "0.0000", use_minimum: false,
  ...fields,
});

const cargo: QuoteCargo = { containers: [], packages: 2, weight_kg: 500, volume_m3: 4, fob: 10000, freight: 1000, insurance: 50 };
const context: LineContext = { cargo, multipliers: [], shipmentId: 3 };

const typedLine = (sectionName: string): QuoteLine => ({
  ...lineFromConcept(candidate({ section: sectionName, concept: "A mano" })),
  concept_id: null,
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

describe("lineFromConcept", () => {
  test("starts cost and sale at the concept cost, keeps its section, multiplier and minimum, without provider or taxes", () => {
    const line = lineFromConcept(candidate({ cost: "120.50", multiplier_code: "13", use_minimum: true, minimum: "80.0000" }));

    expect(line).toMatchObject({
      section_id: "1", section_name: "Aduana", concept_id: "100", concept: "Honorario", multiplier_code: "13",
      unit_cost: "120.50", unit_sale: "120.50", use_minimum: true, minimum: "80.0000", provider_id: null, provider: null,
    });
    expect(line.taxes).toEqual([]);
  });
});

describe("concepts in the options", () => {
  const aduana = candidate({ id: "11", concept: "Honorarios" });
  const almacen = candidate({ id: "21", section_id: "2", section: "Almacen", concept: "Custodia" });

  test("the first option loads every concept and the goods taxes, valid 7 days with 35 transit days", () => {
    const option = firstOption([aduana, almacen], [IGV], TODAY);

    expect(option.lines.map((line) => [line.section_name, line.concept])).toEqual([
      ["Aduana", "Honorarios"],
      ["Almacen", "Custodia"],
    ]);
    expect(option.goods_taxes.map((item) => item.definition.code)).toEqual(["IGV"]);
    expect(option).toMatchObject({ number: 1, valid_until: "2026-12-04", transit_days: 35, selected: true });
  });

  test("a new option copies the lines deeply, so editing the copy leaves the original alone", () => {
    const original = firstOption([aduana], [IGV], TODAY);
    const copy = copyOption(original, 2, TODAY);
    copy.lines[0]!.unit_sale = "1";

    expect(copy).toMatchObject({ number: 2, selected: false });
    expect(original.lines[0]!.unit_sale).toBe("1000");
    expect(copy.lines[0]!.key).not.toBe(original.lines[0]!.key);
  });

  test("unchecking a section removes all its lines from every option, typed ones too, and leaves the other sections", () => {
    const two = [
      optionWith([lineFromConcept(aduana), typedLine("Aduana"), lineFromConcept(almacen)]),
      { ...newOption(2, TODAY), lines: [lineFromConcept(aduana)] },
    ];

    const off = toggleSection(two, [aduana, almacen], "Aduana", false);

    expect(off.map(concepts)).toEqual([["Custodia"], []]);
    expect(off.map((option) => sectionChecked([option], "Aduana"))).toEqual([false, false]);
  });

  test("checking a section adds its missing concepts to every option and keeps the ones already there as they are", () => {
    const tramite = candidate({ id: "12", concept: "Trámite" });
    const edited = { ...lineFromConcept(aduana), unit_sale: "999" };
    const two = [optionWith([edited, lineFromConcept(almacen)]), { ...newOption(2, TODAY), lines: [] }];

    const on = toggleSection(two, [aduana, tramite, almacen], "Aduana", true);

    expect(on.map(concepts)).toEqual([["Honorarios", "Custodia", "Trámite"], ["Honorarios", "Trámite"]]);
    expect(on[0]!.lines.find((line) => line.concept_id === aduana.id)!.unit_sale).toBe("999");
  });

  test("loading another subtype replaces every line, typed by hand ones too, and keeps the goods taxes it is given", () => {
    const start: QuoteOption = {
      ...optionWith([lineFromConcept(aduana), typedLine("Aduana")]),
      goods_taxes: [manualTax({ name: "Tasa", effect: "ADD", calc: "FIXED", rate: null, amount: 5, components: [] }, "GOODS", 1)],
    };

    const reloaded = reloadGoodsTaxes(conceptLines([start], [almacen]), [IGV]);

    expect(concepts(reloaded[0]!)).toEqual(["Custodia"]);
    expect(reloaded[0]!.goods_taxes.map((item) => item.definition.name)).toEqual(["Tasa", "IGV"]);
  });
});

describe("sections", () => {
  const aduana = candidate({ id: "11" });
  const almacen = candidate({ id: "21", section_id: "2", section: "Almacen", concept: "Custodia" });

  test("are the subtype's in catalog order, plus any that only a saved or typed line still names", () => {
    const saved = { ...lineFromConcept(aduana), section_id: "99", section_name: "Vieja" };

    expect(sectionsOf([aduana, almacen], [optionWith([saved])]).map((section) => section.name)).toEqual(["Aduana", "Almacen", "Vieja"]);
  });

  test("an option shows one panel per section that has lines, with its totals", () => {
    const option = optionWith([
      { ...lineFromConcept(aduana), unit_cost: "40", unit_sale: "40" },
      { ...typedLine("Aduana"), unit_cost: 5, unit_sale: 7.5 },
      { ...lineFromConcept(almacen), unit_cost: 0, unit_sale: 0 },
    ]);

    const sections = optionSections(option, sectionsOf([aduana, almacen, candidate({ id: "31", section_id: "3", section: "Vacia" })], [option]), context);

    expect(sections.map(({ section, lines, cost, sale }) => [section.name, lines.length, cost, sale])).toEqual([
      ["Aduana", 2, 45, 47.5],
      ["Almacen", 1, 0, 0],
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

describe("optionProviders", () => {
  test("names each provider once and skips costs without one", () => {
    const from = (provider: string | null) => ({ ...typedLine("Aduana"), provider });

    expect(optionProviders(optionWith([from("AGENCIA A"), from(null), from("AGENCIA B"), from("AGENCIA A")]))).toBe(
      "AGENCIA A, AGENCIA B",
    );
    expect(optionProviders(optionWith([from(null)]))).toBe("");
  });
});

describe("totals", () => {
  test("an option adds sale, cost, the concept taxes saved before they were dropped, and goods taxes on the CIF", () => {
    const savedBefore = { ...lineFromConcept(candidate()), taxes: [IVA, ISR].map(quoteTaxFrom) };
    const option: QuoteOption = { ...optionWith([savedBefore]), goods_taxes: firstOption([], [IGV], TODAY).goods_taxes };

    expect(optionTotals(option, context)).toEqual({
      cost: 1000,
      sale: 1000,
      profit: 0,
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
  test("a cost saved from its dialog has no taxes, even the ones it had, and keeps its concept", () => {
    const previous = { ...lineFromConcept(candidate()), taxes: [IVA, ISR].map(quoteTaxFrom) };

    const line = lineFromForm(lineFormFrom(previous), previous, null);

    expect(line.taxes).toEqual([]);
    expect(line.key).toBe(previous.key);
    expect(line).toMatchObject({ concept_id: "100", section_id: "1", section_name: "Aduana" });
  });

  test("a cost typed by hand takes the section and multiplier chosen in its dialog", () => {
    const form = { ...lineFormFrom(lineFromConcept(candidate())), section_id: "2", section_name: "Almacen", multiplier_code: "2" };

    expect(lineFromForm(form, null, null)).toMatchObject({ concept_id: null, section_id: "2", section_name: "Almacen", multiplier_code: "2" });
  });
});

describe("conceptEdited", () => {
  const concept = candidate({ id: "11", cost: "1000.00" });

  test("a line as the catalog gives it is not edited, even when an amount is typed the same in another format", () => {
    expect(conceptEdited([optionWith([lineFromConcept(concept)])], concept)).toBe(false);
    expect(conceptEdited([optionWith([{ ...lineFromConcept(concept), unit_sale: 1000 }])], concept)).toBe(false);
  });

  test.each([
    ["its sale", { unit_sale: "1200" }],
    ["its cost", { unit_cost: 900 }],
    ["its provider", { provider_id: 5 }],
    ["its multiplier", { multiplier_code: "2" }],
    ["its minimum", { use_minimum: true, minimum: 50 }],
  ])("a line with %s changed in any option is edited", (_name, change) => {
    const options = [optionWith([lineFromConcept(concept)]), optionWith([{ ...lineFromConcept(concept), ...change }])];

    expect(conceptEdited(options, concept)).toBe(true);
  });
});

describe("sectionEdited", () => {
  const aduana = candidate({ id: "11", concept: "Honorarios" });
  const almacen = candidate({ id: "21", section_id: "2", section: "Almacen", concept: "Custodia" });

  test("a section whose lines are as the catalog gives them is not edited", () => {
    expect(sectionEdited([optionWith([lineFromConcept(aduana)])], [aduana, almacen], "Aduana")).toBe(false);
  });

  test.each([
    ["an edited concept", [{ ...lineFromConcept(aduana), unit_sale: "1" }]],
    ["a cost typed by hand", [lineFromConcept(aduana), typedLine("Aduana")]],
  ])("a section with %s is edited, and another section is not", (_case, lines) => {
    const options = [optionWith([...lines, { ...lineFromConcept(almacen), unit_sale: "5" }])];

    expect(sectionEdited(options, [aduana, almacen], "Aduana")).toBe(true);
    expect(sectionEdited([optionWith(lines)], [aduana, almacen], "Almacen")).toBe(false);
  });
});
