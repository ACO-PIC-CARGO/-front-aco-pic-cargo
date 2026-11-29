import { CHARGE_BASES, type ChargeBasis } from "@/types/aduanaCatalog";
import type { Id, QuoteLine, QuoteMultiplier } from "@/types/aduanaQuote";
import { PERCENT_CODES } from "./aduanaQuoteQuantity";

interface Charge {
  basis: ChargeBasis;
  multiplier_code: string | null;
}

const DEFAULT_UNIT = "unidad";
const OTHER_BASES = CHARGE_BASES.filter((basis) => basis.value !== "MULTIPLIER");

/** The single value of the "Multiplicador" select: a multiplier code or one of the other bases. */
export const chargeChoiceOf = (charge: Charge): string | null =>
  charge.basis === "MULTIPLIER" ? charge.multiplier_code : charge.basis;

export const chargeOf = (choice: string | null): Charge => {
  const basis = OTHER_BASES.find((item) => item.value === choice)?.value;
  return basis ? { basis, multiplier_code: null } : { basis: "MULTIPLIER", multiplier_code: choice };
};

export const chargeChoices = (multipliers: QuoteMultiplier[], shipmentId: Id | null, current: string | null) => {
  const choices = new Map<string, string>();
  for (const item of multipliers) {
    if (String(item.id_shipment) === String(shipmentId) && !choices.has(item.code)) choices.set(item.code, item.name);
  }
  for (const basis of OTHER_BASES) choices.set(basis.value, basis.title);
  const offered = [...choices].map(([value, title]) => ({ value, title }));
  return current === null || choices.has(current) ? offered : [{ value: current, title: `Multiplicador ${current}` }, ...offered];
};

export const withCharge = (line: QuoteLine, choice: string): QuoteLine => {
  const charge = chargeOf(choice);
  return {
    ...line,
    ...charge,
    quantity: charge.basis === "QUANTITY" ? (line.quantity ?? 1) : null,
    quantity_unit: charge.basis === "QUANTITY" ? line.quantity_unit || DEFAULT_UNIT : null,
    included_lines: charge.basis === "TARIFF_LINE" ? (line.included_lines ?? 0) : null,
  };
};

export const isPercentCharge = (charge: Charge) =>
  charge.basis === "MULTIPLIER" && PERCENT_CODES.includes(String(charge.multiplier_code));
