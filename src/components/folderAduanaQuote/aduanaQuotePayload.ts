import type { TaxComponents, TaxResult } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";
import type { Amount, NoteKind, QuoteCargo, QuoteHeader, QuoteLine, QuoteNotes, QuoteOption, QuoteTax } from "@/types/aduanaQuote";
import type { AdValoremCotizacion } from "@/types/cotizacion";
import { goodsComponents, lineTotals, taxResults, type LineContext } from "./aduanaQuoteLines";
import { filled, toNumber } from "./aduanaQuoteQuantity";

export interface QuoteState {
  header: QuoteHeader;
  cargo: QuoteCargo;
  options: QuoteOption[];
  notes: QuoteNotes;
  pricing_notes: string;
  advalorem: AdValoremCotizacion;
}

export const unansweredAdValorem = (): AdValoremCotizacion => ({ exonera: null, partida: "", captura: null });

const NOTE_ORDER: NoteKind[] = ["MAIN", "INCLUDES", "EXCLUDES"];

const numberOrNull = (value: Amount) => {
  if (!filled(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};
const textOrNull = (value: string) => value.trim() || null;

const taxPayload = (tax: QuoteTax, result: TaxResult | undefined) => ({
  tax_id: tax.tax_id,
  definition: tax.definition,
  applied: tax.applied,
  rate: numberOrNull(tax.rate),
  quantity: numberOrNull(tax.quantity),
  manual_amount: numberOrNull(tax.manual_amount),
  base_amount: result?.base ?? null,
  amount: result?.amount ?? 0,
  formula: result?.formula ?? "",
});

const taxesPayload = (taxes: QuoteTax[], components: TaxComponents) => {
  const results = taxResults(taxes, components);
  return taxes.map((tax) => taxPayload(tax, results.find((result) => result.id === String(tax.definition.id))));
};

const linePayload = (line: QuoteLine, context: LineContext) => {
  const totals = lineTotals(line, context);
  return {
    section_id: line.section_id,
    section_name: line.section_name,
    concept_id: line.concept_id,
    concept: line.concept.trim(),
    provider_id: line.provider_id,
    multiplier_code: line.multiplier_code,
    quantity: totals.quantity,
    unit_cost: toNumber(line.unit_cost),
    unit_sale: toNumber(line.unit_sale),
    minimum: toNumber(line.minimum),
    use_minimum: line.use_minimum,
    cost_total: totals.cost_total,
    sale_total: totals.sale_total,
    taxes: taxesPayload(line.taxes, { LINE_AMOUNT: totals.sale_total }),
  };
};

/** The body of POST /aduana_quotes, with every amount and tax computed by the same engine the screen shows. */
export const quotePayload = (state: QuoteState, context: LineContext, { isComplete, isFcl }: { isComplete: boolean; isFcl: boolean }) => {
  const { header, cargo } = state;
  return {
    is_complete: isComplete,
    status_id: header.status_id,
    priority_id: header.priority_id,
    marketing_id: header.marketing_id,
    client_id: header.client_id,
    seller_id: header.seller_id,
    pricing_user_id: header.pricing_user_id,
    modality_id: header.modality_id,
    shipment_id: header.shipment_id,
    shipment_subtype_id: header.shipment_subtype_id,
    aduana_subtype_id: header.aduana_subtype_id,
    incoterm_id: header.incoterm_id,
    regime_id: header.regime_id,
    port_origin_id: header.port_origin_id,
    port_destination_id: header.port_destination_id,
    packages: numberOrNull(cargo.packages),
    weight_kg: numberOrNull(cargo.weight_kg),
    volume_m3: numberOrNull(cargo.volume_m3),
    dangerous_goods: header.dangerous_goods,
    goods_description: textOrNull(header.goods_description),
    fob: numberOrNull(cargo.fob),
    freight: numberOrNull(cargo.freight),
    insurance: numberOrNull(cargo.insurance),
    supplier_name: textOrNull(header.supplier_name),
    supplier_phone: textOrNull(header.supplier_phone),
    supplier_address: textOrNull(header.supplier_address),
    pricing_notes: state.pricing_notes.trim(),
    advalorem: { ...state.advalorem, partida: state.advalorem.partida.trim() },
    containers: isFcl
      ? cargo.containers
          .filter((container) => container.container_id !== null && toNumber(container.quantity) > 0)
          .map((container) => ({ container_id: container.container_id, quantity: toNumber(container.quantity) }))
      : [],
    options: state.options.map((option) => ({
      number: option.number,
      valid_until: option.valid_until,
      transit_days: numberOrNull(option.transit_days),
      selected: option.selected,
      lines: option.lines.map((line) => linePayload(line, context)),
      goods_taxes: taxesPayload(option.goods_taxes, goodsComponents(context.cargo)),
    })),
    notes: NOTE_ORDER.flatMap((kind) =>
      state.notes[kind].map((text) => text.trim()).filter(Boolean).map((text) => ({ kind, text })),
    ),
  };
};
