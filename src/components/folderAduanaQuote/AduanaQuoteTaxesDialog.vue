<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef } from "vue";
import { useDisplay } from "vuetify";
import type { TaxComponents } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";
import { amountRule, taxOptionTitle } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { TAX_COMPONENTS, TAX_EFFECTS, type AduanaTax, type TaxScope } from "@/types/aduanaCatalog";
import type { QuoteTax } from "@/types/aduanaQuote";
import { emptyManualTax, manualTax, quoteTaxFrom, taxResults, type ManualTaxForm } from "./aduanaQuoteLines";

const open = defineModel<boolean>({ required: true });
const taxes = defineModel<QuoteTax[]>("taxes", { required: true });
const props = defineProps<{ title: string; scope: TaxScope; components: TaxComponents; catalog: AduanaTax[] }>();

const CALCS = [
  { value: "PERCENT", title: "Porcentaje" },
  { value: "FIXED", title: "Monto fijo" },
];

const { xs } = useDisplay();
const money = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const results = computed(() => taxResults(taxes.value, props.components));
const resultOf = (tax: QuoteTax) => results.value.find((result) => result.id === String(tax.definition.id));
const available = computed(() =>
  props.catalog.filter((tax) => tax.scope === props.scope && !taxes.value.some((item) => String(item.tax_id) === String(tax.id))),
);
const componentChoices = computed(() => TAX_COMPONENTS.filter((component) => component.scope === props.scope));
const chosen = shallowRef<string | null>(null);
const manual = ref<ManualTaxForm>(emptyManualTax());
const manualForm = useTemplateRef("manualForm");
const optionalAmount = [amountRule(null)];
const requiredName = [(value: string) => value.trim().length > 0 || "Escribe el nombre del impuesto."];
const requiredRate = [amountRule("Escribe la tasa.")];
const requiredAmount = [amountRule("Escribe el monto.")];
const requiredComponents = [() => manual.value.calc === "FIXED" || manual.value.components.length > 0 || "Elige sobre qué se calcula."];

function patch(key: string, change: Partial<QuoteTax>) {
  taxes.value = taxes.value.map((tax) => (tax.key === key ? { ...tax, ...change } : tax));
}

function addCatalog() {
  const tax = props.catalog.find((item) => String(item.id) === chosen.value);
  if (!tax) return;
  taxes.value = [...taxes.value, { ...quoteTaxFrom(tax), applied: true }];
  chosen.value = null;
}

async function addManual() {
  if (!(await manualForm.value?.validate())?.valid) return;
  const sequence = Math.max(0, ...taxes.value.map((tax) => tax.definition.sequence)) + 1;
  taxes.value = [...taxes.value, manualTax(manual.value, props.scope, sequence)];
  manual.value = emptyManualTax();
  manualForm.value?.resetValidation();
}

function remove(key: string) {
  taxes.value = taxes.value.filter((tax) => tax.key !== key);
}
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="1000"
    :fullscreen="xs"
  >
    <v-card>
      <v-card-title class="pt-5 px-6">
        {{ props.title }}
      </v-card-title>
      <v-card-text class="px-6">
        <p
          v-if="!taxes.length"
          class="text-body-small text-medium-emphasis mb-3"
        >
          Aún no hay impuestos aquí. Agrega uno del catálogo o uno manual.
        </p>
        <v-table
          v-else
          density="compact"
        >
          <thead>
            <tr>
              <th>Impuesto</th>
              <th>Aplica</th>
              <th>Tasa o cantidad</th>
              <th>Monto manual</th>
              <th class="text-end">
                Monto
              </th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="tax in taxes"
              :key="tax.key"
            >
              <td>
                <div>{{ tax.definition.name }}</div>
                <div class="text-body-small text-medium-emphasis">
                  {{ resultOf(tax)?.formula || "Sin aplicar" }}
                </div>
              </td>
              <td>
                <v-switch
                  :model-value="tax.applied"
                  color="success"
                  hide-details
                  density="compact"
                  @update:model-value="patch(tax.key, { applied: Boolean($event) })"
                />
              </td>
              <td style="min-width: 140px">
                <v-text-field
                  v-if="tax.definition.rate_editable && tax.definition.calc === 'PERCENT'"
                  :model-value="tax.rate"
                  :placeholder="String(tax.definition.rate)"
                  label="Tasa %"
                  type="number"
                  min="0"
                  :rules="optionalAmount"
                  hide-details="auto"
                  density="compact"
                  variant="outlined"
                  @update:model-value="patch(tax.key, { rate: $event })"
                />
                <v-text-field
                  v-else-if="tax.definition.rate_editable && tax.definition.calc === 'PER_UNIT'"
                  :model-value="tax.quantity"
                  :placeholder="String(tax.definition.default_quantity)"
                  :label="`Cantidad (${tax.definition.unit})`"
                  type="number"
                  min="0"
                  :rules="optionalAmount"
                  hide-details="auto"
                  density="compact"
                  variant="outlined"
                  @update:model-value="patch(tax.key, { quantity: $event })"
                />
                <span
                  v-else
                  class="text-body-small"
                >—</span>
              </td>
              <td style="min-width: 140px">
                <v-text-field
                  :model-value="tax.manual_amount"
                  label="Monto manual"
                  type="number"
                  min="0"
                  clearable
                  :rules="optionalAmount"
                  hide-details="auto"
                  density="compact"
                  variant="outlined"
                  @update:model-value="patch(tax.key, { manual_amount: $event || null })"
                />
              </td>
              <td class="text-end">
                {{ money.format(resultOf(tax)?.amount ?? 0) }}
              </td>
              <td class="text-end">
                <v-btn
                  v-if="tax.tax_id === null"
                  icon="mdi-delete"
                  variant="text"
                  size="small"
                  color="error"
                  aria-label="Quitar impuesto manual"
                  @click="remove(tax.key)"
                />
              </td>
            </tr>
          </tbody>
        </v-table>

        <v-divider class="my-4" />
        <div class="text-title-small mb-2">
          Agregar impuesto del catálogo
        </div>
        <div class="d-flex ga-2 align-start">
          <v-select
            v-model="chosen"
            :items="available"
            :item-title="taxOptionTitle"
            :item-value="(tax: AduanaTax) => String(tax.id)"
            label="Impuesto"
            no-data-text="Todos los impuestos del catálogo ya están en la lista."
            variant="outlined"
            density="compact"
          />
          <v-btn
            color="primary"
            variant="tonal"
            :disabled="!chosen"
            @click="addCatalog"
          >
            Agregar
          </v-btn>
        </div>

        <div class="text-title-small mt-4 mb-2">
          Agregar impuesto manual
        </div>
        <v-form
          ref="manualForm"
          @submit.prevent="addManual"
        >
          <v-row density="compact">
            <v-col
              cols="12"
              sm="4"
            >
              <v-text-field
                v-model="manual.name"
                label="Nombre"
                :rules="requiredName"
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col
              cols="6"
              sm="2"
            >
              <v-select
                v-model="manual.effect"
                :items="TAX_EFFECTS"
                label="Efecto"
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col
              cols="6"
              sm="3"
            >
              <v-select
                v-model="manual.calc"
                :items="CALCS"
                label="Cálculo"
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col
              cols="12"
              sm="3"
            >
              <v-text-field
                v-if="manual.calc === 'PERCENT'"
                v-model="manual.rate"
                label="Tasa %"
                type="number"
                min="0"
                :rules="requiredRate"
                variant="outlined"
                density="compact"
              />
              <v-text-field
                v-else
                v-model="manual.amount"
                label="Monto"
                type="number"
                min="0"
                :rules="requiredAmount"
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col
              v-if="manual.calc === 'PERCENT'"
              cols="12"
            >
              <div class="d-flex flex-wrap ga-4">
                <v-checkbox
                  v-for="component in componentChoices"
                  :key="component.value"
                  v-model="manual.components"
                  :value="component.value"
                  :label="component.title"
                  hide-details
                  density="compact"
                />
              </div>
              <v-input
                :model-value="manual.components.length"
                :rules="requiredComponents"
              />
            </v-col>
            <v-col
              cols="12"
              class="d-flex justify-end"
            >
              <v-btn
                type="submit"
                color="primary"
                variant="tonal"
                prepend-icon="mdi-plus"
              >
                Agregar impuesto manual
              </v-btn>
            </v-col>
          </v-row>
        </v-form>
      </v-card-text>
      <v-card-actions class="px-6 pb-5">
        <v-spacer />
        <v-btn
          color="success"
          variant="flat"
          @click="open = false"
        >
          Listo
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
