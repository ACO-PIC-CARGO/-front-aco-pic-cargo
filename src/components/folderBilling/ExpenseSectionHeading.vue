<script setup lang="ts">
import type { ExpensePart } from "@/utils/expenseControlParts";

const props = defineProps<{ side: "income" | "cost"; parts: ExpensePart[] }>();
const totalOf = (stage: "pr" | "op") => props.parts.reduce((sum, part) => sum + part[props.side][stage], 0).toFixed(2);
</script>

<template>
  <section class="cg-seccion cg-seccion--dividida">
    <h2 class="cg-seccion__titulo">
      <v-icon :color="side === 'income' ? 'success' : 'error'">
        {{ side === "income" ? "mdi-cash-plus" : "mdi-cash-minus" }}
      </v-icon>
      <template v-if="side === 'income'">
        Ingresos <small>(Venta al cliente)</small>
      </template>
      <template v-else>
        Costos
      </template>
    </h2>
    <div class="cg-seccion__totales">
      <span class="cg-total cg-total--pr">PR: <b>{{ totalOf("pr") }} USD</b></span>
      <span class="cg-total cg-total--op">OP: <b>{{ totalOf("op") }} USD</b></span>
    </div>
  </section>
</template>
