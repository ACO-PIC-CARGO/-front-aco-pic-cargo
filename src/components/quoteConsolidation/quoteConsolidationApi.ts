import type { Id } from "@/types/aduanaQuote";
import { request } from "@/utils/request";

export type QuoteSide = "pricing" | "aduana";

export interface AduanaBlockLine {
  concept: string;
  quantity: number;
  unit_sale: number;
  sale_total: number;
  multiplier_code: string;
}

/** What the Aduanas quote of a pair adds to the Pricing quote: the option marked «Usar». */
export interface AduanaBlock {
  option_number: number;
  valid_until: string;
  sections: { name: string; total: number; lines: AduanaBlockLine[] }[];
  sale: number;
  concept_taxes: number;
  taxes: { name: string; formula: string; amount: number }[];
  goods_taxes: number;
  total: number;
}

export interface QuotePair {
  pricing_quote_id: Id;
  pricing_code: string;
  aduana_quote_id: Id;
  aduana_code: string;
  sent?: boolean;
  block?: AduanaBlock | null;
}

export interface ConsolidationCandidate {
  id: Id;
  code: string;
  created_on: string;
  status: string;
  /** Only Aduanas quotes carry it; a Pricing candidate comes with null. */
  is_complete: boolean | null;
  /** Whether the Aduanas quote can be unified: the listed one from Pricing, the asking one from Aduanas. */
  aduana_ready: boolean | null;
  /** Whether that same Aduanas quote already has its subtype, which brings its costs. */
  aduana_has_subtype: boolean | null;
}

const JSON_HEADERS = { "Content-Type": "application/json" };
const url = (path: string) => import.meta.env.VITE_URL_MAIN + path;

export const getQuotePair = (side: QuoteSide, quoteId: Id) =>
  request<QuotePair>({ method: "get", url: url(`quote_consolidation/${side}/${quoteId}`), headers: JSON_HEADERS });

export interface CreatedAduanaQuote {
  id: Id;
  code: string;
}

export const getCreatedAduanaQuote = (pricingQuoteId: Id) =>
  request<CreatedAduanaQuote>({ method: "get", url: url(`aduana_quote_created_from_pricing/${pricingQuoteId}`), headers: JSON_HEADERS });

export const listQuotePairs = (side: QuoteSide, ids: Id[]) =>
  request<QuotePair>({ method: "get", url: url(`quote_consolidation/${side}`), headers: JSON_HEADERS, params: { ids: ids.join(",") } });

export const listConsolidationCandidates = (side: QuoteSide, quoteId: Id) =>
  request<ConsolidationCandidate>({ method: "get", url: url(`quote_consolidation/${side}/${quoteId}/candidates`), headers: JSON_HEADERS });

export const consolidateQuotes = (pricingQuoteId: Id, aduanaQuoteId: Id) =>
  request({
    method: "post",
    url: url("quote_consolidation"),
    headers: JSON_HEADERS,
    data: { pricing_quote_id: pricingQuoteId, aduana_quote_id: aduanaQuoteId },
  });

export const undoQuoteConsolidation = (side: QuoteSide, quoteId: Id) =>
  request({ method: "delete", url: url(`quote_consolidation/${side}/${quoteId}`), headers: JSON_HEADERS });
