<script setup lang="ts">
import { computed } from "vue";
import { usePermissions } from "@/composables/usePermissions";
import type { QuotePair, QuoteSide } from "./quoteConsolidationApi";

const props = defineProps<{ side: QuoteSide; pair: QuotePair }>();
const { canOpen } = usePermissions();

const other = computed(() =>
  props.side === "pricing"
    ? {
        label: `Consolidada con Aduanas ${props.pair.aduana_code}`,
        list: "aduanaQuoteList",
        to: { name: "aduanaQuoteView", params: { quoteId: props.pair.aduana_quote_id } },
      }
    : {
        label: `Consolidada con Pricing ${props.pair.pricing_code}`,
        list: "lstQuote",
        to: { name: "verQuote", params: { id: props.pair.pricing_quote_id } },
      },
);
const link = computed(() => (canOpen(other.value.list) ? other.value.to : undefined));
</script>

<template>
  <v-chip
    size="small"
    color="indigo"
    variant="tonal"
    prepend-icon="mdi-link-variant"
    :to="link"
    :target="link ? '_blank' : undefined"
  >
    {{ other.label }}
  </v-chip>
</template>
