import type { BillingNature, AduanaCostForm, AduanaPredefinedCost } from "@/types/aduanaCatalog";

/** Government fees and third-party charges are reimbursements: selling them above cost makes them taxable. */
export const saleFollowsCost = (nature: BillingNature) => nature !== "AGENT_FEE";

export const nextSale = <T>(nature: BillingNature, cost: T, sale: T, saleEdited: boolean): T =>
  saleFollowsCost(nature) && !saleEdited ? cost : sale;

const toNumber = (value: number | string | null | undefined) =>
  value === null || value === undefined || String(value).trim() === "" ? null : Number(value);

export const emptyCostForm = (today: string): AduanaCostForm => ({
  id: null,
  service_id: null,
  concept: "",
  billing_nature: "AGENT_FEE",
  modality_id: null,
  shipment_id: null,
  port_id: null,
  regime_id: null,
  basis: "MULTIPLIER",
  multiplier_code: null,
  quantity_unit: "",
  default_quantity: null,
  included_lines: null,
  cost: null,
  sale: null,
  minimum: 0,
  use_minimum: false,
  provider_id: null,
  preloaded: true,
  valid_from: today,
  valid_to: null,
  active: true,
  tax_ids: [],
});

export const costFormFrom = (cost: AduanaPredefinedCost): AduanaCostForm => ({
  id: cost.id,
  service_id: cost.service_id,
  concept: cost.concept,
  billing_nature: cost.billing_nature,
  modality_id: cost.modality_id,
  shipment_id: cost.shipment_id,
  port_id: cost.port_id,
  regime_id: cost.regime_id,
  basis: cost.basis,
  multiplier_code: cost.multiplier_code,
  quantity_unit: cost.quantity_unit ?? "",
  default_quantity: cost.default_quantity,
  included_lines: cost.included_lines,
  cost: cost.cost,
  sale: cost.sale,
  minimum: cost.minimum,
  use_minimum: cost.use_minimum,
  provider_id: cost.provider_id,
  preloaded: cost.preloaded,
  valid_from: cost.valid_from,
  valid_to: cost.valid_to,
  active: cost.active,
  tax_ids: cost.tax_ids ?? [],
});

export const costPayload = (form: AduanaCostForm) => ({
  service_id: form.service_id,
  concept: form.concept.trim(),
  billing_nature: form.billing_nature,
  modality_id: form.modality_id,
  shipment_id: form.shipment_id,
  port_id: form.port_id,
  regime_id: form.regime_id,
  basis: form.basis,
  multiplier_code: form.basis === "MULTIPLIER" ? form.multiplier_code : null,
  quantity_unit: form.basis === "QUANTITY" ? form.quantity_unit.trim() : null,
  default_quantity: form.basis === "QUANTITY" ? toNumber(form.default_quantity) : null,
  included_lines: form.basis === "TARIFF_LINE" ? toNumber(form.included_lines) : null,
  cost: toNumber(form.cost),
  sale: toNumber(form.sale),
  minimum: toNumber(form.minimum) ?? 0,
  use_minimum: form.use_minimum,
  provider_id: form.provider_id,
  preloaded: form.preloaded,
  valid_from: form.valid_from || null,
  valid_to: form.valid_to || null,
  active: form.active,
  tax_ids: form.tax_ids,
});

export const isCurrentOn = (
  cost: Pick<AduanaPredefinedCost, "active" | "valid_from" | "valid_to">,
  day: string,
) => cost.active && cost.valid_from <= day && (!cost.valid_to || cost.valid_to >= day);

export const selectableOptions = <T extends { id: number | string; active: boolean }>(
  items: T[],
  currentId: number | string | null,
) => items.filter((item) => item.active || (currentId !== null && String(item.id) === String(currentId)));

/** Compares the ISO values; FormatFecha hands its rules the display label (15/DIC/2026), which does not sort. */
export const endDateRule = (validFrom: string | null, validTo: string | null): true | string =>
  !validFrom || !validTo || validTo >= validFrom || "La fecha de fin debe ser igual o posterior a la fecha de inicio.";
