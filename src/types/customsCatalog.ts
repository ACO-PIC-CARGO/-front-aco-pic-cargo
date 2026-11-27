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

export interface CustomsService {
  id: number;
  name: string;
  position: number;
  active: boolean;
  in_use: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface CustomsServiceForm {
  id: number | null;
  name: string;
  position: number | string | null;
  active: boolean;
}

export interface CustomsRegime {
  id: number;
  name: string;
  is_default: boolean;
  active: boolean;
  in_use: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export interface CustomsRegimeForm {
  id: number | null;
  name: string;
  is_default: boolean;
  active: boolean;
}

export interface CustomsMultiplierCode {
  code: string;
  name: string;
}

export interface CustomsPredefinedCost {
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
}

type Amount = number | string | null;

export interface CustomsCostForm {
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
}
