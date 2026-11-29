import type { NoteKind, QuoteLine, QuoteOption, QuoteTax, SavedLine, SavedOption, SavedQuote, SavedTax } from "@/types/aduanaQuote";
import { newKey } from "./aduanaQuoteLines";
import type { QuoteState } from "./aduanaQuotePayload";

const taxFromSaved = ({ base_amount, amount, formula, ...tax }: SavedTax): QuoteTax => ({
  ...tax,
  key: newKey("t"),
  saved: { base: base_amount, amount, formula },
});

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
