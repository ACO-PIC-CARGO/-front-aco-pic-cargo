<script setup lang="ts">
import { onMounted } from "vue";
import AduanaServiceCatalog from "@/components/Configuracion/Aduanas/AduanaServiceCatalog.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Servicios de aduana";
});
</script>

<template>
  <v-container fluid>
    <AduanaServiceCatalog />
  </v-container>
</template>
