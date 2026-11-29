<script setup lang="ts">
import { computed } from "vue";
import { storeToRefs } from "pinia";
import Swal from "sweetalert2";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { QuoteOption } from "@/types/aduanaQuote";
import { dayMonthYear, money } from "./aduanaQuoteFormat";
import { optionTotals } from "./aduanaQuoteLines";

const store = useAduanaQuoteStore();
const { options, context } = storeToRefs(store);
const rows = computed(() => options.value.map((option) => ({ option, totals: optionTotals(option, context.value) })));

function setUsed(option: QuoteOption, used: boolean) {
  const lastUsed = option.selected && options.value.filter((item) => item.selected).length === 1;
  if (!used && lastUsed) {
    Swal.fire({ icon: "warning", text: "Deja al menos una opción marcada con Usar." });
    return;
  }
  option.selected = used;
}
</script>

<template>
  <v-table
    density="compact"
    class="elevation-1"
  >
    <thead>
      <tr>
        <th>Opción</th>
        <th>Vigencia</th>
        <th>Tránsito</th>
        <th class="text-end">
          Costo
        </th>
        <th class="text-end">
          Venta
        </th>
        <th class="text-end">
          Ganancia
        </th>
        <th class="text-end">
          Impuestos
        </th>
        <th class="text-end">
          Total a pagar
        </th>
        <th>Usar</th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="{ option, totals } in rows"
        :key="option.number"
      >
        <td>Opción {{ option.number }}</td>
        <td>{{ dayMonthYear(option.valid_until) }}</td>
        <td>{{ option.transit_days ? `${option.transit_days} días` : "—" }}</td>
        <td class="text-end">
          {{ money(totals.cost) }}
        </td>
        <td class="text-end">
          {{ money(totals.sale) }}
        </td>
        <td class="text-end">
          {{ money(totals.profit) }}
        </td>
        <td class="text-end">
          {{ money(totals.conceptTaxes + totals.goodsTaxes) }}
        </td>
        <td class="text-end">
          {{ money(totals.total) }}
        </td>
        <td>
          <v-switch
            :model-value="option.selected"
            color="success"
            hide-details
            density="compact"
            @update:model-value="setUsed(option, Boolean($event))"
          />
        </td>
      </tr>
    </tbody>
  </v-table>
</template>
