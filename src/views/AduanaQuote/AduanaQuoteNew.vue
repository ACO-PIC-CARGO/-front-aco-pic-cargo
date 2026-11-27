<script setup lang="ts">
import { onMounted } from "vue";
import AduanaQuoteNew from "@/components/folderAduanaQuote/AduanaQuoteNew.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Cotizar aduana";
});
</script>

<template>
  <v-container fluid>
    <AduanaQuoteNew />
  </v-container>
</template>
