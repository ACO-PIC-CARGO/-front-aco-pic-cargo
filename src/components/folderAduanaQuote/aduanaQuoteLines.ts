import { computeTaxes, roundMoney, sumTaxes } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";
import type { BaseComponent, TaxComponents, TaxDefinition, TaxResult } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";
import type { AduanaTax, TaxEffect, TaxScope } from "@/types/aduanaCatalog";
import type {
  Amount,
  ConceptCandidate,
  Id,
  QuoteCargo,
  QuoteLine,
  QuoteLineForm,
  QuoteMultiplier,
  QuoteOption,
  QuoteSection,
  QuoteTax,
} from "@/types/aduanaQuote";
import { quantityFor, toNumber } from "./aduanaQuoteQuantity";

export interface LineContext {
  cargo: QuoteCargo;
  multipliers: QuoteMultiplier[];
  shipmentId: Id | null;
}

export interface OptionSection {
  section: QuoteSection;
  lines: QuoteLine[];
  cost: number;
  sale: number;
}

export interface OptionTotals {
  cost: number;
  sale: number;
  profit: number;
  conceptTaxes: number;
  goodsTaxes: number;
  total: number;
}

export interface ManualTaxForm {
  name: string;
  effect: TaxEffect;
  calc: "PERCENT" | "FIXED";
  rate: Amount;
  amount: Amount;
  components: BaseComponent[];
}

const DEFAULT_VALIDITY_DAYS = 7;
const DEFAULT_TRANSIT_DAYS = 35;

let keySeed = 0;
export const newKey = (prefix: string) => `${prefix}${++keySeed}`;

const sameId = (a: Id | null | undefined, b: Id | null | undefined) => a !== null && a !== undefined && String(a) === String(b);

export const addDays = (isoDay: string, days: number) => {
  const day = new Date(`${isoDay}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
};

/** Without a quantity or a price there is nothing to charge, so the minimum never invents an amount. */
export const sideTotal = (quantity: number, unit: number, minimum: number, useMinimum: boolean) =>
  quantity === 0 || unit === 0 ? 0 : roundMoney(Math.max(quantity * unit, useMinimum ? minimum : 0));

export const quoteTaxFrom = (tax: AduanaTax): QuoteTax => ({
  key: newKey("t"),
  tax_id: tax.id,
  definition: {
    id: tax.id,
    code: tax.code,
    name: tax.name,
    scope: tax.scope,
    effect: tax.effect,
    calc: tax.calc,
    rate: tax.rate,
    inclusive: tax.inclusive,
    amount: tax.amount,
    unit: tax.unit,
    default_quantity: tax.default_quantity,
    minimum: tax.minimum,
    sequence: tax.sequence,
    rate_editable: tax.rate_editable,
    base: tax.base.map((row) => ({ ...row })),
  },
  applied: tax.applies_by_default,
  rate: null,
  quantity: null,
  manual_amount: null,
});

const cloneTax = (tax: QuoteTax): QuoteTax => ({
  ...tax,
  key: newKey("t"),
  definition: { ...tax.definition, base: tax.definition.base.map((row) => ({ ...row })) },
});

const cloneLine = (line: QuoteLine): QuoteLine => ({ ...line, key: newKey("l"), taxes: line.taxes.map(cloneTax) });

/** A concept as a quote line: cost and sale start at its cost; the provider is chosen in the quote. */
export const lineFromConcept = (candidate: ConceptCandidate): QuoteLine => ({
  key: newKey("l"),
  section_id: candidate.section_id,
  section_name: candidate.section,
  concept_id: candidate.id,
  concept: candidate.concept,
  provider_id: null,
  provider: null,
  multiplier_code: candidate.multiplier_code,
  unit_cost: candidate.cost,
  unit_sale: candidate.cost,
  minimum: candidate.minimum,
  use_minimum: candidate.use_minimum,
  taxes: [],
});

export const conceptChecked = (options: QuoteOption[], conceptId: Id) =>
  options.some((option) => option.lines.some((line) => sameId(line.concept_id, conceptId)));

/** Whether any option holds the concept with values other than the catalog's, so removing it loses work. */
export const conceptEdited = (options: QuoteOption[], candidate: ConceptCandidate) =>
  options.some((option) =>
    option.lines.some(
      (line) =>
        sameId(line.concept_id, candidate.id) &&
        (toNumber(line.unit_cost) !== toNumber(candidate.cost) ||
          toNumber(line.unit_sale) !== toNumber(candidate.cost) ||
          line.provider_id !== null ||
          line.multiplier_code !== candidate.multiplier_code ||
          line.use_minimum !== candidate.use_minimum ||
          (line.use_minimum && toNumber(line.minimum) !== toNumber(candidate.minimum))),
    ),
  );

export const sectionChecked = (options: QuoteOption[], section: string) =>
  options.some((option) => option.lines.some((line) => line.section_name === section));

/** Whether removing the section loses work: one of its concepts edited, or a cost typed by hand in it. */
export const sectionEdited = (options: QuoteOption[], candidates: ConceptCandidate[], section: string) =>
  options.some((option) => option.lines.some((line) => line.section_name === section && line.concept_id === null)) ||
  candidates.some((candidate) => candidate.section === section && conceptEdited(options, candidate));

/** Unchecking removes every line of the section; checking adds the concepts each option is missing, keeping edits. */
export const toggleSection = (options: QuoteOption[], candidates: ConceptCandidate[], section: string, included: boolean): QuoteOption[] =>
  options.map((option) => {
    if (!included) return { ...option, lines: option.lines.filter((line) => line.section_name !== section) };
    const missing = candidates.filter((candidate) => candidate.section === section && !conceptChecked([option], candidate.id));
    return { ...option, lines: [...option.lines, ...missing.map(lineFromConcept)] };
  });

/** Another subtype replaces every line, typed by hand ones too: they belong to the old subtype's sections. */
export const conceptLines = (options: QuoteOption[], candidates: ConceptCandidate[]): QuoteOption[] =>
  options.map((option) => ({ ...option, lines: candidates.map(lineFromConcept) }));

/** The subtype's sections in catalog order, plus any section only a saved or typed line still names. */
export const sectionsOf = (candidates: ConceptCandidate[], options: QuoteOption[]): QuoteSection[] => {
  const found = new Map<string, QuoteSection>();
  for (const candidate of candidates) {
    if (!found.has(candidate.section)) found.set(candidate.section, { section_id: candidate.section_id, name: candidate.section });
  }
  for (const line of options.flatMap((option) => option.lines)) {
    if (!found.has(line.section_name)) found.set(line.section_name, { section_id: line.section_id, name: line.section_name });
  }
  return [...found.values()];
};

/** As in Pricing, only the first option starts marked as used; the comparison decides on the rest. */
export const newOption = (number: number, today: string): QuoteOption => ({
  number,
  valid_until: addDays(today, DEFAULT_VALIDITY_DAYS),
  transit_days: DEFAULT_TRANSIT_DAYS,
  selected: number === 1,
  lines: [],
  goods_taxes: [],
});

export const firstOption = (candidates: ConceptCandidate[], goodsTaxes: AduanaTax[], today: string): QuoteOption => ({
  ...newOption(1, today),
  lines: candidates.map(lineFromConcept),
  goods_taxes: goodsTaxes.map(quoteTaxFrom),
});

export const copyOption = (option: QuoteOption, number: number, today: string): QuoteOption => ({
  ...newOption(number, today),
  lines: option.lines.map(cloneLine),
  goods_taxes: option.goods_taxes.map(cloneTax),
});

/** Removes the option; when no used option is left, the first one takes its place. */
export const withoutOption = (options: QuoteOption[], number: number): QuoteOption[] => {
  const rest = options.filter((option) => option.number !== number);
  return rest.some((option) => option.selected)
    ? rest
    : rest.map((option, index) => (index === 0 ? { ...option, selected: true } : option));
};

export const reloadGoodsTaxes = (options: QuoteOption[], goodsTaxes: AduanaTax[]): QuoteOption[] =>
  options.map((option) => ({
    ...option,
    goods_taxes: [...option.goods_taxes.filter((tax) => tax.tax_id === null), ...goodsTaxes.map(quoteTaxFrom)],
  }));

export const lineTotals = (line: QuoteLine, context: LineContext) => {
  if (line.saved) return line.saved;
  const quantity = quantityFor(line, context.cargo, context.multipliers, context.shipmentId);
  const minimum = toNumber(line.minimum);
  return {
    quantity,
    cost_total: sideTotal(quantity, toNumber(line.unit_cost), minimum, line.use_minimum),
    sale_total: sideTotal(quantity, toNumber(line.unit_sale), minimum, line.use_minimum),
  };
};

/** Every section with the option's lines and totals in it, so options compare column by column. */
export const sectionTotals = (option: QuoteOption, sections: QuoteSection[], context: LineContext): OptionSection[] =>
  sections.map((section) => {
      const lines = option.lines.filter((line) => line.section_name === section.name);
      const totals = lines.map((line) => lineTotals(line, context));
      return {
        section,
        lines,
        cost: roundMoney(totals.reduce((total, line) => total + line.cost_total, 0)),
        sale: roundMoney(totals.reduce((total, line) => total + line.sale_total, 0)),
      };
    });

/** One panel per section that has lines in the option, in the sections' order. */
export const optionSections = (option: QuoteOption, sections: QuoteSection[], context: LineContext): OptionSection[] =>
  sectionTotals(option, sections, context).filter((group) => group.lines.length > 0);

export const optionProviders = (option: QuoteOption) =>
  [...new Set(option.lines.map((line) => line.provider).filter(Boolean))].join(", ");

const savedResults = (taxes: QuoteTax[]): TaxResult[] =>
  taxes.flatMap(({ definition, applied, saved }) =>
    saved ? [{ id: String(definition.id), code: definition.code, name: definition.name, effect: definition.effect, applied, ...saved }] : [],
  );

export const taxResults = (taxes: QuoteTax[], components: TaxComponents): TaxResult[] => {
  const saved = savedResults(taxes);
  if (saved.length === taxes.length) return saved;
  return computeTaxes(
    taxes.map((tax) => tax.definition as TaxDefinition),
    components,
    Object.fromEntries(
      taxes.map((tax) => [
        String(tax.definition.id),
        { applied: tax.applied, rate: tax.rate, quantity: tax.quantity, manualAmount: tax.manual_amount },
      ]),
    ),
  );
};

export const goodsComponents = (cargo: QuoteCargo): TaxComponents => ({
  FOB: toNumber(cargo.fob),
  FREIGHT: toNumber(cargo.freight),
  INSURANCE: toNumber(cargo.insurance),
});

export const cifOf = (cargo: QuoteCargo) =>
  roundMoney(toNumber(cargo.fob) + toNumber(cargo.freight) + toNumber(cargo.insurance));

export const optionTotals = (option: QuoteOption, context: LineContext): OptionTotals => {
  let cost = 0;
  let sale = 0;
  let conceptTaxes = 0;
  for (const line of option.lines) {
    const totals = lineTotals(line, context);
    cost += totals.cost_total;
    sale += totals.sale_total;
    conceptTaxes += sumTaxes(taxResults(line.taxes, { LINE_AMOUNT: totals.sale_total }));
  }
  const goodsTaxes = sumTaxes(taxResults(option.goods_taxes, goodsComponents(context.cargo)));
  return {
    cost: roundMoney(cost),
    sale: roundMoney(sale),
    profit: roundMoney(sale - cost),
    conceptTaxes: roundMoney(conceptTaxes),
    goodsTaxes,
    total: roundMoney(sale + conceptTaxes + goodsTaxes),
  };
};

export const emptyManualTax = (): ManualTaxForm => ({
  name: "",
  effect: "ADD",
  calc: "PERCENT",
  rate: null,
  amount: null,
  components: [],
});

export const manualTax = (form: ManualTaxForm, scope: TaxScope, sequence: number): QuoteTax => {
  const key = newKey("m");
  const percent = form.calc === "PERCENT";
  return {
    key,
    tax_id: null,
    definition: {
      id: key,
      code: "MANUAL",
      name: form.name.trim(),
      scope,
      effect: form.effect,
      calc: form.calc,
      rate: percent ? form.rate : null,
      inclusive: false,
      amount: percent ? null : form.amount,
      unit: null,
      default_quantity: null,
      minimum: 0,
      sequence,
      rate_editable: false,
      base: percent ? form.components.map((component) => ({ component, ref_tax_id: null })) : [],
    },
    applied: true,
    rate: null,
    quantity: null,
    manual_amount: null,
  };
};

export const emptyLineForm = (): QuoteLineForm => ({
  section_id: null,
  section_name: null,
  concept: "",
  provider_id: null,
  multiplier_code: null,
  unit_cost: 0,
  unit_sale: 0,
  minimum: 0,
  use_minimum: false,
});

export const lineFormFrom = (line: QuoteLine): QuoteLineForm => ({
  section_id: line.section_id,
  section_name: line.section_name,
  concept: line.concept,
  provider_id: line.provider_id,
  multiplier_code: line.multiplier_code,
  unit_cost: line.unit_cost,
  unit_sale: line.unit_sale,
  minimum: line.minimum,
  use_minimum: line.use_minimum,
});

/** The line saved from its dialog; a line saved before taxes on concepts were dropped loses them here. */
export const lineFromForm = (form: QuoteLineForm, previous: QuoteLine | null, provider: string | null): QuoteLine => ({
  key: previous?.key ?? newKey("l"),
  section_id: form.section_id,
  section_name: form.section_name ?? "",
  concept_id: previous?.concept_id ?? null,
  concept: form.concept.trim(),
  provider_id: form.provider_id,
  provider,
  multiplier_code: form.multiplier_code ?? "",
  unit_cost: form.unit_cost,
  unit_sale: form.unit_sale,
  minimum: form.minimum,
  use_minimum: form.use_minimum,
  taxes: [],
});
