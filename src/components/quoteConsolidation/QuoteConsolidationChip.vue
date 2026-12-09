<script setup lang="ts">
import { computed } from "vue";
import { usePermissions } from "@/composables/usePermissions";
import type { QuotePair, QuoteSide } from "./quoteConsolidationApi";

const props = defineProps<{ side: QuoteSide; pair: QuotePair; compact?: boolean }>();
const { canOpen } = usePermissions();

const other = computed(() =>
  props.side === "pricing"
    ? {
        team: "Aduanas",
        code: props.pair.aduana_code,
        list: "aduanaQuoteList",
        to: { name: "aduanaQuoteView", params: { quoteId: props.pair.aduana_quote_id } },
      }
    : {
        team: "Pricing",
        code: props.pair.pricing_code,
        list: "lstQuote",
        to: { name: "verQuote", params: { id: props.pair.pricing_quote_id } },
      },
);
const link = computed(() => (canOpen(other.value.list) ? other.value.to : undefined));
const fullLabel = computed(() => `Consolidada con ${other.value.team} ${other.value.code}`);
</script>

<template>
  <v-chip
    size="small"
    color="indigo"
    variant="tonal"
    prepend-icon="mdi-link-variant"
    :to="link"
    :target="link ? '_blank' : undefined"
    :title="fullLabel"
  >
    {{ compact ? `${other.team} ${other.code}` : fullLabel }}
  </v-chip>
</template>
