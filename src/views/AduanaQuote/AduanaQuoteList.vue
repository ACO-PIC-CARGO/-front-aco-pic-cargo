<script setup lang="ts">
import { onMounted } from "vue";
import AduanaQuoteList from "@/components/folderAduanaQuote/AduanaQuoteList.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Cotizaciones de aduana";
});
</script>

<template>
  <v-container fluid>
    <AduanaQuoteList />
  </v-container>
</template>
