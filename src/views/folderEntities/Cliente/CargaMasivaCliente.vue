<script setup lang="ts">
import { defineAsyncComponent, onMounted } from "vue";
import { useAppStore } from "@/stores/app";

const CargaMasivaEntidades = defineAsyncComponent(() => import("@/components/folderEntities/CargaMasivaEntidades.vue"));
const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "CARGA MASIVA DE CLIENTES";
});
</script>

<template>
  <v-container fluid>
    <CargaMasivaEntidades tipo="cliente" />
  </v-container>
</template>
