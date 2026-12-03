import type { AduanaTax, AduanaTaxForm, BillingNature, TaxComponent } from "@/types/aduanaCatalog";
import { TAX_COMPONENTS } from "@/types/aduanaCatalog";

const GOODS_COMPONENTS = TAX_COMPONENTS.map((component) => component.value);

const toNumber = (value: number | string | null | undefined) =>
  value === null || value === undefined || String(value).trim() === "" ? null : Number(value);

export const emptyTaxForm = (): AduanaTaxForm => ({
  id: null,
  code: "",
  name: "",
  rate: null,
  rate_editable: false,
  applies_by_default: true,
  modality_id: null,
  components: [...GOODS_COMPONENTS],
  base_tax_ids: [],
  active: true,
});

export const taxFormFrom = (tax: AduanaTax): AduanaTaxForm => ({
  id: tax.id,
  code: tax.code,
  name: tax.name,
  rate: tax.rate,
  rate_editable: tax.rate_editable,
  applies_by_default: tax.applies_by_default,
  modality_id: tax.modality_id,
  components: tax.base.filter((row) => row.component !== "TAX").map((row) => row.component as TaxComponent),
  base_tax_ids: tax.base.filter((row) => row.component === "TAX").map((row) => String(row.ref_tax_id)),
  active: tax.active,
});

export const taxPayload = (form: AduanaTaxForm) => ({
  code: form.code.trim().toUpperCase(),
  name: form.name.trim(),
  rate: toNumber(form.rate),
  rate_editable: form.rate_editable,
  applies_by_default: form.applies_by_default,
  modality_id: form.modality_id,
  base: [
    ...form.components.filter((component) => GOODS_COMPONENTS.includes(component)).map((component) => ({ component, ref_tax_id: null })),
    ...form.base_tax_ids.map((id) => ({ component: "TAX" as const, ref_tax_id: id })),
  ],
  active: form.active,
});

/** The taxes whose base adds this one, directly or through others: adding any of them back would close a circle. */
const usersOf = (taxes: AduanaTax[], id: string) => {
  const users = new Set<string>();
  let found = true;
  while (found) {
    found = false;
    for (const tax of taxes) {
      const uses = tax.base.some((row) => row.component === "TAX" && (String(row.ref_tax_id) === id || users.has(String(row.ref_tax_id))));
      if (uses && !users.has(String(tax.id))) {
        users.add(String(tax.id));
        found = true;
      }
    }
  }
  return users;
};

/** Taxes this one may add to its base: any other goods tax that does not use it, active unless already chosen. */
export const baseTaxOptions = (taxes: AduanaTax[], form: Pick<AduanaTaxForm, "id" | "base_tax_ids">) => {
  const users = form.id === null ? new Set<string>() : usersOf(taxes, String(form.id));
  return taxes.filter(
    (tax) =>
      tax.scope === "GOODS" &&
      String(tax.id) !== String(form.id) &&
      !users.has(String(tax.id)) &&
      (tax.active || form.base_tax_ids.includes(String(tax.id))),
  );
};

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
