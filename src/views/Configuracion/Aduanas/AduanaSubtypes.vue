<script setup lang="ts">
import { onMounted } from "vue";
import AduanaSubtypeCatalog from "@/components/Configuracion/Aduanas/AduanaSubtypeCatalog.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Subtipos de aduana";
});
</script>

<template>
  <v-container fluid>
    <AduanaSubtypeCatalog />
  </v-container>
</template>
