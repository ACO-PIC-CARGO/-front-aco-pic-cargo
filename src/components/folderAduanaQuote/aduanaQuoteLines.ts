import { computeTaxes, roundMoney, sumTaxes } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";
import type { BaseComponent, TaxComponents, TaxDefinition, TaxResult } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";
import type { AduanaTax, TaxEffect, TaxScope } from "@/types/aduanaCatalog";
import type {
  Amount,
  CostCandidate,
  Id,
  QuoteCargo,
  QuoteLine,
  QuoteLineForm,
  QuoteMultiplier,
  QuoteOption,
  QuoteService,
  QuoteTax,
} from "@/types/aduanaQuote";
import { quantityFor, toNumber } from "./aduanaQuoteQuantity";

export interface LineContext {
  cargo: QuoteCargo;
  multipliers: QuoteMultiplier[];
  shipmentId: Id | null;
}

export interface OptionSection {
  service: QuoteService;
  lines: QuoteLine[];
  /** Catalog concepts that are not preloaded and the option does not have yet. */
  optional: CostCandidate[];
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

const catalogTaxes = (ids: Id[], taxes: AduanaTax[]) =>
  ids
    .map((id) => taxes.find((tax) => sameId(tax.id, id)))
    .filter((tax): tax is AduanaTax => tax !== undefined);

export const lineFromCandidate = (candidate: CostCandidate, taxes: AduanaTax[]): QuoteLine => ({
  key: newKey("l"),
  service_id: candidate.service_id,
  predefined_cost_id: candidate.id,
  concept: candidate.concept,
  billing_nature: candidate.billing_nature,
  provider_id: candidate.provider_id,
  provider: candidate.provider,
  basis: candidate.basis,
  multiplier_code: candidate.multiplier_code,
  quantity_unit: candidate.quantity_unit,
  included_lines: candidate.included_lines,
  quantity: candidate.basis === "QUANTITY" ? candidate.default_quantity : null,
  unit_cost: candidate.cost,
  unit_sale: candidate.sale,
  minimum: candidate.minimum,
  use_minimum: candidate.use_minimum,
  taxes: catalogTaxes(candidate.tax_ids, taxes).map(quoteTaxFrom),
});

const preloadedOf = (candidates: CostCandidate[], serviceId: Id) =>
  candidates.filter((candidate) => candidate.preloaded && sameId(candidate.service_id, serviceId));

const catalogLines = (candidates: CostCandidate[], services: QuoteService[], taxes: AduanaTax[]) =>
  services
    .filter((service) => service.included)
    .flatMap((service) => preloadedOf(candidates, service.service_id).map((candidate) => lineFromCandidate(candidate, taxes)));

export const serviceLineCount = (options: QuoteOption[], serviceId: Id) =>
  options.reduce((total, option) => total + option.lines.filter((line) => sameId(line.service_id, serviceId)).length, 0);

/**
 * The route's services, plus the ones off the route that still have costs or were added by hand. A service with costs
 * is always checked; the rest keep the user's choice or are checked when they preload costs.
 */
export const servicesFromCandidates = (
  candidates: CostCandidate[],
  previous: QuoteService[],
  options: QuoteOption[],
): QuoteService[] => {
  const found = new Map<string, QuoteService>();
  for (const candidate of candidates) {
    const key = String(candidate.service_id);
    found.set(key, {
      service_id: candidate.service_id,
      name: candidate.service,
      position: candidate.service_position,
      included: (found.get(key)?.included ?? false) || candidate.preloaded,
    });
  }
  const fromRoute = [...found.values()].map((service) => {
    const before = previous.find((item) => sameId(item.service_id, service.service_id));
    const chosen = before?.by_user ? { ...service, included: before.included, by_user: true } : service;
    return { ...chosen, included: chosen.included || serviceLineCount(options, service.service_id) > 0 };
  });
  const offRoute = previous.filter(
    (service) =>
      !found.has(String(service.service_id)) &&
      ((service.added && service.included) || serviceLineCount(options, service.service_id) > 0),
  );
  return [...fromRoute, ...offRoute].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
};

export const servicesWithLines = (services: QuoteService[], options: QuoteOption[]): QuoteService[] =>
  services.map((service) =>
    service.by_user ? service : { ...service, included: serviceLineCount(options, service.service_id) > 0 },
  );

/** As in Pricing, only the first option starts marked as used; the comparison decides on the rest. */
export const newOption = (number: number, today: string): QuoteOption => ({
  number,
  valid_until: addDays(today, DEFAULT_VALIDITY_DAYS),
  transit_days: DEFAULT_TRANSIT_DAYS,
  selected: number === 1,
  lines: [],
  goods_taxes: [],
});

export const firstOption = (
  candidates: CostCandidate[],
  services: QuoteService[],
  taxes: AduanaTax[],
  goodsTaxes: AduanaTax[],
  today: string,
): QuoteOption => ({
  ...newOption(1, today),
  lines: catalogLines(candidates, services, taxes),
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

export const toggleService = (
  options: QuoteOption[],
  serviceId: Id,
  included: boolean,
  candidates: CostCandidate[],
  taxes: AduanaTax[],
): QuoteOption[] =>
  options.map((option) => {
    if (!included) return { ...option, lines: option.lines.filter((line) => !sameId(line.service_id, serviceId)) };
    const present = new Set(option.lines.map((line) => String(line.predefined_cost_id)));
    const added = preloadedOf(candidates, serviceId)
      .filter((candidate) => !present.has(String(candidate.id)))
      .map((candidate) => lineFromCandidate(candidate, taxes));
    return { ...option, lines: [...option.lines, ...added] };
  });

export const reloadCatalogLines = (
  options: QuoteOption[],
  candidates: CostCandidate[],
  services: QuoteService[],
  taxes: AduanaTax[],
): QuoteOption[] =>
  options.map((option) => ({
    ...option,
    lines: [...option.lines.filter((line) => line.predefined_cost_id === null), ...catalogLines(candidates, services, taxes)],
  }));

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

export const optionSections = (
  option: QuoteOption,
  services: QuoteService[],
  candidates: CostCandidate[],
  context: LineContext,
): OptionSection[] => {
  const present = new Set(option.lines.map((line) => String(line.predefined_cost_id)));
  return services
    .filter((service) => service.included)
    .map((service) => {
      const lines = option.lines.filter((line) => sameId(line.service_id, service.service_id));
      const totals = lines.map((line) => lineTotals(line, context));
      return {
        service,
        lines,
        optional: candidates.filter(
          (candidate) => !candidate.preloaded && sameId(candidate.service_id, service.service_id) && !present.has(String(candidate.id)),
        ),
        cost: roundMoney(totals.reduce((total, line) => total + line.cost_total, 0)),
        sale: roundMoney(totals.reduce((total, line) => total + line.sale_total, 0)),
      };
    });
};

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
  service_id: null,
  concept: "",
  billing_nature: "AGENT_FEE",
  provider_id: null,
  basis: "QUANTITY",
  multiplier_code: null,
  quantity_unit: "",
  quantity: 1,
  included_lines: 0,
  unit_cost: 0,
  unit_sale: 0,
  minimum: 0,
  use_minimum: false,
  tax_ids: [],
});

export const lineFormFrom = (line: QuoteLine): QuoteLineForm => ({
  service_id: line.service_id,
  concept: line.concept,
  billing_nature: line.billing_nature,
  provider_id: line.provider_id,
  basis: line.basis,
  multiplier_code: line.multiplier_code,
  quantity_unit: line.quantity_unit ?? "",
  quantity: line.quantity ?? 1,
  included_lines: line.included_lines ?? 0,
  unit_cost: line.unit_cost,
  unit_sale: line.unit_sale,
  minimum: line.minimum,
  use_minimum: line.use_minimum,
  tax_ids: line.taxes.filter((tax) => tax.tax_id !== null).map((tax) => String(tax.tax_id)),
});

/** The edited line: kept taxes keep their overrides, manual taxes stay, newly chosen catalog taxes start applied. */
export const lineFromForm = (
  form: QuoteLineForm,
  previous: QuoteLine | null,
  catalog: AduanaTax[],
  provider: string | null,
): QuoteLine => {
  const kept = (previous?.taxes ?? []).filter((tax) => tax.tax_id === null || form.tax_ids.includes(String(tax.tax_id)));
  const added = catalogTaxes(
    form.tax_ids.filter((id) => !kept.some((tax) => sameId(tax.tax_id, id))),
    catalog,
  ).map((tax) => ({ ...quoteTaxFrom(tax), applied: true }));
  return {
    key: previous?.key ?? newKey("l"),
    service_id: form.service_id as Id,
    predefined_cost_id: previous?.predefined_cost_id ?? null,
    concept: form.concept.trim(),
    billing_nature: form.billing_nature,
    provider_id: form.provider_id,
    provider,
    basis: form.basis,
    multiplier_code: form.basis === "MULTIPLIER" ? form.multiplier_code : null,
    quantity_unit: form.basis === "QUANTITY" ? form.quantity_unit.trim() : null,
    included_lines: form.basis === "TARIFF_LINE" ? toNumber(form.included_lines) : null,
    quantity: form.basis === "QUANTITY" ? form.quantity : null,
    unit_cost: form.unit_cost,
    unit_sale: form.unit_sale,
    minimum: form.minimum,
    use_minimum: form.use_minimum,
    taxes: [...kept, ...added],
  };
};
