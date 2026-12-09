<script setup lang="ts">
import { computed } from "vue";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { chargeChoices } from "./aduanaQuoteCharge";

const choice = defineModel<string | null>({ required: true });

const store = useAduanaQuoteStore();
const choices = computed(() => chargeChoices(store.setup.multipliers, store.header.shipment_id, choice.value));
</script>

<template>
  <v-select
    v-model="choice"
    :items="choices"
    density="compact"
  />
</template>
