<script setup lang="ts">
import { computed, ref, watch } from "vue";
import ReasonDialog from "@/components/folderPricing/ReasonDialog.vue";
import { needsStatusChoice } from "@/components/folderPricing/QuoteReturn/needsStatusChoice";
import type { Id } from "@/types/aduanaQuote";
import { hasFailed, notifySuccess, rowsOf } from "@/utils/request";
import { listAduanaReturnStatuses, returnAduanaQuoteToSales, type AduanaReturnStatus } from "./aduanaQuoteFlowApi";
import { returnPayload, returnReady } from "./aduanaQuoteFlow";

const props = defineProps<{ quoteId: Id | null }>();
const emit = defineEmits<{ returned: []; close: [] }>();

const NO_STATUS = "Primero marca un estado con «Notificar a Ventas para Corrección» en Ficheros › Estados de cotizaciones.";

const loading = ref(false);
const sending = ref(false);
const statuses = ref<AduanaReturnStatus[]>([]);
const statusId = ref<number | null>(null);
const reason = ref("");
const error = ref<string | null>(null);

const open = computed(() => props.quoteId !== null);
const showsStatusSelect = computed(() => needsStatusChoice(statuses.value));
const canSend = computed(() => !loading.value && returnReady(statuses.value, statusId.value, reason.value));

let loadToken = 0;

async function load() {
  const token = ++loadToken;
  statuses.value = [];
  statusId.value = null;
  reason.value = "";
  error.value = null;
  loading.value = true;
  const answer = await listAduanaReturnStatuses();
  if (token !== loadToken) return;
  loading.value = false;
  statuses.value = rowsOf(answer);
  if (hasFailed(answer)) error.value = answer.mensaje;
  else if (!statuses.value.length) error.value = NO_STATUS;
}

async function send() {
  if (props.quoteId === null || sending.value) return;
  sending.value = true;
  error.value = null;
  const answer = await returnAduanaQuoteToSales(props.quoteId, returnPayload(statuses.value, statusId.value, reason.value));
  sending.value = false;
  if (!answer.estadoflag) {
    error.value = answer.mensaje;
    return;
  }
  notifySuccess(answer.mensaje || "Devolvimos la cotización a Ventas.");
  emit("returned");
}

watch(open, (isOpen) => {
  if (isOpen) void load();
});
</script>

<template>
  <ReasonDialog
    v-model="reason"
    :open="open"
    title="No se puede procesar"
    placeholder="Cuéntale a Ventas qué debe corregir"
    confirm-text="Devolver a Ventas"
    :can-confirm="canSend"
    :sending="sending"
    :error="error"
    :show-reason="!loading && statuses.length > 0"
    @confirm="send"
    @close="emit('close')"
  >
    <p v-if="loading">
      Cargando los estados de devolución…
    </p>
    <v-select
      v-else-if="showsStatusSelect"
      v-model="statusId"
      :items="statuses"
      item-title="name"
      item-value="id"
      label="Estado"
      variant="outlined"
      density="comfortable"
    />
  </ReasonDialog>
</template>
