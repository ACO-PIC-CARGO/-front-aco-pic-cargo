<script setup lang="ts">
import { computed } from "vue";
import { ALL_ROWS, PAGE_SIZES, pageCount } from "./accountHistory";

// Pie de tabla: filas por página (5, 10, 20, 50, 100 o Todo) y la página que se ve.
const props = defineProps<{ total: number }>();
const page = defineModel<number>("page", { required: true });
const size = defineModel<number>("size", { required: true });

const pages = computed(() => pageCount(props.total, size.value));
const range = computed(() => {
  if (!props.total) return "0 de 0";
  if (size.value === ALL_ROWS) return `1–${props.total} de ${props.total}`;
  const first = (page.value - 1) * size.value + 1;
  return `${first}–${Math.min(page.value * size.value, props.total)} de ${props.total}`;
});

function changeSize(value: number) {
  size.value = value;
  page.value = 1;
}
</script>

<template>
  <div class="history-pager">
    <span>Filas por página:</span>
    <v-select
      :model-value="size"
      :items="PAGE_SIZES"
      variant="outlined"
      density="compact"
      hide-details
      class="size-select"
      aria-label="Filas por página"
      @update:model-value="changeSize"
    />
    <span class="range">{{ range }}</span>
    <v-pagination
      v-if="pages > 1"
      v-model="page"
      :length="pages"
      :total-visible="5"
      density="compact"
      size="small"
    />
  </div>
</template>

<style scoped>
.history-pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 12px;
  padding: 8px 4px;
}
.size-select {
  max-width: 110px;
}
.range {
  white-space: nowrap;
}
</style>
