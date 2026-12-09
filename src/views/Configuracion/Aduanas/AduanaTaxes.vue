<script setup lang="ts">
import { onMounted } from "vue";
import AduanaTaxCatalog from "@/components/Configuracion/Aduanas/AduanaTaxCatalog.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Impuestos de aduana";
});
</script>

<template>
  <v-container fluid>
    <AduanaTaxCatalog />
  </v-container>
</template>
