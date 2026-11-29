<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { storeToRefs } from "pinia";
import type { TaxComponents } from "@/components/Configuracion/Aduanas/aduanaTaxCalculator";
import { amountRule } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { TaxScope } from "@/types/aduanaCatalog";
import type { QuoteTax } from "@/types/aduanaQuote";
import AduanaQuoteNewTaxDialog from "./AduanaQuoteNewTaxDialog.vue";
import { money } from "./aduanaQuoteFormat";
import { taxResults } from "./aduanaQuoteLines";

/** `baseRows` are the read-only rows above the taxes, such as FOB to CIF; the last one is the base of the taxes. */
const taxes = defineModel<QuoteTax[]>({ required: true });
const props = withDefaults(
  defineProps<{
    scope: TaxScope;
    components: TaxComponents;
    baseRows?: { code: string; description: string; amount: number }[];
  }>(),
  { baseRows: () => [] },
);

const { readonly } = storeToRefs(useAduanaQuoteStore());
const adding = shallowRef(false);
const optionalAmount = [amountRule(null)];
const results = computed(() => new Map(taxResults(taxes.value, props.components).map((result) => [result.id, result])));
const resultOf = (tax: QuoteTax) => results.value.get(String(tax.definition.id));

function patch(key: string, change: Partial<QuoteTax>) {
  taxes.value = taxes.value.map((tax) => (tax.key === key ? { ...tax, ...change } : tax));
}

function remove(key: string) {
  taxes.value = taxes.value.filter((tax) => tax.key !== key);
}
</script>

<template>
  <div>
    <v-table density="compact">
      <thead>
        <tr>
          <th>#</th>
          <th>Aplica</th>
          <th>Código</th>
          <th>Descripción</th>
          <th>Porcentaje</th>
          <th>Monto manual</th>
          <th class="text-end">
            Monto
          </th>
          <th />
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(row, index) in baseRows"
          :key="row.code"
          class="tax-table__base"
        >
          <td>{{ index + 1 }}</td>
          <td />
          <td>{{ row.code }}</td>
          <td>
            {{ row.description }}
            <p
              v-if="index === baseRows.length - 1"
              class="tax-table__hint"
            >
              Monto para Cálculo de Impuestos
            </p>
          </td>
          <td />
          <td />
          <td class="text-end">
            {{ money(row.amount) }}
          </td>
          <td />
        </tr>
        <tr v-if="!taxes.length">
          <td
            colspan="8"
            class="text-center text-medium-emphasis"
          >
            Aún no hay impuestos.
            <template v-if="!readonly">
              Agrégalos con el botón Agregar impuesto.
            </template>
          </td>
        </tr>
        <tr
          v-for="(tax, index) in taxes"
          :key="tax.key"
        >
          <td>{{ baseRows.length + index + 1 }}</td>
          <td>
            <v-checkbox-btn
              :model-value="tax.applied"
              density="compact"
              :aria-label="`Aplicar ${tax.definition.name}`"
              @update:model-value="patch(tax.key, { applied: Boolean($event) })"
            />
          </td>
          <td>{{ tax.definition.code }}</td>
          <td>
            {{ tax.definition.name }}
            <p class="tax-table__formula text-medium-emphasis">
              {{ resultOf(tax)?.formula || "Sin aplicar" }}
            </p>
          </td>
          <td class="tax-table__field">
            <v-text-field
              v-if="tax.definition.calc === 'PERCENT'"
              :model-value="tax.rate ?? tax.definition.rate"
              density="compact"
              type="number"
              min="0"
              step="any"
              prefix="%"
              :aria-label="`Porcentaje de ${tax.definition.name}`"
              :placeholder="String(tax.definition.rate)"
              :disabled="!tax.definition.rate_editable"
              :rules="optionalAmount"
              @update:model-value="patch(tax.key, { rate: $event })"
            />
            <v-text-field
              v-else-if="tax.definition.calc === 'PER_UNIT'"
              :model-value="tax.quantity ?? tax.definition.default_quantity"
              density="compact"
              type="number"
              min="0"
              step="any"
              :suffix="tax.definition.unit ?? undefined"
              :aria-label="`Cantidad de ${tax.definition.name}`"
              :placeholder="String(tax.definition.default_quantity)"
              :disabled="!tax.definition.rate_editable"
              :rules="optionalAmount"
              @update:model-value="patch(tax.key, { quantity: $event })"
            />
          </td>
          <td class="tax-table__field">
            <v-text-field
              :model-value="tax.manual_amount"
              density="compact"
              type="number"
              min="0"
              step="any"
              prefix="$"
              :aria-label="`Monto manual de ${tax.definition.name}`"
              :rules="optionalAmount"
              @update:model-value="patch(tax.key, { manual_amount: $event || null })"
            />
          </td>
          <td class="text-end">
            {{ money(resultOf(tax)?.amount ?? 0) }}
          </td>
          <td>
            <v-btn
              v-if="tax.tax_id === null && !readonly"
              variant="text"
              icon
              color="red"
              size="x-small"
              aria-label="Quitar impuesto manual"
              @click="remove(tax.key)"
            >
              <v-icon>mdi-delete</v-icon>
            </v-btn>
          </td>
        </tr>
      </tbody>
    </v-table>
    <v-btn
      v-if="!readonly"
      class="ma-1"
      size="small"
      variant="text"
      color="primary"
      prepend-icon="mdi-plus"
      @click="adding = true"
    >
      Agregar impuesto
    </v-btn>
    <AduanaQuoteNewTaxDialog
      v-model="adding"
      :taxes="taxes"
      :scope="scope"
      @add="taxes = [...taxes, $event]"
    />
  </div>
</template>

<style scoped>
.tax-table__base {
  background-color: #fff9c4;
}

.tax-table__hint {
  margin: 0;
  color: blue;
  font-size: 0.8em;
  font-style: italic;
}

.tax-table__formula {
  margin: 0;
  font-size: 0.75rem;
}

.tax-table__field {
  min-width: 100px;
}

td,
th {
  padding: 0 8px !important;
}
</style>
