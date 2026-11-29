<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from "vue";
import { storeToRefs } from "pinia";
import { amountRule, taxOptionTitle } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { TAX_COMPONENTS, TAX_EFFECTS, type TaxScope } from "@/types/aduanaCatalog";
import type { QuoteTax } from "@/types/aduanaQuote";
import { required } from "./aduanaQuoteFieldRules";
import { emptyManualTax, manualTax, quoteTaxFrom, type ManualTaxForm } from "./aduanaQuoteLines";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ taxes: QuoteTax[]; scope: TaxScope }>();
const emit = defineEmits<{ add: [tax: QuoteTax] }>();

const MANUAL = "MANUAL";
const CALCS = [
  { value: "PERCENT", title: "Porcentaje" },
  { value: "FIXED", title: "Monto fijo" },
];

const { setup } = storeToRefs(useAduanaQuoteStore());
const form = useTemplateRef("form");
const choice = shallowRef<string | null>(null);
const manual = ref<ManualTaxForm>(emptyManualTax());
const choices = computed(() => [
  ...setup.value.taxes
    .filter((tax) => tax.scope === props.scope && !props.taxes.some((item) => String(item.tax_id) === String(tax.id)))
    .map((tax) => ({ value: String(tax.id), title: taxOptionTitle(tax) })),
  { value: MANUAL, title: "Impuesto manual" },
]);
const componentChoices = computed(() => TAX_COMPONENTS.filter((component) => component.scope === props.scope));
const componentRules = [() => manual.value.components.length > 0 || "Elige sobre qué se calcula."];

watch(open, async (isOpen) => {
  if (!isOpen) return;
  choice.value = null;
  manual.value = emptyManualTax();
  await nextTick();
  form.value?.resetValidation();
});

async function submit() {
  if (!(await form.value?.validate())?.valid) return;
  const catalogTax = setup.value.taxes.find((tax) => String(tax.id) === choice.value);
  const sequence = Math.max(0, ...props.taxes.map((tax) => tax.definition.sequence)) + 1;
  emit("add", catalogTax ? { ...quoteTaxFrom(catalogTax), applied: true } : manualTax(manual.value, props.scope, sequence));
  open.value = false;
}
</script>

<template>
  <v-dialog
    v-model="open"
    persistent
    max-width="460"
  >
    <v-form
      ref="form"
      @submit.prevent="submit"
    >
      <v-card>
        <v-card-title>Nuevo Impuesto</v-card-title>
        <v-card-text>
          <v-select
            v-model="choice"
            :items="choices"
            label="Impuesto"
            :rules="required('Elige el impuesto.')"
          />
          <template v-if="choice === MANUAL">
            <v-text-field
              v-model="manual.name"
              label="Nombre"
              :rules="required('Escribe el nombre del impuesto.')"
            />
            <v-select
              v-model="manual.effect"
              :items="TAX_EFFECTS"
              label="Efecto"
            />
            <v-select
              v-model="manual.calc"
              :items="CALCS"
              label="Cálculo"
            />
            <template v-if="manual.calc === 'PERCENT'">
              <v-text-field
                v-model="manual.rate"
                label="Porcentaje"
                type="number"
                min="0"
                step="any"
                prefix="%"
                :rules="[amountRule('Escribe el porcentaje.')]"
              />
              <v-select
                v-model="manual.components"
                :items="componentChoices"
                label="Se calcula sobre"
                multiple
                :rules="componentRules"
              />
            </template>
            <v-text-field
              v-else
              v-model="manual.amount"
              label="Monto"
              type="number"
              min="0"
              step="any"
              prefix="$"
              :rules="[amountRule('Escribe el monto.')]"
            />
          </template>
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
