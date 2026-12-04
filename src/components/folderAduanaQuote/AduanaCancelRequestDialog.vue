<script setup lang="ts">
import { computed, ref, watch } from "vue";
import ReasonDialog from "@/components/folderPricing/ReasonDialog.vue";
import type { Id } from "@/types/aduanaQuote";
import { notifySuccess } from "@/utils/request";
import { cancelAduanaPricingRequest } from "./aduanaQuoteFlowApi";

const props = defineProps<{ quoteId: Id | null }>();
const emit = defineEmits<{ cancelled: []; close: [] }>();

const sending = ref(false);
const reason = ref("");
const error = ref<string | null>(null);

const open = computed(() => props.quoteId !== null);
const canSend = computed(() => reason.value.trim() !== "");

async function send() {
  if (props.quoteId === null || sending.value) return;
  sending.value = true;
  error.value = null;
  const answer = await cancelAduanaPricingRequest(props.quoteId, reason.value.trim());
  sending.value = false;
  if (!answer.estadoflag) {
    error.value = answer.mensaje;
    return;
  }
  notifySuccess(answer.mensaje || "Anulamos la solicitud a pricing.");
  emit("cancelled");
}

watch(open, (isOpen) => {
  if (!isOpen) return;
  reason.value = "";
  error.value = null;
});
</script>

<template>
  <ReasonDialog
    v-model="reason"
    :open="open"
    title="Anular solicitud a pricing"
    placeholder="Cuéntale a tu equipo por qué anulas la solicitud"
    confirm-text="Anular solicitud"
    :can-confirm="canSend"
    :sending="sending"
    :error="error"
    @confirm="send"
    @close="emit('close')"
  />
</template>
