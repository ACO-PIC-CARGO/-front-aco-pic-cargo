<script setup lang="ts">
import { onMounted } from "vue";
import CustomsServiceCatalog from "@/components/Configuracion/Aduanas/CustomsServiceCatalog.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Servicios de aduana";
});
</script>

<template>
  <v-container fluid>
    <CustomsServiceCatalog />
  </v-container>
</template>
