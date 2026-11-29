<script setup lang="ts">
import AduanaQuoteForm from "@/components/folderAduanaQuote/AduanaQuoteForm.vue";

defineProps<{ quoteId?: string }>();
</script>

<template>
  <AduanaQuoteForm
    :key="$route.fullPath"
    :quote-id="quoteId"
  />
</template>
