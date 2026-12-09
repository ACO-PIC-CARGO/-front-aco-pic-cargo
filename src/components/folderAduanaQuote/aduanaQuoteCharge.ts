import type { Id, QuoteMultiplier } from "@/types/aduanaQuote";
import { PERCENT_CODES } from "./aduanaQuoteQuantity";

/** The shipment's multipliers, once per code; a line keeps its own code even when the shipment no longer offers it. */
export const chargeChoices = (multipliers: QuoteMultiplier[], shipmentId: Id | null, current: string | null) => {
  const choices = new Map<string, string>();
  for (const item of multipliers) {
    if (String(item.id_shipment) === String(shipmentId) && !choices.has(item.code)) choices.set(item.code, item.name);
  }
  const offered = [...choices].map(([value, title]) => ({ value, title }));
  return current === null || choices.has(current) ? offered : [{ value: current, title: `Multiplicador ${current}` }, ...offered];
};

export const isPercentCharge = (charge: { multiplier_code: string | null }) => PERCENT_CODES.includes(String(charge.multiplier_code));
