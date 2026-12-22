<script setup lang="ts">
import QuoteConsolidationControl from "@/components/quoteConsolidation/QuoteConsolidationControl.vue";
import type { QuotePair } from "@/components/quoteConsolidation/quoteConsolidationApi";
import type { Id } from "@/types/aduanaQuote";

const open = defineModel<boolean>({ required: true });
const { quoteId, edition } = defineProps<{
  quoteId: Id;
  edition?: InstanceType<typeof QuoteConsolidationControl>["$props"]["edition"];
}>();
const emit = defineEmits<{ changed: [pair: QuotePair | null]; preview: [] }>();
</script>

<template>
  <v-dialog
    v-model="open"
    persistent
    max-width="640"
  >
    <v-card>
      <v-card-title class="d-flex align-center flex-wrap">
        Unificar Cotización
        <v-spacer />
        <v-btn
          variant="text"
          icon
          aria-label="Cerrar"
          @click="open = false"
        >
          <v-icon>mdi-close</v-icon>
        </v-btn>
      </v-card-title>
      <v-card-text class="px-2 pt-0">
        <QuoteConsolidationControl
          side="aduana"
          :quote-id="quoteId"
          :sent="false"
          can-change
          :edition="edition"
          opens-preview
          @changed="(pair) => emit('changed', pair)"
          @preview="emit('preview')"
        />
      </v-card-text>
    </v-card>
  </v-dialog>
</template>
