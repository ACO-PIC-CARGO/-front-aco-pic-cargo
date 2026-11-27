<script setup lang="ts">
import { onMounted } from "vue";
import CustomsRegimeCatalog from "@/components/Configuracion/Aduanas/CustomsRegimeCatalog.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Regímenes aduaneros";
});
</script>

<template>
  <v-container fluid>
    <CustomsRegimeCatalog />
  </v-container>
</template>
