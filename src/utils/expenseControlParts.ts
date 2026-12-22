import type { EgresoProveedor, ExpenseOrigin, GoodsTax, HouseIngreso, SectionedRow } from "@/types/billingEntries";

const AMOUNTS = ["monto_pr", "igv_pr", "total_pr", "monto_op", "igv_op", "total_op"] as const;
const OTHER_CONCEPTS = "Otros conceptos";
export const PART_NAMES: Record<ExpenseOrigin, string> = { PRICING: "Pricing", ADUANA: "Aduanas" };

export type RowTotals = Record<(typeof AMOUNTS)[number], number>;
interface Money { pr: number; op: number }
export interface ExpensePart {
  /** Undefined when Control de Gastos is not split: every row is in the only part. */
  origin: ExpenseOrigin | undefined;
  title: string;
  income: Money;
  cost: Money;
  taxes: GoodsTax[];
}

const onSide = <T extends SectionedRow>(rows: T[], origin?: ExpenseOrigin) => (origin ? rows.filter((row) => row.origin === origin) : rows);

export const incomesOf = (house: HouseIngreso, origin?: ExpenseOrigin) => onSide(house.ingresos ?? [], origin);
export const costsOf = (provider: EgresoProveedor, origin?: ExpenseOrigin) => onSide(provider.detalle ?? [], origin);

/** The row's owner also has rows on the other side, and its payments and documents are one for both. */
export const isShared = (rows: SectionedRow[], origin?: ExpenseOrigin) => !!origin && rows.some((row) => row.origin !== origin);

export const housesOf = (houses: HouseIngreso[], origin?: ExpenseOrigin) =>
  houses.filter((house) => !origin || incomesOf(house, origin).length > 0 || (!house.ingresos?.length && house.origin === origin));
export const providersOf = (providers: EgresoProveedor[], origin?: ExpenseOrigin) =>
  providers.filter((provider) => !origin || costsOf(provider, origin).length > 0);

export const totalsOf = (rows: object[]) =>
  Object.fromEntries(
    AMOUNTS.map((field) => [field, rows.reduce((sum, row) => sum + Number((row as Partial<RowTotals>)[field] ?? 0), 0)]),
  ) as RowTotals;

/** The server's total has more decimals than its rows, so it is used whenever every row is on this side. */
const moneyOf = (all: object[], own: object[], pr: unknown, op: unknown): Money => {
  if (own.length === all.length) return { pr: Number(pr ?? 0), op: Number(op ?? 0) };
  const { total_pr, total_op } = totalsOf(own);
  return { pr: Number(total_pr.toFixed(2)), op: Number(total_op.toFixed(2)) };
};
export const incomeMoney = (house: HouseIngreso, origin?: ExpenseOrigin) =>
  moneyOf(house.ingresos ?? [], incomesOf(house, origin), house.total_total_pr_ingresos, house.total_total_op_ingresos);
export const costMoney = (provider: EgresoProveedor, origin?: ExpenseOrigin) =>
  moneyOf(provider.detalle ?? [], costsOf(provider, origin), provider.total_total_pr, provider.total_total_op);

/** Pricing rows go together without a name; Aduanas rows by section, in the order of the quote, and the ones without a section last. */
export function sectionsOf<T extends SectionedRow>(rows: T[]) {
  const nameOf = (row: T) => (row.origin === "ADUANA" ? (row.section_name ?? OTHER_CONCEPTS) : null);
  const position = (name: string | null) => (name === null ? 0 : name === OTHER_CONCEPTS ? 2 : 1);
  return [...new Set(rows.map(nameOf))]
    .sort((a, b) => position(a) - position(b))
    .map((name) => ({ name, rows: rows.filter((row) => nameOf(row) === name) }));
}

const sum = (money: Money[]): Money => ({ pr: money.reduce((total, { pr }) => total + pr, 0), op: money.reduce((total, { op }) => total + op, 0) });

function partOf(houses: HouseIngreso[], providers: EgresoProveedor[], origin?: ExpenseOrigin): ExpensePart {
  const shown = housesOf(houses, origin);
  const quotes = shown.map((house) => (origin === "ADUANA" ? (house.aduana_quote ?? house.quote) : house.quote));
  const houseOnce = origin === "PRICING" ? [] : [...new Map(houses.map((house) => [house.id_house, house])).values()];
  return {
    origin,
    title: origin ? [PART_NAMES[origin], ...new Set(quotes)].join(" · ") : "",
    income: sum(shown.map((house) => incomeMoney(house, origin))),
    cost: sum(providersOf(providers, origin).map((provider) => costMoney(provider, origin))),
    taxes: houseOnce.flatMap((house) => house.goods_taxes ?? []),
  };
}

/** Pricing and Aduanas apart when both halves of a unified pair are in this expediente; otherwise a single part. */
export const expenseControlParts = (houses: HouseIngreso[], providers: EgresoProveedor[]): ExpensePart[] =>
  houses.some((house) => house.unified_with?.here)
    ? [partOf(houses, providers, "PRICING"), partOf(houses, providers, "ADUANA")]
    : [partOf(houses, providers)];
