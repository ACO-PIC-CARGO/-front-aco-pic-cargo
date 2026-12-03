import type {
  CostCandidate,
  NoteKind,
  QuoteLine,
  QuoteOption,
  QuoteService,
  QuoteTax,
  SavedLine,
  SavedOption,
  SavedQuote,
  SavedTax,
} from "@/types/aduanaQuote";
import { newKey, servicesFromCandidates } from "./aduanaQuoteLines";
import type { QuoteState } from "./aduanaQuotePayload";

/** A manual tax's id only tells it apart on screen, so it takes a new one that no other manual tax can have. */
const taxFromSaved = ({ base_amount, amount, formula, ...tax }: SavedTax): QuoteTax => {
  const key = newKey(tax.tax_id === null ? "m" : "t");
  return {
    ...tax,
    key,
    definition: tax.tax_id === null ? { ...tax.definition, id: key } : tax.definition,
    saved: { base: base_amount, amount, formula },
  };
};

const lineFromSaved = ({ quantity, cost_total, sale_total, taxes, ...line }: SavedLine): QuoteLine => ({
  ...line,
  key: newKey("l"),
  quantity: line.basis === "QUANTITY" ? quantity : null,
  taxes: taxes.map(taxFromSaved),
  saved: { quantity, cost_total, sale_total },
});

const optionFromSaved = (option: SavedOption): QuoteOption => ({
  ...option,
  lines: option.lines.map(lineFromSaved),
  goods_taxes: option.goods_taxes.map(taxFromSaved),
});

/** The form's state for a saved quote, with the amounts it was saved with. */
export const stateFromSaved = (quote: SavedQuote): QuoteState => {
  const notesOf = (kind: NoteKind) => quote.notes.filter((note) => note.kind === kind).map((note) => note.text);
  return {
    header: {
      status_id: quote.status_id,
      priority_id: quote.priority_id,
      marketing_id: quote.marketing_id,
      client_id: quote.client_id,
      client_name: quote.client,
      client_phone: quote.client_phone ?? "",
      seller_id: quote.seller_id,
      pricing_user_id: quote.pricing_user_id,
      modality_id: quote.modality_id,
      shipment_id: quote.shipment_id,
      shipment_subtype_id: quote.shipment_subtype_id,
      incoterm_id: quote.incoterm_id,
      regime_id: quote.regime_id,
      port_origin_id: quote.port_origin_id,
      port_destination_id: quote.port_destination_id,
      dangerous_goods: quote.dangerous_goods,
      goods_description: quote.goods_description ?? "",
      supplier_name: quote.supplier_name ?? "",
      supplier_phone: quote.supplier_phone ?? "",
      supplier_address: quote.supplier_address ?? "",
    },
    cargo: {
      containers: quote.containers.map(({ container_id, quantity }) => ({ container_id, quantity })),
      packages: quote.packages,
      weight_kg: quote.weight_kg,
      volume_m3: quote.volume_m3,
      tariff_lines: quote.tariff_lines,
      fob: quote.fob,
      freight: quote.freight,
      insurance: quote.insurance,
    },
    services: quote.services,
    options: quote.options.map(optionFromSaved),
    notes: { MAIN: notesOf("MAIN"), INCLUDES: notesOf("INCLUDES"), EXCLUDES: notesOf("EXCLUDES") },
  };
};

const liveTax = (tax: QuoteTax): QuoteTax => ({ ...tax, saved: undefined });

/** The options of a quote being edited, whose amounts are computed again. */
export const withLiveAmounts = (options: QuoteOption[]): QuoteOption[] =>
  options.map((option) => ({
    ...option,
    // Taxes on concepts were dropped on 2026-12-03; an edited quote loses the ones it had.
    lines: option.lines.map((line) => ({ ...line, saved: undefined, taxes: [] })),
    goods_taxes: option.goods_taxes.map(liveTax),
  }));

/**
 * The services of a quote being edited: the saved ones keep their choice, and the ones its route offers since then
 * start unchecked when the quote already has costs, because none of them is theirs.
 */
export const servicesOnRoute = (saved: QuoteService[], candidates: CostCandidate[], options: QuoteOption[]): QuoteService[] => {
  const isSaved = (service: QuoteService) => saved.some((item) => String(item.service_id) === String(service.service_id));
  const chosen = saved.map((service) => {
    const offered = candidates.filter((candidate) => String(candidate.service_id) === String(service.service_id));
    return {
      ...service,
      by_user: service.included !== offered.some((candidate) => candidate.preloaded),
      added: offered.length === 0,
    };
  });
  return servicesFromCandidates(candidates, chosen, options).map((service) =>
    options.length && !isSaved(service) ? { ...service, included: false } : service,
  );
};
