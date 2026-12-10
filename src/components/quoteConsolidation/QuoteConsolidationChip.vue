<script setup lang="ts">
import { computed } from "vue";
import { usePermissions } from "@/composables/usePermissions";
import type { QuotePair, QuoteSide } from "./quoteConsolidationApi";
import { otherQuoteOf } from "./useQuoteConsolidation";

const props = defineProps<{ side: QuoteSide; pair: QuotePair; compact?: boolean }>();
const { canOpen } = usePermissions();

const other = computed(() => otherQuoteOf(props.side, props.pair));
const link = computed(() => (canOpen(other.value.list) ? other.value.to : undefined));
const fullLabel = computed(() => `Unificada con ${other.value.team} ${other.value.code}`);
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
