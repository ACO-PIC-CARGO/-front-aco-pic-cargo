import type { AduanaTax, AduanaTaxForm, BillingNature, TaxComponent, TaxScope } from "@/types/aduanaCatalog";
import { TAX_COMPONENTS } from "@/types/aduanaCatalog";

const toNumber = (value: number | string | null | undefined) =>
  value === null || value === undefined || String(value).trim() === "" ? null : Number(value);

export const allowedComponents = (scope: TaxScope) => TAX_COMPONENTS.filter((component) => component.scope === scope);

export const emptyTaxForm = (nextSequence: number): AduanaTaxForm => ({
  id: null,
  code: "",
  name: "",
  scope: "CONCEPT",
  effect: "ADD",
  calc: "PERCENT",
  rate: null,
  inclusive: false,
  amount: null,
  unit: "",
  default_quantity: null,
  minimum: 0,
  sequence: nextSequence,
  rate_editable: false,
  applies_by_default: true,
  suggested_nature: null,
  modality_id: null,
  regime_id: null,
  components: ["LINE_AMOUNT"],
  base_tax_ids: [],
  active: true,
});

export const taxFormFrom = (tax: AduanaTax): AduanaTaxForm => ({
  id: tax.id,
  code: tax.code,
  name: tax.name,
  scope: tax.scope,
  effect: tax.effect,
  calc: tax.calc,
  rate: tax.rate,
  inclusive: tax.inclusive,
  amount: tax.amount,
  unit: tax.unit ?? "",
  default_quantity: tax.default_quantity,
  minimum: tax.minimum,
  sequence: tax.sequence,
  rate_editable: tax.rate_editable,
  applies_by_default: tax.applies_by_default,
  suggested_nature: tax.suggested_nature,
  modality_id: tax.modality_id,
  regime_id: tax.regime_id,
  components: tax.base.filter((row) => row.component !== "TAX").map((row) => row.component as TaxComponent),
  base_tax_ids: tax.base.filter((row) => row.component === "TAX").map((row) => String(row.ref_tax_id)),
  active: tax.active,
});

/** Only the fields of the chosen scope and calculation travel, so the server never sees a stale value. */
export const taxPayload = (form: AduanaTaxForm) => {
  const percent = form.calc === "PERCENT";
  const allowed = allowedComponents(form.scope).map((component) => component.value);
  return {
    code: form.code.trim().toUpperCase(),
    name: form.name.trim(),
    scope: form.scope,
    effect: form.effect,
    calc: form.calc,
    rate: percent ? toNumber(form.rate) : null,
    inclusive: percent && form.inclusive,
    amount: percent ? null : toNumber(form.amount),
    unit: form.calc === "PER_UNIT" ? form.unit.trim() : null,
    default_quantity: form.calc === "PER_UNIT" ? toNumber(form.default_quantity) : null,
    minimum: percent ? (toNumber(form.minimum) ?? 0) : 0,
    sequence: toNumber(form.sequence),
    rate_editable: form.calc !== "FIXED" && form.rate_editable,
    applies_by_default: form.applies_by_default,
    suggested_nature: form.scope === "CONCEPT" ? form.suggested_nature : null,
    modality_id: form.scope === "GOODS" ? form.modality_id : null,
    regime_id: form.scope === "GOODS" ? form.regime_id : null,
    base: percent
      ? [
          ...form.components.filter((component) => allowed.includes(component)).map((component) => ({ component, ref_tax_id: null })),
          ...form.base_tax_ids.map((id) => ({ component: "TAX" as const, ref_tax_id: id })),
        ]
      : [],
    active: form.active,
  };
};

/** Taxes this one may add to its base: same scope, lower sequence, not itself, active unless already chosen. */
export const earlierTaxes = (
  taxes: AduanaTax[],
  form: Pick<AduanaTaxForm, "id" | "scope" | "sequence" | "base_tax_ids">,
) =>
  taxes.filter(
    (tax) =>
      tax.scope === form.scope &&
      String(tax.id) !== String(form.id) &&
      tax.sequence < Number(form.sequence ?? 0) &&
      (tax.active || form.base_tax_ids.includes(String(tax.id))),
  );

/** Goods taxes that load for a direction and regime: a tax with either key empty applies to every value. */
export const goodsTaxesFor = (taxes: AduanaTax[], modalityId: number | null, regimeId: number | string | null) =>
  taxes.filter(
    (tax) =>
      tax.active &&
      tax.scope === "GOODS" &&
      (tax.modality_id === null || String(tax.modality_id) === String(modalityId)) &&
      (tax.regime_id === null || String(tax.regime_id) === String(regimeId)),
  );

export const suggestedTaxIds = (taxes: AduanaTax[], nature: BillingNature) =>
  taxes.filter((tax) => tax.active && tax.scope === "CONCEPT" && tax.suggested_nature === nature).map((tax) => String(tax.id));

export const taxOptionTitle = (tax: Pick<AduanaTax, "code" | "name"> & { active?: boolean }) => `${tax.code} · ${tax.name}${tax.active ? "" : " (inactivo)"}`;

const AMOUNT = /^(\d+(\.\d*)?|\.\d+)$/;

/** A rule for a 0-or-more number; an empty value gets emptyMessage, or passes when it is null. */
export const amountRule =
  (emptyMessage: string | null) =>
  (value: unknown): true | string => {
    const text = String(value ?? "").trim();
    if (text === "") return emptyMessage ?? true;
    return AMOUNT.test(text) || "Escribe un número de 0 o más.";
  };

export const calcLabel = (tax: AduanaTax) => {
  if (tax.calc === "PERCENT") return `${Number(tax.rate)}%${tax.inclusive ? " por dentro" : ""}`;
  if (tax.calc === "FIXED") return `${Number(tax.amount).toFixed(2)} fijo`;
  return `${Number(tax.amount).toFixed(2)} por ${tax.unit}`;
};
