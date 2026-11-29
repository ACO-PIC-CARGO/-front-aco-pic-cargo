<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from "vue";
import { storeToRefs } from "pinia";
import { amountRule, suggestedTaxIds, taxOptionTitle } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { BILLING_NATURES, type AduanaTax } from "@/types/aduanaCatalog";
import type { QuoteLine, QuoteLineForm, QuoteTaxDefinition } from "@/types/aduanaQuote";
import AduanaChargeSelect from "./AduanaChargeSelect.vue";
import AduanaProviderField from "./AduanaProviderField.vue";
import { chargeChoiceOf, chargeOf, isPercentCharge } from "./aduanaQuoteCharge";
import { required, wholeFrom } from "./aduanaQuoteFieldRules";
import { emptyLineForm, lineFormFrom, lineFromForm } from "./aduanaQuoteLines";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ line: QuoteLine | null }>();
const emit = defineEmits<{ save: [line: QuoteLine] }>();

const { setup } = storeToRefs(useAduanaQuoteStore());
const draft = ref<QuoteLineForm>(emptyLineForm());
const provider = shallowRef<string | null>(null);
const taxesTouched = shallowRef(false);
const form = useTemplateRef("form");
/** The catalog's taxes, plus the ones this cost already had that were deactivated later. */
const conceptTaxes = computed<(AduanaTax | QuoteTaxDefinition)[]>(() => {
  const listed = setup.value.taxes.filter((tax) => tax.scope === "CONCEPT");
  const kept = (props.line?.taxes ?? []).filter(
    (tax) => tax.tax_id !== null && !listed.some((item) => String(item.id) === String(tax.tax_id)),
  );
  return [...listed, ...kept.map((tax) => tax.definition)];
});
const charge = computed({
  get: () => chargeChoiceOf(draft.value),
  set: (choice) => Object.assign(draft.value, chargeOf(choice)),
});
const prefix = computed(() => (isPercentCharge(draft.value) ? undefined : "$"));
const suffix = computed(() => (isPercentCharge(draft.value) ? "%" : undefined));
const priceRules = [amountRule("Escribe un número de 0 o más.")];
const optionalAmount = [amountRule(null)];
const includedRules = wholeFrom(0, "Escribe un número entero de 0 o más.");

watch(open, async (isOpen) => {
  if (!isOpen) return;
  draft.value = props.line ? lineFormFrom(props.line) : emptyLineForm();
  provider.value = props.line?.provider ?? null;
  taxesTouched.value = props.line !== null;
  if (!props.line) draft.value.tax_ids = suggestedTaxIds(setup.value.taxes, draft.value.billing_nature);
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
  emit("save", lineFromForm(draft.value, props.line, setup.value.taxes, provider.value));
  open.value = false;
}
</script>

<template>
  <v-dialog
    v-model="open"
    persistent
    scrollable
    max-width="560"
  >
    <v-form
      ref="form"
      @submit.prevent="submit"
    >
      <v-card>
        <v-card-title>{{ line ? "Editar Costo" : "Nuevo Costo" }}</v-card-title>
        <v-card-text>
          <v-row>
            <v-col
              cols="12"
              class="py-1"
            >
              <v-select
                v-model="draft.service_id"
                density="compact"
                :items="setup.services"
                item-title="name"
                item-value="id"
                :value-comparator="(a, b) => String(a) === String(b)"
                label="Servicio"
                :rules="required('Elige el servicio.')"
              />
            </v-col>
            <v-col
              cols="12"
              class="py-1"
            >
              <AduanaProviderField
                v-model:provider-id="draft.provider_id"
                v-model:provider="provider"
                label="Proveedor (opcional)"
                clearable
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
              class="py-1"
            >
              <AduanaChargeSelect
                v-model="charge"
                label="Multiplicador"
                :rules="required('Elige el multiplicador.')"
              />
            </v-col>
            <v-col
              cols="12"
              sm="6"
              class="py-1"
            >
              <v-select
                v-model="draft.billing_nature"
                density="compact"
                :items="BILLING_NATURES"
                label="Naturaleza"
              />
            </v-col>
            <template v-if="draft.basis === 'QUANTITY'">
              <v-col
                cols="6"
                class="py-1"
              >
                <v-text-field
                  v-model="draft.quantity"
                  density="compact"
                  label="Cantidad"
                  type="number"
                  min="0"
                  step="any"
                  :rules="priceRules"
                />
              </v-col>
              <v-col
                cols="6"
                class="py-1"
              >
                <v-text-field
                  v-model="draft.quantity_unit"
                  density="compact"
                  label="Unidad"
                  maxlength="30"
                  :rules="required('Escribe la unidad, por ejemplo hora o trámite.')"
                />
              </v-col>
            </template>
            <v-col
              v-if="draft.basis === 'TARIFF_LINE'"
              cols="12"
              class="py-1"
            >
              <v-text-field
                v-model="draft.included_lines"
                density="compact"
                label="Líneas incluidas en el precio"
                type="number"
                min="0"
                :rules="includedRules"
              />
            </v-col>
            <v-col
              cols="12"
              class="py-1"
            >
              <v-text-field
                v-model="draft.concept"
                density="compact"
                label="Concepto"
                maxlength="150"
                :rules="required('Escribe el concepto.')"
              />
            </v-col>
            <v-col
              cols="6"
              class="py-1"
            >
              <v-text-field
                v-model="draft.unit_cost"
                density="compact"
                label="Costo unitario"
                type="number"
                min="0"
                step="any"
                :prefix="prefix"
                :suffix="suffix"
                :rules="priceRules"
              />
            </v-col>
            <v-col
              cols="6"
              class="py-1"
            >
              <v-text-field
                v-model="draft.unit_sale"
                density="compact"
                label="Venta unitaria"
                type="number"
                min="0"
                step="any"
                :prefix="prefix"
                :suffix="suffix"
                :rules="priceRules"
              />
            </v-col>
            <v-col
              cols="6"
              class="py-1"
            >
              <v-text-field
                v-model="draft.minimum"
                density="compact"
                label="Mínimo"
                type="number"
                min="0"
                step="any"
                prefix="$"
                :rules="optionalAmount"
              />
            </v-col>
            <v-col
              cols="6"
              class="py-1"
            >
              <v-checkbox
                v-model="draft.use_minimum"
                density="compact"
                label="Usar mínimo"
              />
            </v-col>
            <v-col
              cols="12"
              class="py-1"
            >
              <v-autocomplete
                v-model="draft.tax_ids"
                density="compact"
                :items="conceptTaxes"
                :item-title="taxOptionTitle"
                :item-value="(tax: AduanaTax | QuoteTaxDefinition) => String(tax.id)"
                label="Impuestos del concepto"
                no-data-text="No hay impuestos de concepto. Regístralos en Ficheros › Aduanas."
                multiple
                chips
                closable-chips
                @update:model-value="taxesTouched = true"
              />
            </v-col>
            <v-col
              v-if="!line"
              cols="12"
            >
              <v-alert
                variant="outlined"
                type="warning"
                prominent
                border="start"
                density="compact"
              >
                El concepto se verá reflejado al abrir la sección correspondiente.
              </v-alert>
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions class="d-flex justify-end">
          <v-btn
            type="submit"
            color="success"
          >
            Aceptar
          </v-btn>
          <v-btn
            color="red"
            @click="open = false"
          >
            Cancelar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-form>
  </v-dialog>
</template>
