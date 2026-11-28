<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import QuoteUpdateRequestDialog from "./QuoteUpdateRequestDialog.vue";
import { QUOTE_EXPIRY_MARGIN_DAYS } from "./stepValidation";
import { useQuoteUpdateRequestStore } from "@/stores/quoteUpdateRequest";
import type { QuoteUpdateHouseState } from "@/types/quoteUpdateRequest";

// "Solicitar Actualización a Pricing": shown while the house's rate is expired or expires within 5 days.
const props = defineProps<{ houseId: number }>();

const store = useQuoteUpdateRequestStore();
const state = ref<QuoteUpdateHouseState | null>(null);
const dialog = ref(false);

const expiring = computed(
  () => state.value?.dias_para_vencer !== null && state.value?.dias_para_vencer !== undefined && state.value.dias_para_vencer <= QUOTE_EXPIRY_MARGIN_DAYS,
);

async function load() {
  state.value = (await store.houseState(props.houseId)).state;
}

onMounted(load);
</script>

<template>
  <template v-if="state">
    <v-chip
      v-if="state.id_request"
      color="primary"
      variant="tonal"
      prepend-icon="mdi-clock-outline"
      label
    >
      Actualización solicitada · {{ state.codigo_request }}
    </v-chip>
    <template v-else-if="expiring">
      <v-tooltip
        :disabled="state.puede_solicitar"
        :text="state.motivo ?? ''"
        location="bottom"
        max-width="320"
      >
        <template #activator="{ props: tooltip }">
          <span v-bind="tooltip">
            <v-btn
              color="primary"
              variant="outlined"
              prepend-icon="mdi-open-in-new"
              class="text-none"
              :disabled="!state.puede_solicitar"
              @click="dialog = true"
            >
              Solicitar Actualización a Pricing
            </v-btn>
          </span>
        </template>
      </v-tooltip>
      <QuoteUpdateRequestDialog
        v-model="dialog"
        :house-id="props.houseId"
        :state="state"
        @sent="load"
      />
    </template>
  </template>
</template>
