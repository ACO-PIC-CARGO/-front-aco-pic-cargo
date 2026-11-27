<script setup lang="ts">
import { onMounted } from "vue";
import AduanaPredefinedCostCatalog from "@/components/Configuracion/Aduanas/AduanaPredefinedCostCatalog.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Costos predefinidos de aduana";
});
</script>

<template>
  <v-container fluid>
    <AduanaPredefinedCostCatalog />
  </v-container>
</template>
