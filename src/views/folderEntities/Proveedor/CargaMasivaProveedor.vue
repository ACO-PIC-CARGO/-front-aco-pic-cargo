<script setup lang="ts">
import { defineAsyncComponent, onMounted } from "vue";
import { useAppStore } from "@/stores/app";

const CargaMasivaEntidades = defineAsyncComponent(() => import("@/components/folderEntities/CargaMasivaEntidades.vue"));
const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "CARGA MASIVA DE PROVEEDORES";
});
</script>

<template>
  <v-container fluid>
    <CargaMasivaEntidades tipo="proveedor" />
  </v-container>
</template>
