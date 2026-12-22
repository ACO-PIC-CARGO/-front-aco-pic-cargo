<script setup lang="ts">
import { computed } from "vue";
import type { GoodsTax } from "@/types/billingEntries";

const props = defineProps<{ taxes: GoodsTax[] }>();
const total = computed(() => props.taxes.reduce((sum, tax) => sum + Number(tax.amount), 0));
</script>

<template>
  <section>
    <h3>Impuestos de Aduanas</h3>
    <p class="text-body-small text-medium-emphasis mb-2">
      Son informativos: no suman a ingresos, costos, deuda ni profit.
    </p>
    <v-card>
      <v-table density="compact">
        <thead>
          <tr>
            <th>Impuesto</th>
            <th class="text-right">
              Monto
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(tax, index) in taxes"
            :key="index"
          >
            <td>{{ tax.name }}</td>
            <td class="text-right">
              {{ Number(tax.amount).toFixed(2) }} USD
            </td>
          </tr>
          <tr class="cg-subtotal">
            <td>Total impuestos</td>
            <td class="text-right">
              {{ total.toFixed(2) }} USD
            </td>
          </tr>
        </tbody>
      </v-table>
    </v-card>
  </section>
</template>
