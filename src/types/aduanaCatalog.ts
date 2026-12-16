import type { Id } from "@/types/aduanaQuote";

export type BillingNature = "AGENT_FEE" | "GOVERNMENT_FEE" | "THIRD_PARTY";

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

export type AduanaCostSection = "ADUANA" | "ALMACEN";

/** What a set of predefined costs is keyed by, as in Pricing. */
export interface AduanaCostRoute {
  modality_id: number;
  shipment_id: number;
  incoterm_id: number;
}

export interface AduanaCostIncoterm {
  id: number;
  name: string;
  costs: number;
  updated_config: string | null;
}

/** A multiplier as Pricing's cargar_multiplicador_config_costo lists it. */
export interface AduanaCostMultiplier {
  id: number;
  code: number;
  name: string;
}

export interface AduanaPredefinedCost {
  id: string;
  modality_id: number;
  shipment_id: number;
  incoterm_id: number;
  section: AduanaCostSection;
  service_id: string;
  service: string;
  provider_id: number;
  provider: string | null;
  multiplier_id: number;
  multiplier: string | null;
  multiplier_code: string | null;
  concept: string;
  price: string;
  use_minimum: boolean;
  minimum: string;
  active: boolean;
}

type Amount = number | string | null;

export interface AduanaCostForm {
  id: string | null;
  section: AduanaCostSection;
  service_id: number | string | null;
  provider_id: number | null;
  multiplier_id: number | null;
  concept: string;
  price: Amount;
  use_minimum: boolean;
  minimum: Amount;
  active: boolean;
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

export interface AduanaSubtype {
  id: number;
  name: string;
  active: boolean;
  sections: number;
  concepts: number;
}

export interface AduanaSubtypeForm {
  id: number | null;
  name: string;
  active: boolean;
}

export interface AduanaSubtypeSection {
  id: Id;
  subtype_id: Id;
  name: string;
  active: boolean;
  concepts: number;
}

export interface AduanaSubtypeSectionForm {
  id: Id | null;
  subtype_id: Id;
  name: string;
  active: boolean;
}

export interface AduanaSubtypeConcept {
  id: Id;
  subtype_id: Id;
  section_id: Id;
  concept: string;
  cost: string;
  multiplier_code: string;
  multiplier: string | null;
  use_minimum: boolean;
  minimum: string;
  active: boolean;
}

export interface AduanaSubtypeConceptForm {
  id: Id | null;
  section_id: Id | null;
  concept: string;
  cost: string | number | null;
  multiplier_code: string | null;
  use_minimum: boolean;
  minimum: string | number | null;
  active: boolean;
}

/** A multiplier of the branch, once per code, as a subtype concept offers it. */
export interface AduanaSubtypeMultiplier {
  code: string;
  name: string;
}
