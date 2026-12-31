<script setup lang="ts">
import { cargas, usd } from "./pricingInstructivos";
import type { SalidaGroup } from "./pricingInstructivos";

defineProps<{ groups: SalidaGroup[]; loading: boolean }>();
const selected = defineModel<string | null>({ required: true });

const color = (key: string, index: number) => {
  if (key === "SIN_FECHA") return "#e65100";
  if (key === "OTROS") return "#546e7a";
  return index === 1 ? "#2e7d32" : "#1565c0";
};
const toggle = (key: string) => {
  selected.value = selected.value === key ? null : key;
};
</script>

<template>
  <section class="salida-mes">
    <div class="salida-mes__header">
      <v-icon color="primary">
        mdi-calendar-month-outline
      </v-icon>
      <h3 class="salida-mes__heading">
        Ganancia por mes de salida
      </h3>
      <span class="text-body-medium text-medium-emphasis">Operativo + Tráfico, según la fecha ETD · USD</span>
    </div>
    <div class="salida-mes__cards">
      <button
        v-for="(group, index) in groups"
        :key="group.key"
        type="button"
        class="salida-mes__card"
        :class="{ 'salida-mes__card--selected': selected === group.key }"
        :style="{ '--salida-color': color(group.key, index) }"
        :aria-pressed="selected === group.key"
        :disabled="loading"
        @click="toggle(group.key)"
      >
        <v-icon
          size="28"
          class="salida-mes__icon"
        >
          {{ group.key === "SIN_FECHA" ? "mdi-calendar-question-outline" : "mdi-calendar-blank-outline" }}
        </v-icon>
        <span class="salida-mes__text">
          <span class="salida-mes__title">{{ group.title }}</span>
          <span v-if="loading">Cargando...</span>
          <template v-else>
            <span class="salida-mes__amount">{{ usd(group.ganancia) }}</span>
            <span>{{ cargas(group.rows.length) }}</span>
          </template>
        </span>
        <v-icon>{{ selected === group.key ? "mdi-close" : "mdi-chevron-right" }}</v-icon>
      </button>
    </div>
  </section>
</template>

<style scoped>
.salida-mes {
  margin: 4px 16px 16px;
}

.salida-mes__header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.salida-mes__heading {
  font-size: 16px;
  font-weight: 700;
  text-transform: uppercase;
}

.salida-mes__cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 12px;
}

.salida-mes__card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border: 1px solid rgba(var(--v-border-color), 0.2);
  border-radius: 12px;
  background: rgb(var(--v-theme-surface));
  font-size: 13px;
  text-align: start;
  cursor: pointer;
}

.salida-mes__card:disabled {
  cursor: progress;
}

.salida-mes__card:hover:not(:disabled),
.salida-mes__card--selected {
  border-color: var(--salida-color);
}

.salida-mes__card--selected {
  background: color-mix(in srgb, var(--salida-color) 8%, transparent);
  box-shadow: 0 0 0 1px var(--salida-color);
}

.salida-mes__card:focus-visible {
  outline: 2px solid var(--salida-color);
  outline-offset: 2px;
}

.salida-mes__icon,
.salida-mes__title {
  color: var(--salida-color);
}

.salida-mes__text {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.salida-mes__title {
  font-weight: 700;
  text-transform: uppercase;
}

.salida-mes__amount {
  font-size: 20px;
  font-weight: 700;
}
</style>
