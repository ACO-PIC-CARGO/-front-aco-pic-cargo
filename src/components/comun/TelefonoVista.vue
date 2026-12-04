<script setup lang="ts">
import { computed } from "vue";
import { useAppStore } from "@/stores/app";
import type { Pais } from "@/types/catalogos";
import TelefonoPrefijo from "./TelefonoPrefijo.vue";
import { separarTelefono } from "./telefonoPais";

// A saved phone shown read-only: the country-code box (flag + "+86") and the local number.
// Older numbers saved as bare digits are read with the entity's country (`paisEntidad`).
const props = defineProps<{ telefono?: string; paisEntidad?: number | string | null }>();

const appStore = useAppStore();
const partes = computed(() => {
  const paises = appStore.itemsPais as Pais[];
  return separarTelefono(props.telefono, paises, paises.find((pais) => pais.id == props.paisEntidad));
});
</script>

<template>
  <span
    v-if="partes.local"
    class="tel-vista"
  >
    <TelefonoPrefijo :pais="partes.pais" />
    <span>{{ partes.local }}</span>
  </span>
  <span v-else>—</span>
</template>

<style scoped>
.tel-vista {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}
</style>
