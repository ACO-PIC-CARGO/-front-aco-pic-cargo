export type BillingNature = "AGENT_FEE" | "GOVERNMENT_FEE" | "THIRD_PARTY";
export type ChargeBasis = "MULTIPLIER" | "QUANTITY" | "TARIFF_LINE";

export const BILLING_NATURES: { value: BillingNature; title: string }[] = [
  { value: "AGENT_FEE", title: "Honorario" },
  { value: "GOVERNMENT_FEE", title: "Tasa estatal" },
  { value: "THIRD_PARTY", title: "Gasto de terceros" },
];

export const CHARGE_BASES: { value: ChargeBasis; title: string }[] = [
  { value: "MULTIPLIER", title: "Multiplicador" },
  { value: "QUANTITY", title: "Por cantidad" },
  { value: "TARIFF_LINE", title: "Por línea arancelaria" },
];

export interface AduanaService {
  id: number;
  name: string;
  position: number;
  active: boolean;
  in_use: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface AduanaServiceForm {
  id: number | null;
  name: string;
  position: number | string | null;
  active: boolean;
}

export interface AduanaRegime {
  id: number;
  name: string;
  is_default: boolean;
  active: boolean;
  in_use: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface AduanaRegimeForm {
  id: number | null;
  name: string;
  is_default: boolean;
  active: boolean;
}

export interface AduanaMultiplierCode {
  code: string;
  name: string;
}

export interface AduanaPredefinedCost {
  id: number;
  service_id: number;
  service: string;
  concept: string;
  billing_nature: BillingNature;
  modality_id: number;
  modality: string;
  shipment_id: number | null;
  shipment: string | null;
  port_id: number | null;
  port: string | null;
  regime_id: number | null;
  regime: string | null;
  basis: ChargeBasis;
  multiplier_code: string | null;
  multiplier: string | null;
  quantity_unit: string | null;
  default_quantity: number | string | null;
  included_lines: number | null;
  cost: number | string;
  sale: number | string;
  minimum: number | string;
  use_minimum: boolean;
  provider_id: number | null;
  provider: string | null;
  preloaded: boolean;
  valid_from: string;
  valid_to: string | null;
  active: boolean;
  created_at: string | null;
  updated_at: string | null;
  tax_ids: string[];
  tax_codes: string | null;
}

type Amount = number | string | null;

export interface AduanaCostForm {
  id: number | null;
  service_id: number | null;
  concept: string;
  billing_nature: BillingNature;
  modality_id: number | null;
  shipment_id: number | null;
  port_id: number | null;
  regime_id: number | null;
  basis: ChargeBasis;
  multiplier_code: string | null;
  quantity_unit: string;
  default_quantity: Amount;
  included_lines: Amount;
  cost: Amount;
  sale: Amount;
  minimum: Amount;
  use_minimum: boolean;
  provider_id: number | null;
  preloaded: boolean;
  valid_from: string | null;
  valid_to: string | null;
  active: boolean;
  tax_ids: (string | number)[];
}

export type TaxScope = "CONCEPT" | "GOODS";
export type TaxEffect = "ADD" | "WITHHOLD";
export type TaxCalc = "PERCENT" | "FIXED" | "PER_UNIT";
export type TaxComponent = "LINE_AMOUNT" | "FOB" | "FREIGHT" | "INSURANCE";

/** What a tax can be calculated on; the three together are the CIF. */
export const TAX_COMPONENTS: { value: TaxComponent; title: string }[] = [
  { value: "FOB", title: "Valor de la mercancía" },
  { value: "FREIGHT", title: "Flete" },
  { value: "INSURANCE", title: "Seguro" },
];

export interface AduanaTaxBaseRow {
  component: TaxComponent | "TAX";
  ref_tax_id: number | string | null;
}

export interface AduanaTax {
  id: string;
  code: string;
  name: string;
  scope: TaxScope;
  effect: TaxEffect;
  calc: TaxCalc;
  rate: string | null;
  inclusive: boolean;
  amount: string | null;
  unit: string | null;
  default_quantity: string | null;
  minimum: string;
  sequence: number;
  rate_editable: boolean;
  applies_by_default: boolean;
  suggested_nature: BillingNature | null;
  modality_id: number | null;
  modality: string | null;
  regime_id: string | null;
  regime: string | null;
  base: AduanaTaxBaseRow[];
  in_use: boolean;
  active: boolean;
  created_at: string | null;
  updated_at: string | null;
}

type TaxAmount = number | string | null;

/** Every tax is a percent on the goods value that adds; the base is its goods components plus other taxes. */
export interface AduanaTaxForm {
  id: string | null;
  code: string;
  name: string;
  rate: TaxAmount;
  rate_editable: boolean;
  applies_by_default: boolean;
  modality_id: number | null;
  components: TaxComponent[];
  base_tax_ids: string[];
  active: boolean;
}
