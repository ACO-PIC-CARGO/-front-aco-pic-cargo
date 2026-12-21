import type { SavedQuote } from "@/types/aduanaQuote";

/** The Pricing quote that created this Aduanas quote, as the bar shows it; linked only for who may open Pricing quotes. */
export const bornFromPricing = (saved: SavedQuote | null, canOpenPricing: boolean) =>
  saved?.created_from_pricing_quote_id
    ? {
        label: `Creada desde Pricing ${saved.created_from_pricing_code}`,
        to: canOpenPricing ? { name: "verQuote", params: { id: saved.created_from_pricing_quote_id } } : undefined,
      }
    : null;
