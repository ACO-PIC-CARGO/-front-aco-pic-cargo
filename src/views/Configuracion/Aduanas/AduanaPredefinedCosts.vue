<script setup lang="ts">
import { onMounted } from "vue";
import AduanaCostsByIncoterm from "@/components/Configuracion/Aduanas/AduanaCostsByIncoterm.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Costos predefinidos de aduana";
});
</script>

<template>
  <v-container fluid>
    <AduanaCostsByIncoterm />
  </v-container>
</template>
