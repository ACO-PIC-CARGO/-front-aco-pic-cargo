import type { DatosPrincipales } from "@/types/cotizacion";
import type { TaxBaseRow } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";
import type { AduanaTax, TaxCalc, TaxEffect, TaxScope } from "@/types/aduanaCatalog";
import type { MessageDirection } from "@/components/folderPricing/InternalCommunication/messageLabel";

/** Postgres bigint ids arrive as strings, ids inside jsonb as numbers: compare them with String(). */
export type Id = number | string;
export type Amount = number | string | null;
export type NoteKind = "MAIN" | "INCLUDES" | "EXCLUDES";

export const NOTE_KINDS: { value: NoteKind; title: string }[] = [
  { value: "MAIN", title: "Nota principal" },
  { value: "INCLUDES", title: "Se incluye" },
  { value: "EXCLUDES", title: "No incluye" },
];

export interface AduanaNote {
  id: Id;
  kind: NoteKind;
  text: string;
  position: number;
  active: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface AduanaNoteForm {
  id: Id | null;
  kind: NoteKind;
  text: string;
  position: Amount;
  active: boolean;
}

export interface SetupService {
  id: Id;
  name: string;
  position: number;
}

export interface SetupRegime {
  id: Id;
  name: string;
  is_default: boolean;
}

export interface QuoteMultiplier {
  code: string;
  name: string;
  id_shipment: Id;
  id_container: Id | null;
  valor: Amount;
}

export interface AduanaQuoteSetup {
  services: SetupService[];
  regimes: SetupRegime[];
  taxes: AduanaTax[];
  notes: AduanaNote[];
  multipliers: QuoteMultiplier[];
}

export interface CostCandidate {
  id: Id;
  service_id: Id;
  service: string;
  service_position: number;
  concept: string;
  provider_id: number | null;
  provider: string | null;
  multiplier_code: string;
  /** The single catalog price; a line's cost and sale both start at it, as in Pricing. */
  price: Amount;
  minimum: Amount;
  use_minimum: boolean;
}

/** The engine's input plus what a later phase needs to rebuild the tax without the catalog. */
export interface QuoteTaxDefinition {
  id: Id;
  code: string;
  name: string;
  scope: TaxScope;
  effect: TaxEffect;
  calc: TaxCalc;
  rate: Amount;
  inclusive: boolean;
  amount: Amount;
  unit: string | null;
  default_quantity: Amount;
  minimum: Amount;
  sequence: number;
  rate_editable: boolean;
  base: TaxBaseRow[];
}

export interface QuoteTax {
  key: string;
  tax_id: Id | null;
  definition: QuoteTaxDefinition;
  applied: boolean;
  rate: Amount;
  quantity: Amount;
  manual_amount: Amount;
  /** The result a viewed quote was saved with, shown instead of computing it again. */
  saved?: { base: number | null; amount: number; formula: string };
}

export interface QuoteLine {
  key: string;
  service_id: Id;
  predefined_cost_id: Id | null;
  concept: string;
  provider_id: number | null;
  provider: string | null;
  multiplier_code: string;
  unit_cost: Amount;
  unit_sale: Amount;
  minimum: Amount;
  use_minimum: boolean;
  taxes: QuoteTax[];
  /** The totals a viewed quote was saved with, shown instead of computing them again. */
  saved?: { quantity: number; cost_total: number; sale_total: number };
}

export interface QuoteLineForm {
  service_id: Id | null;
  concept: string;
  provider_id: number | null;
  multiplier_code: string | null;
  unit_cost: Amount;
  unit_sale: Amount;
  minimum: Amount;
  use_minimum: boolean;
}

export interface QuoteOption {
  number: number;
  valid_until: string;
  transit_days: Amount;
  selected: boolean;
  lines: QuoteLine[];
  goods_taxes: QuoteTax[];
}

export interface QuoteService {
  service_id: Id;
  name: string;
  position: number;
  included: boolean;
  /** The user checked or unchecked it, so a route change keeps that choice instead of the catalog's default. */
  by_user?: boolean;
  /** Added from the catalog although the route has no costs for it, so it stays until it is unchecked. */
  added?: boolean;
}

export interface QuoteContainer {
  container_id: Id | null;
  quantity: Amount;
}

export interface QuoteHeader {
  status_id: Id | null;
  priority_id: Id | null;
  marketing_id: Id | null;
  client_id: Id | null;
  client_name: string;
  client_phone: string;
  seller_id: Id | null;
  pricing_user_id: Id | null;
  modality_id: number | null;
  shipment_id: Id | null;
  shipment_subtype_id: Id | null;
  incoterm_id: Id | null;
  regime_id: Id | null;
  port_origin_id: Id | null;
  port_destination_id: Id | null;
  /** Null until the question is answered. */
  dangerous_goods: boolean | null;
  goods_description: string;
  supplier_name: string;
  supplier_phone: string;
  supplier_address: string;
}

export interface QuoteCargo {
  containers: QuoteContainer[];
  packages: Amount;
  weight_kg: Amount;
  volume_m3: Amount;
  fob: Amount;
  freight: Amount;
  insurance: Amount;
}

export type QuoteNotes = Record<NoteKind, string[]>;

export interface SavedTax extends Omit<QuoteTax, "key" | "saved"> {
  base_amount: number | null;
  amount: number;
  formula: string;
}

export interface SavedLine extends Omit<QuoteLine, "key" | "quantity" | "taxes" | "saved"> {
  quantity: number;
  cost_total: number;
  sale_total: number;
  taxes: SavedTax[];
}

export interface SavedOption extends Omit<QuoteOption, "lines" | "goods_taxes"> {
  lines: SavedLine[];
  goods_taxes: SavedTax[];
}

type OptionalText = "goods_description" | "supplier_name" | "supplier_phone" | "supplier_address";

/** A quote as it was saved, with the names its catalogs had to show. */
export interface SavedQuote
  extends Omit<QuoteHeader, "client_name" | "client_phone" | OptionalText>,
    Record<OptionalText, string | null>,
    Omit<QuoteCargo, "containers"> {
  id: Id;
  number: number;
  is_complete: boolean;
  created_on: string;
  /** Sent back when the quote is edited, so a version saved meanwhile is never overwritten. */
  updated_at: string;
  status: string;
  priority: string | null;
  priority_color: string | null;
  marketing: string | null;
  client: string;
  client_phone: string | null;
  seller: string | null;
  pricing_user: string | null;
  modality: string;
  modality_code: string;
  shipment: string;
  shipment_code: string;
  shipment_subtype: string | null;
  incoterm: string | null;
  incoterm_description: string | null;
  regime: string | null;
  port_origin: string | null;
  port_destination: string | null;
  containers: { container_id: Id; name: string; quantity: number }[];
  /** The ones its costs use, active or not. */
  multipliers: QuoteMultiplier[];
  services: QuoteService[];
  options: SavedOption[];
  notes: { kind: NoteKind; text: string }[];
  /** The first message of its thread with Pricing, written with the quote. */
  pricing_notes: string | null;
  /** Set once it is sent to Operaciones or Tráfico. */
  approved_at?: string | null;
  /** The Pricing instructivo draft, in the same shape as table_quote.datosinstructivomanual. */
  instructivo?: DatosPrincipales["datosinstructivomanual"] | null;
}

/** What the instructivo needs that the quote view does not bring: the client's tax data and, once approved, its house and master. */
export interface AduanaInstructivoData {
  client_document: string | null;
  client_address: string | null;
  client_email: string | null;
  id_house: number | null;
  code_house: string | null;
  id_master: number | null;
  code_master: string | null;
  master_folder: string | null;
}

export interface AduanaQuoteListRow {
  id: Id;
  number: number;
  created_on: string;
  client: string;
  modality: string;
  shipment: string;
  regime: string | null;
  customs_port: string | null;
  status: string;
  priority: string | null;
  seller: string | null;
  sale_total: Amount;
  is_complete: boolean;
  total_count: Id;
  priority_color: string | null;
  pricing: string | null;
  last_message_body: string | null;
  last_message_direction: MessageDirection | null;
  message_count: number;
  returned_to_sales_at: string | null;
  pricing_request_blocked: boolean;
  last_pricing_request_at: string | null;
  created_time: string | null;
  status_code: number | null;
  approved: boolean;
  client_phone: string | null;
  port_origin: string | null;
  port_destination: string | null;
  incoterm: string | null;
  shipment_code: string | null;
  modality_code: string | null;
  marketing: string | null;
}

/** A list tab: every quote, the ones Sales sent to Pricing, or the ones Pricing sent back. */
export type AduanaQuoteView = "" | "pending_send" | "returned";

export interface AduanaQuoteListFilters {
  view: AduanaQuoteView;
  /** The tab's own dates on a tab, the creation dates otherwise. */
  from: string | null;
  to: string | null;
  status_id: Id | null;
  search: string;
  page: number;
  itemsPerPage: number;
  /** The "Filtrar Cotización" panel, as Pricing's list. */
  panel?: AduanaQuotePanelFilters;
}

export interface AduanaQuotePanelFilters {
  client_id: Id | null;
  marketing_id: Id | null;
  status_id: Id | null;
  pricing_user_id: Id | null;
  seller_id: Id | null;
  modality_id: Id | null;
  shipment_id: Id | null;
  incoterm_id: Id | null;
}

export interface AduanaQuoteStatusCount {
  id: Id;
  nombre_estado: string;
  cantidad: number | string;
  color: string;
}
