<script setup lang="ts">
import { computed } from "vue";
import Swal from "sweetalert2";
import { useAppStore } from "@/stores/app";
import type { Pais } from "@/types/catalogos";
import { notifySuccess } from "@/utils/request";
import TelefonoPrefijo from "./TelefonoPrefijo.vue";
import { digitosPrefijo, separarTelefono } from "./telefonoPais";

// A saved phone shown read-only: the country-code box (flag + "+86") and the local number.
// Older numbers saved as bare digits are read with the entity's country (`paisEntidad`).
// `copiable` adds a button that copies the full number with its country code ("+8615516916259").
const props = defineProps<{ telefono?: string; paisEntidad?: number | string | null; copiable?: boolean }>();

const appStore = useAppStore();
const partes = computed(() => {
  const paises = appStore.itemsPais as Pais[];
  return separarTelefono(props.telefono, paises, paises.find((pais) => pais.id == props.paisEntidad));
});
const completo = computed(() => {
  const codigo = digitosPrefijo(partes.value.pais?.phoneprefix);
  return `${codigo ? `+${codigo}` : ""}${partes.value.local}`;
});

async function copiar() {
  try {
    await navigator.clipboard.writeText(completo.value);
    notifySuccess(`Número copiado: ${completo.value}`);
  } catch {
    Swal.fire({ icon: "warning", text: "No se pudo copiar. Selecciona el número y cópialo manualmente." });
  }
}
</script>

<template>
  <span
    v-if="partes.local"
    class="tel-vista"
  >
    <TelefonoPrefijo :pais="partes.pais" />
    <span>{{ partes.local }}</span>
    <v-tooltip
      v-if="copiable"
      text="Copiar número con código de país"
      location="top"
    >
      <template #activator="{ props: tip }">
        <v-btn
          v-bind="tip"
          class="tel-vista__copiar"
          icon="mdi-content-copy"
          variant="text"
          size="x-small"
          density="comfortable"
          :aria-label="`Copiar número ${completo}`"
          @click.stop="copiar"
        />
      </template>
    </v-tooltip>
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
.tel-vista__copiar {
  color: rgb(var(--v-theme-primary));
}
</style>
