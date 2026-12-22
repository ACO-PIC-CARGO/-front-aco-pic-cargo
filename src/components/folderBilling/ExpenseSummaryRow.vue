<script setup lang="ts">
import { computed } from "vue";
import { totalsOf } from "@/utils/expenseControlParts";

const props = withDefaults(
  defineProps<{
    label: string;
    rows: object[];
    /** Name of the tax columns; without it the table has none. */
    taxName?: string;
    labelColumns?: number;
    restColumns: number;
  }>(),
  { taxName: undefined, labelColumns: 1 },
);

const amounts = computed(() => {
  const totals = totalsOf(props.rows);
  return [
    { label: "Monto Pr", value: totals.monto_pr, color: "#d6f4ff" },
    props.taxName && { label: `${props.taxName} Pr`, value: totals.igv_pr, color: "#d6f4ff" },
    { label: "Total Pr", value: totals.total_pr, color: "#d6f4ff" },
    { label: "Monto Op", value: totals.monto_op, color: "#ffd6d6" },
    props.taxName && { label: `${props.taxName} Op`, value: totals.igv_op, color: "#ffd6d6" },
    { label: "Total Op", value: totals.total_op, color: "#ffd6d6" },
  ].filter((amount): amount is { label: string; value: number; color: string } => !!amount);
});
</script>

<template>
  <tr class="cg-subtotal">
    <td
      :colspan="labelColumns"
      class="cg-full"
    >
      {{ label }}
    </td>
    <td
      v-for="amount in amounts"
      :key="amount.label"
      :data-label="amount.label"
      :style="{ background: amount.color }"
    >
      {{ amount.value.toFixed(2) }}
    </td>
    <td
      :colspan="restColumns"
      class="cg-subtotal__resto"
    />
  </tr>
</template>
