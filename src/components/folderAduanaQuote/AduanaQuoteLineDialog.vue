<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from "vue";
import { storeToRefs } from "pinia";
import { amountRule } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { QuoteLine, QuoteLineForm } from "@/types/aduanaQuote";
import AduanaChargeSelect from "./AduanaChargeSelect.vue";
import AduanaProviderField from "./AduanaProviderField.vue";
import { isPercentCharge } from "./aduanaQuoteCharge";
import { required } from "./aduanaQuoteFieldRules";
import { emptyLineForm, lineFormFrom, lineFromForm } from "./aduanaQuoteLines";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ line: QuoteLine | null }>();
const emit = defineEmits<{ save: [line: QuoteLine] }>();

const { sections } = storeToRefs(useAduanaQuoteStore());
const draft = ref<QuoteLineForm>(emptyLineForm());
const provider = shallowRef<string | null>(null);
const form = useTemplateRef("form");
const prefix = computed(() => (isPercentCharge(draft.value) ? undefined : "$"));
const suffix = computed(() => (isPercentCharge(draft.value) ? "%" : undefined));
const priceRules = [amountRule("Escribe un número de 0 o más.")];
const optionalAmount = [amountRule(null)];

watch(open, async (isOpen) => {
  if (!isOpen) return;
  draft.value = props.line ? lineFormFrom(props.line) : emptyLineForm();
  provider.value = props.line?.provider ?? null;
  await nextTick();
  form.value?.resetValidation();
});

async function submit() {
  if (!(await form.value?.validate())?.valid) return;
  draft.value.section_id = sections.value.find((section) => section.name === draft.value.section_name)?.section_id ?? null;
  emit("save", lineFromForm(draft.value, props.line, provider.value));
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
                v-model="draft.section_name"
                density="compact"
                :items="sections"
                item-title="name"
                item-value="name"
                label="Sección"
                no-data-text="Elige el subtipo de aduana en Datos principales para tener sus secciones."
                :rules="required('Elige la sección.')"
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
                v-model="draft.multiplier_code"
                label="Multiplicador"
                :rules="required('Elige el multiplicador.')"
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
