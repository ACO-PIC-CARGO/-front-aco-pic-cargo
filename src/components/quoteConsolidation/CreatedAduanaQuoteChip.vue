<script setup lang="ts">
import { onMounted, shallowRef } from "vue";
import LinkedQuoteChip from "@/components/comun/LinkedQuoteChip.vue";
import { usePermissions } from "@/composables/usePermissions";
import type { Id } from "@/types/aduanaQuote";
import { rowsOf } from "@/utils/request";
import { getCreatedAduanaQuote, type CreatedAduanaQuote } from "./quoteConsolidationApi";

/** The Aduanas quote this Pricing quote created; nothing is shown when it created none. */
const { quoteId } = defineProps<{ quoteId: Id }>();
const { canOpen } = usePermissions();
const created = shallowRef<CreatedAduanaQuote | null>(null);

onMounted(async () => {
  created.value = rowsOf(await getCreatedAduanaQuote(quoteId))[0] ?? null;
});
</script>

<template>
  <div
    v-if="created"
    class="px-4 py-2"
  >
    <LinkedQuoteChip
      :label="`Creó la cotización de Aduanas ${created.code}`"
      :to="canOpen('aduanaQuoteList') ? { name: 'aduanaQuoteView', params: { quoteId: created.id } } : undefined"
    />
  </div>
</template>
