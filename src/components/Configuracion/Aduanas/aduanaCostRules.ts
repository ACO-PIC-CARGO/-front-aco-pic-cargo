import type {
  AduanaCostForm,
  AduanaCostMultiplier,
  AduanaCostRoute,
  AduanaCostSection,
  AduanaPredefinedCost,
} from "@/types/aduanaCatalog";

export const COST_SECTIONS: { value: AduanaCostSection; title: string }[] = [
  { value: "ADUANA", title: "Destino: Aduanas" },
  { value: "ALMACEN", title: "Destino: Almacén" },
];

const amountOrNull = (value: number | string | null | undefined) =>
  value === null || value === undefined || String(value).trim() === "" ? null : Number(value);

export const emptyCostForm = (section: AduanaCostSection): AduanaCostForm => ({
  id: null,
  section,
  service_id: null,
  provider_id: null,
  multiplier_id: null,
  concept: "",
  price: null,
  use_minimum: false,
  minimum: null,
  active: true,
});

export const costFormFrom = (cost: AduanaPredefinedCost): AduanaCostForm => ({
  id: cost.id,
  section: cost.section,
  service_id: cost.service_id,
  provider_id: cost.provider_id,
  multiplier_id: cost.multiplier_id,
  concept: cost.concept,
  price: Number(cost.price),
  use_minimum: cost.use_minimum,
  minimum: cost.use_minimum ? Number(cost.minimum) : null,
  active: cost.active,
});

export const copyCostForm = (cost: AduanaPredefinedCost): AduanaCostForm => ({ ...costFormFrom(cost), id: null });

export const costsPayload = (route: AduanaCostRoute, form: AduanaCostForm) => ({
  ...route,
  costs: [
    {
      id: form.id,
      section: form.section,
      service_id: form.service_id,
      provider_id: form.provider_id,
      multiplier_id: form.multiplier_id,
      concept: form.concept.trim(),
      price: amountOrNull(form.price),
      use_minimum: form.use_minimum,
      minimum: form.use_minimum ? amountOrNull(form.minimum) : null,
      active: form.active,
    },
  ],
});

/** A copied cost can point at a multiplier the shipment no longer offers; listing it keeps its name on screen. */
export const withCurrentMultiplier = (
  multipliers: AduanaCostMultiplier[],
  cost: Pick<AduanaPredefinedCost, "multiplier_id" | "multiplier" | "multiplier_code"> | null,
) =>
  !cost || multipliers.some((item) => item.id === cost.multiplier_id)
    ? multipliers
    : [{ id: cost.multiplier_id, code: Number(cost.multiplier_code), name: cost.multiplier ?? "" }, ...multipliers];

export const selectableOptions = <T extends { id: number | string; active: boolean }>(
  items: T[],
  currentId: number | string | null,
) => items.filter((item) => item.active || (currentId !== null && String(item.id) === String(currentId)));
