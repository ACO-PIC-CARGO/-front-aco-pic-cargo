<script setup lang="ts">
import BottomBarsSpacer from "@/components/folderPricing/BottomBarsSpacer.vue";
import AduanaQuoteForm from "@/components/folderAduanaQuote/AduanaQuoteForm.vue";
import AduanaQuoteThreadBar from "@/components/folderAduanaQuote/AduanaQuoteThreadBar.vue";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";

defineProps<{ quoteId?: string; readonly?: boolean }>();

const store = useAduanaQuoteStore();
</script>

<template>
  <AduanaQuoteForm
    :key="$route.fullPath"
    :quote-id="quoteId"
    :readonly="readonly"
  />
  <BottomBarsSpacer />
  <AduanaQuoteThreadBar :quote-id="store.saved?.id ?? null" />
</template>
