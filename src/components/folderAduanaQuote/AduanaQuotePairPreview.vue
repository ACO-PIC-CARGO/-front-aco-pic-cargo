<script setup lang="ts">
import QuotePairPreview from "@/components/quoteConsolidation/QuotePairPreview.vue";
import type { Id } from "@/types/aduanaQuote";

const open = defineModel<boolean>({ required: true });
const { pricingQuoteId } = defineProps<{ pricingQuoteId: Id }>();
</script>

<template>
  <v-dialog
    v-model="open"
    scrollable
    persistent
    max-width="80%"
    transition="dialog-transition"
  >
    <v-card>
      <v-card-title class="bg-indigo text-white my-0 py-0 d-flex align-center flex-wrap">
        PREVISUALIZACIÓN DE LA COTIZACIÓN - NO TIENE NINGÚN VALOR COMERCIAL
        <v-spacer />
        <v-btn
          variant="text"
          icon
          color="white"
          aria-label="Cerrar la previsualización"
          @click="open = false"
        >
          <v-icon>mdi-close</v-icon>
        </v-btn>
      </v-card-title>
      <v-card-text>
        <QuotePairPreview
          v-if="open"
          :pricing-quote-id="pricingQuoteId"
        />
      </v-card-text>
    </v-card>
  </v-dialog>
</template>
