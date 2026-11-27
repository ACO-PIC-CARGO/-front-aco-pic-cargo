<script setup lang="ts">
import { onMounted } from "vue";
import CustomsPredefinedCostCatalog from "@/components/Configuracion/Aduanas/CustomsPredefinedCostCatalog.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Costos predefinidos de aduana";
});
</script>

<template>
  <v-container fluid>
    <CustomsPredefinedCostCatalog />
  </v-container>
</template>
