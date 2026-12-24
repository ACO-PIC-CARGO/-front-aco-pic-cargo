<script setup lang="ts">
import { onMounted } from "vue";
import HouseCustomsTemplateCatalog from "@/components/HouseFile/HouseCustomsTemplateCatalog.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Plantillas correo a aduana";
});
</script>

<template>
  <v-container fluid>
    <HouseCustomsTemplateCatalog />
  </v-container>
</template>
