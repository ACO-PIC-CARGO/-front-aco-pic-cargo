<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from "vue";
import { storeToRefs } from "pinia";
import { useDisplay } from "vuetify";
import { amountRule, suggestedTaxIds, taxOptionTitle } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { useProveedorStore } from "@/stores/proveedor";
import { BILLING_NATURES, CHARGE_BASES, type AduanaTax } from "@/types/aduanaCatalog";
import type { QuoteLine, QuoteLineForm } from "@/types/aduanaQuote";
import { emptyLineForm, lineFormFrom, lineFromForm } from "./aduanaQuoteLines";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ line: QuoteLine | null }>();
const emit = defineEmits<{ save: [line: QuoteLine] }>();

const store = useAduanaQuoteStore();
const proveedorStore = useProveedorStore();
const { setup, header } = storeToRefs(store);
const { xs } = useDisplay();
const draft = ref<QuoteLineForm>(emptyLineForm());
const taxesTouched = shallowRef(false);
const form = useTemplateRef("form");
const conceptTaxes = computed(() => setup.value.taxes.filter((tax) => tax.scope === "CONCEPT"));
const multiplierOptions = computed(() => {
  const byCode = new Map<string, { value: string; title: string }>();
  for (const item of setup.value.multipliers) {
    if (String(item.id_shipment) === String(header.value.shipment_id) && !byCode.has(item.code)) {
      byCode.set(item.code, { value: item.code, title: `${item.code} · ${item.name}` });
    }
  }
  return [...byCode.values()];
});
const required = (message: string) => [(value: unknown) => (value !== null && value !== undefined && String(value).trim() !== "") || message];
const priceRules = [amountRule("Escribe un número de 0 o más.")];
const optionalAmount = [amountRule(null)];
const includedRules = [(value: unknown) => (Number.isInteger(Number(value)) && Number(value) >= 0) || "Escribe un número entero de 0 o más."];

const searchProviders = (search: string | null) =>
  proveedorStore.obtenerProveedorPricing({ id: String(draft.value.provider_id ?? ""), search: search || null });

watch(open, async (isOpen) => {
  if (!isOpen) return;
  draft.value = props.line ? lineFormFrom(props.line) : emptyLineForm();
  taxesTouched.value = props.line !== null;
  if (!props.line) draft.value.tax_ids = suggestedTaxIds(setup.value.taxes, draft.value.billing_nature);
  await searchProviders(null);
  await nextTick();
  form.value?.resetValidation();
});

watch(
  () => draft.value.billing_nature,
  (nature) => {
    if (!taxesTouched.value) draft.value.tax_ids = suggestedTaxIds(setup.value.taxes, nature);
  },
);

async function submit() {
  if (!(await form.value?.validate())?.valid) return;
  const provider = proveedorStore.lstProveedores.find((item) => String(item.id) === String(draft.value.provider_id));
  emit("save", lineFromForm(draft.value, props.line, setup.value.taxes, provider?.namelong ?? props.line?.provider ?? null));
  open.value = false;
}
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="760"
    :fullscreen="xs"
  >
    <v-form
      ref="form"
      @submit.prevent="submit"
    >
      <v-card>
        <v-card-title class="pt-5 px-6">
          {{ props.line ? "Editar costo" : "Nuevo costo" }}
        </v-card-title>
        <v-card-text class="px-6">
          <v-row density="compact">
            <v-col
              cols="12"
              sm="6"
            >
              <v-select
                id="aduana-line-service"
                v-model="draft.service_id"
                :items="setup.services"
                item-title="name"
                item-value="id"
                label="Servicio"
                :rules="required('Elige el servicio.')"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
            >
              <v-select
                id="aduana-line-nature"
                v-model="draft.billing_nature"
                :items="BILLING_NATURES"
                label="Naturaleza"
              />
            </v-col>
            <v-col cols="12">
              <v-text-field
                id="aduana-line-concept"
                v-model="draft.concept"
                label="Concepto"
                counter="150"
                maxlength="150"
                :rules="required('Escribe el concepto.')"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
            >
              <v-autocomplete
                id="aduana-line-provider"
                v-model="draft.provider_id"
                :items="proveedorStore.lstProveedores"
                item-title="namelong"
                item-value="id"
                label="Proveedor (opcional)"
                clearable
                no-filter
                @update:search="searchProviders"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
            >
              <v-select
                id="aduana-line-basis"
                v-model="draft.basis"
                :items="CHARGE_BASES"
                label="Base de cobro"
              />
            </v-col>
            <v-col
              v-if="draft.basis === 'MULTIPLIER'"
              cols="12"
            >
              <v-select
                id="aduana-line-multiplier"
                v-model="draft.multiplier_code"
                :items="multiplierOptions"
                label="Multiplicador"
                hint="En los multiplicadores de porcentaje (5, 13, 14 y 15) el precio es la tasa en %."
                persistent-hint
                :rules="required('Elige el multiplicador.')"
              />
            </v-col>
            <template v-if="draft.basis === 'QUANTITY'">
              <v-col
                cols="12"
                sm="6"
              >
                <v-text-field
                  v-model="draft.quantity_unit"
                  label="Unidad"
                  counter="30"
                  maxlength="30"
                  :rules="required('Escribe la unidad, por ejemplo hora o trámite.')"
                />
              </v-col>
              <v-col
                cols="12"
                sm="6"
              >
                <v-text-field
                  v-model="draft.quantity"
                  label="Cantidad"
                  type="number"
                  min="0"
                  :rules="priceRules"
                />
              </v-col>
            </template>
            <v-col
              v-if="draft.basis === 'TARIFF_LINE'"
              cols="12"
              sm="6"
            >
              <v-text-field
                v-model="draft.included_lines"
                label="Líneas incluidas en el precio"
                type="number"
                min="0"
                :rules="includedRules"
              />
            </v-col>
            <v-col
              cols="12"
              sm="4"
            >
              <v-text-field
                v-model="draft.unit_cost"
                label="Costo unitario"
                type="number"
                min="0"
                :rules="priceRules"
              />
            </v-col>
            <v-col
              cols="12"
              sm="4"
            >
              <v-text-field
                v-model="draft.unit_sale"
                label="Venta unitaria"
                type="number"
                min="0"
                :rules="priceRules"
              />
            </v-col>
            <v-col
              cols="12"
              sm="4"
            >
              <v-text-field
                v-model="draft.minimum"
                label="Mínimo"
                type="number"
                min="0"
                :rules="optionalAmount"
              />
            </v-col>
            <v-col cols="12">
              <v-switch
                v-model="draft.use_minimum"
                label="Usar mínimo"
                color="success"
                hide-details
              />
            </v-col>
            <v-col cols="12">
              <v-autocomplete
                id="aduana-line-taxes"
                v-model="draft.tax_ids"
                :items="conceptTaxes"
                :item-title="taxOptionTitle"
                :item-value="(tax: AduanaTax) => String(tax.id)"
                label="Impuestos del concepto"
                multiple
                chips
                closable-chips
                @update:model-value="taxesTouched = true"
              />
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions class="px-6 pb-5">
          <v-spacer />
          <v-btn
            variant="text"
            @click="open = false"
          >
            Cancelar
          </v-btn>
          <v-btn
            type="submit"
            color="success"
            variant="flat"
          >
            {{ props.line ? "Guardar cambios" : "Agregar costo" }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-form>
  </v-dialog>
</template>
