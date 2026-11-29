<script setup lang="ts">
import { storeToRefs } from "pinia";
import { amountRule } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { QuoteLine } from "@/types/aduanaQuote";
import { currencyFormat } from "@/utils/cotizacion";
import AduanaChargeSelect from "./AduanaChargeSelect.vue";
import { chargeChoiceOf, isPercentCharge, withCharge } from "./aduanaQuoteCharge";
import { lineTotals, taxResults, type OptionSection } from "./aduanaQuoteLines";
import { toNumber } from "./aduanaQuoteQuantity";

defineProps<{ sections: OptionSection[]; total: number }>();
const emit = defineEmits<{
  create: [];
  remove: [line: QuoteLine];
  taxes: [line: QuoteLine];
}>();

const store = useAduanaQuoteStore();
const { readonly } = storeToRefs(store);
const priceRules = [amountRule("Escribe un número de 0 o más.")];
const totalsOf = (line: QuoteLine) => lineTotals(line, store.context);
const taxesOf = (line: QuoteLine) =>
  taxResults(line.taxes, { LINE_AMOUNT: totalsOf(line).sale_total }).filter((result) => result.applied);
const changeCharge = (line: QuoteLine, choice: string | null) => choice && Object.assign(line, withCharge(line, choice));
</script>

<template>
  <v-container fluid>
    <div class="text-headline-small my-1 py-2">
      Ventas {{ currencyFormat(total) }}
      <v-btn
        v-if="!readonly"
        variant="text"
        icon
        color="primary"
        aria-label="Agregar una venta"
        @click="emit('create')"
      >
        <v-icon>mdi-plus</v-icon>
      </v-btn>
    </div>
    <v-expansion-panels multiple>
      <v-expansion-panel
        v-for="section in sections.filter((item) => item.lines.length)"
        :key="String(section.service.service_id)"
        class="my-1"
      >
        <v-expansion-panel-title>{{ section.service.name }} : {{ currencyFormat(section.sale) }}</v-expansion-panel-title>
        <v-expansion-panel-text class="sale-panel">
          <v-table density="compact">
            <thead>
              <tr>
                <th v-if="!readonly" />
                <th>Conceptos</th>
                <th>Multiplicador</th>
                <th class="text-end">
                  Venta Unitaria
                </th>
                <th class="text-end">
                  Sub Total
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="line in section.lines"
                :key="line.key"
              >
                <td
                  v-if="!readonly"
                  class="text-no-wrap"
                >
                  <v-btn
                    variant="text"
                    icon
                    color="red"
                    size="x-small"
                    density="comfortable"
                    class="mx-1"
                    aria-label="Quitar venta"
                    @click="emit('remove', line)"
                  >
                    <v-icon>mdi-delete</v-icon>
                  </v-btn>
                  <v-btn
                    variant="text"
                    icon
                    color="primary"
                    size="x-small"
                    density="comfortable"
                    class="mx-1"
                    aria-label="Editar los impuestos del concepto"
                    @click="emit('taxes', line)"
                  >
                    <v-icon>mdi-percent-outline</v-icon>
                  </v-btn>
                </td>
                <td class="sale-panel__concept">
                  <v-text-field
                    v-model="line.concept"
                    density="compact"
                    maxlength="150"
                    aria-label="Concepto"
                  />
                </td>
                <td class="sale-panel__charge">
                  <AduanaChargeSelect
                    :model-value="chargeChoiceOf(line)"
                    aria-label="Multiplicador"
                    @update:model-value="changeCharge(line, $event)"
                  />
                </td>
                <td class="sale-panel__amount">
                  <v-text-field
                    v-model="line.unit_sale"
                    density="compact"
                    type="number"
                    min="0"
                    step="any"
                    aria-label="Venta unitaria"
                    :prefix="isPercentCharge(line) ? undefined : '$'"
                    :suffix="isPercentCharge(line) ? '%' : undefined"
                    :rules="priceRules"
                  />
                </td>
                <td class="sale-panel__amount text-end">
                  {{ currencyFormat(totalsOf(line).sale_total) }}
                  <div
                    v-if="line.use_minimum"
                    class="sale-panel__detail text-medium-emphasis"
                  >
                    Mín. {{ currencyFormat(toNumber(line.minimum)) }}
                  </div>
                  <div
                    v-for="result in taxesOf(line)"
                    :key="result.id"
                    class="sale-panel__detail text-primary"
                  >
                    {{ result.code }} {{ currencyFormat(result.amount) }}
                  </div>
                </td>
              </tr>
            </tbody>
          </v-table>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </v-container>
</template>

<style scoped>
.sale-panel :deep(.v-expansion-panel-text__wrapper) {
  padding: 0;
}

td {
  padding: 0 3px !important;
}

th {
  padding: 0 6px !important;
}

.sale-panel__concept {
  width: 40%;
  min-width: 100px;
}

.sale-panel__charge {
  width: 25%;
  min-width: 100px;
}

.sale-panel__amount {
  min-width: 80px;
}

.sale-panel__detail {
  font-size: 0.7rem;
  white-space: nowrap;
}
</style>
