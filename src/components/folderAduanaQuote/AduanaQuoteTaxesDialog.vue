<script setup lang="ts">
import { computed } from "vue";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { QuoteLine, QuoteTax } from "@/types/aduanaQuote";
import AduanaQuoteTaxTable from "./AduanaQuoteTaxTable.vue";
import { lineTotals } from "./aduanaQuoteLines";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{ line: QuoteLine | null }>();
const emit = defineEmits<{ change: [taxes: QuoteTax[]] }>();

const store = useAduanaQuoteStore();
const components = computed(() => ({ LINE_AMOUNT: props.line ? lineTotals(props.line, store.context).sale_total : 0 }));
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="900"
  >
    <v-card v-if="line">
      <v-card-title class="text-wrap">
        Impuestos de «{{ line.concept }}»
      </v-card-title>
      <v-card-text>
        <AduanaQuoteTaxTable
          :model-value="line.taxes"
          scope="CONCEPT"
          :components="components"
          @update:model-value="emit('change', $event)"
        />
      </v-card-text>
      <v-card-actions class="d-flex justify-end">
        <v-btn
          color="success"
          @click="open = false"
        >
          Aceptar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
