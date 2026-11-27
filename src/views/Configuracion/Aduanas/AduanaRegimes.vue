<script setup lang="ts">
import { onMounted } from "vue";
import AduanaRegimeCatalog from "@/components/Configuracion/Aduanas/AduanaRegimeCatalog.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Regímenes aduaneros";
});
</script>

<template>
  <v-container fluid>
    <AduanaRegimeCatalog />
  </v-container>
</template>
