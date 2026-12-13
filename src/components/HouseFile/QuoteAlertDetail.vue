<script setup lang="ts">
import { abrirArchivo } from "@/composables/useVisorArchivo";
import type { AlertDetail } from "./houseQuoteAlerts";

// Lo que se llenó en el Pricing / instructivo para una alerta, para verlo sin abrir la cotización.
defineProps<{ items?: AlertDetail[] }>();
</script>

<template>
  <ul
    v-if="items?.length"
    class="alert-detail"
  >
    <li
      v-for="(item, index) in items"
      :key="index"
      class="alert-detail__item"
    >
      <span class="alert-detail__label">{{ item.label }}:</span>
      <v-btn
        v-if="item.archivo?.ruta"
        size="x-small"
        variant="text"
        color="blue-darken-3"
        prepend-icon="mdi-eye-outline"
        class="alert-detail__file"
        @click="abrirArchivo(item.archivo.ruta, item.archivo.name)"
      >
        {{ item.valor }}
      </v-btn>
      <span
        v-else
        class="alert-detail__value"
      >{{ item.valor }}</span>
    </li>
  </ul>
</template>

<style scoped>
.alert-detail {
  display: grid;
  gap: 2px;
  list-style: none;
  margin: 6px 0 0;
  padding: 0;
}

.alert-detail__item {
  color: #3d2f2f;
  font-size: 0.85rem;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.alert-detail__label {
  font-weight: 600;
  margin-right: 4px;
}

.alert-detail__value {
  font-weight: 700;
}

.alert-detail__file {
  font-weight: 700;
  height: auto !important;
  padding: 0 4px !important;
  text-transform: none;
  white-space: normal;
}
</style>
