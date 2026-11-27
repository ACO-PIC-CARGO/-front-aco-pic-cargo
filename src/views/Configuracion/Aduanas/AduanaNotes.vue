<script setup lang="ts">
import { onMounted } from "vue";
import AduanaNoteCatalog from "@/components/Configuracion/Aduanas/AduanaNoteCatalog.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Notas predefinidas de aduana";
});
</script>

<template>
  <v-container fluid>
    <AduanaNoteCatalog />
  </v-container>
</template>
