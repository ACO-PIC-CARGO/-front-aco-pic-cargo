export type TaxScope = "CONCEPT" | "GOODS";
export type TaxEffect = "ADD" | "WITHHOLD";
export type TaxCalc = "PERCENT" | "FIXED" | "PER_UNIT";
export type BaseComponent = "LINE_AMOUNT" | "FOB" | "FREIGHT" | "INSURANCE";
type Amount = number | string | null | undefined;

export interface TaxBaseRow {
  component: BaseComponent | "TAX";
  ref_tax_id: number | string | null;
}

export interface TaxDefinition {
  id: number | string;
  code: string;
  name: string;
  effect: TaxEffect;
  calc: TaxCalc;
  rate: Amount;
  inclusive: boolean;
  amount: Amount;
  default_quantity: Amount;
  minimum: Amount;
  sequence: number;
  base: TaxBaseRow[];
}

/** What a quote may change on one tax; anything left out uses the catalog value. */
export interface TaxOverride {
  applied?: boolean;
  rate?: Amount;
  quantity?: Amount;
  manualAmount?: Amount;
}

export interface TaxResult {
  id: string;
  code: string;
  name: string;
  effect: TaxEffect;
  applied: boolean;
  base: number | null;
  /** Negative for a withholding. */
  amount: number;
  formula: string;
}

export type TaxComponents = Partial<Record<BaseComponent, number>>;

const COMPONENT_LABEL: Record<BaseComponent, string> = {
  LINE_AMOUNT: "Línea",
  FOB: "Valor de la mercancía",
  FREIGHT: "Flete",
  INSURANCE: "Seguro",
};
const MONEY = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const filled = (value: Amount) => value !== null && value !== undefined && String(value).trim() !== "";
const toNumber = (value: Amount) => (filled(value) ? Number(value) : 0);

// toPrecision absorbs binary noise such as 1.005 * 100 = 100.49999999999999 before rounding.
export const roundMoney = (value: number) =>
  (Math.sign(value) * Math.round(Number((Math.abs(value) * 100).toPrecision(15)))) / 100;

export const sumTaxes = (results: TaxResult[]) => roundMoney(results.reduce((total, result) => total + result.amount, 0));

/** "CIF + AD_VALOREM": the three goods components read as CIF when all are present. */
export const baseLabel = (base: TaxBaseRow[], codeOf: (id: string) => string) => {
  const components = base.filter((row) => row.component !== "TAX").map((row) => row.component as BaseComponent);
  const isCif = ["FOB", "FREIGHT", "INSURANCE"].every((component) => components.includes(component as BaseComponent));
  const parts = isCif
    ? ["CIF", ...components.filter((component) => !["FOB", "FREIGHT", "INSURANCE"].includes(component)).map((c) => COMPONENT_LABEL[c])]
    : components.map((component) => COMPONENT_LABEL[component]);
  return [...parts, ...base.filter((row) => row.component === "TAX").map((row) => codeOf(String(row.ref_tax_id)))].join(" + ");
};

/** Each tax after the ones its base adds, whatever its sequence; otherwise the sequence and id order is kept. */
const inDependencyOrder = (taxes: TaxDefinition[]) => {
  const pending = [...taxes].sort((a, b) => a.sequence - b.sequence || Number(a.id) - Number(b.id));
  const listed = new Set(pending.map((tax) => String(tax.id)));
  const done = new Set<string>();
  const ordered: TaxDefinition[] = [];
  while (pending.length) {
    const ready = pending.findIndex((tax) =>
      tax.base.every((row) => row.component !== "TAX" || !listed.has(String(row.ref_tax_id)) || done.has(String(row.ref_tax_id))),
    );
    // A circle cannot be saved; were one to arrive, the sequence order breaks it instead of looping.
    const [next] = pending.splice(Math.max(ready, 0), 1);
    ordered.push(next!);
    done.add(String(next!.id));
  }
  return ordered;
};

export function computeTaxes(
  taxes: TaxDefinition[],
  components: TaxComponents,
  overrides: Record<string, TaxOverride> = {},
): TaxResult[] {
  const ordered = inDependencyOrder(taxes);
  const codes = new Map(ordered.map((tax) => [String(tax.id), tax.code]));
  const sizes = new Map<string, number>();

  return ordered.map((tax) => {
    const key = String(tax.id);
    const override = overrides[key] ?? {};
    const result = { id: key, code: tax.code, name: tax.name, effect: tax.effect };

    if (override.applied === false) {
      sizes.set(key, 0);
      return { ...result, applied: false, base: null, amount: 0, formula: "" };
    }

    let base: number | null = null;
    let value: number;
    let formula: string;
    if (tax.calc === "PERCENT") {
      base = roundMoney(
        tax.base.reduce(
          (total, row) =>
            total + (row.component === "TAX" ? (sizes.get(String(row.ref_tax_id)) ?? 0) : (components[row.component] ?? 0)),
          0,
        ),
      );
      const rate = toNumber(filled(override.rate) ? override.rate : tax.rate);
      const share = rate / 100;
      const computed = tax.inclusive ? (base * share) / (1 - share) : base * share;
      const minimum = toNumber(tax.minimum);
      value = Math.max(computed, minimum);
      formula = `${rate}%${tax.inclusive ? " por dentro" : ""} × ${MONEY.format(base)} (${baseLabel(tax.base, (id) => codes.get(id) ?? id)})${minimum > computed ? ", mínimo" : ""}`;
    } else if (tax.calc === "FIXED") {
      value = toNumber(tax.amount);
      formula = "Monto fijo";
    } else {
      const quantity = toNumber(filled(override.quantity) ? override.quantity : tax.default_quantity);
      value = toNumber(tax.amount) * quantity;
      formula = `${MONEY.format(toNumber(tax.amount))} × ${quantity}`;
    }

    if (filled(override.manualAmount)) {
      value = toNumber(override.manualAmount);
      formula = "Monto manual";
    }

    const size = roundMoney(value);
    sizes.set(key, size);
    return {
      ...result,
      applied: true,
      base,
      amount: tax.effect === "WITHHOLD" ? -size : size,
      formula: `${formula} = ${MONEY.format(size)}`,
    };
  });
}
