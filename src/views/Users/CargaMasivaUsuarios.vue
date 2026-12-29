<script setup lang="ts">
import { defineAsyncComponent, onMounted } from "vue";
import { useAppStore } from "@/stores/app";

const CargaMasivaUsuarios = defineAsyncComponent(() => import("@/components/Users/CargaMasivaUsuarios.vue"));
const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "CARGA MASIVA DE USUARIOS";
});
</script>

<template>
  <v-container fluid>
    <CargaMasivaUsuarios />
  </v-container>
</template>
