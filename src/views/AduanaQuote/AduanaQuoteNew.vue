<script setup lang="ts">
import { onMounted } from "vue";
import AduanaQuoteNew from "@/components/folderAduanaQuote/AduanaQuoteNew.vue";
import { useAppStore } from "@/stores/app";

const appStore = useAppStore();

onMounted(() => {
  appStore.mainTitle = "Nueva Cotización de Aduana";
});
</script>

<template>
  <AduanaQuoteNew />
</template>
