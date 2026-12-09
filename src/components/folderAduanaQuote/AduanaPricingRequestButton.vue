<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { newNoteToSend } from "@/components/folderPricing/InternalCommunication/newNote";
import { alreadyRequestedTooltip, isAlreadyRequested } from "@/components/folderPricing/PricingRequest/pricingRequestState";
import type { Id } from "@/types/aduanaQuote";
import { hasFailed, notifySuccess } from "@/utils/request";
import AduanaPricingRequestDialog from "./AduanaPricingRequestDialog.vue";
import { getAduanaPricingRequestInfo, requestAduanaPricing, type AduanaPricingRequestInfo } from "./aduanaQuoteFlowApi";
import { aduanaThreadChanged } from "./useAduanaThread";

const props = withDefaults(defineProps<{ quoteId: Id; activator?: "icon" | "text"; blocked?: boolean; requestedAt?: string | null }>(), {
  activator: "icon",
  requestedAt: null,
});

const emit = defineEmits<{ requested: [note: string | null] }>();

const NOT_FOUND = "No encontramos esta cotización. Recarga la lista e inténtalo de nuevo.";

const dialog = ref(false);
const loading = ref(false);
const sending = ref(false);
const info = ref<AduanaPricingRequestInfo | null>(null);
const loadError = ref<string | null>(null);
const sendError = ref<string | null>(null);
const note = ref("");
const alreadyRequested = ref(false);
const alreadyRequestedReason = ref<string | null>(null);

/** In the bar there is no list row to say whether it was requested, so it asks. */
async function loadAlreadyRequested() {
  alreadyRequested.value = false;
  alreadyRequestedReason.value = null;
  if (props.activator !== "text") return;
  const quoteId = props.quoteId;
  const answer = await getAduanaPricingRequestInfo(quoteId);
  const current = answer.estadoflag ? answer.data[0] : null;
  if (quoteId === props.quoteId && current && isAlreadyRequested(current)) {
    alreadyRequested.value = true;
    alreadyRequestedReason.value = current.blocked_reason;
  }
}

onMounted(loadAlreadyRequested);
watch(() => props.quoteId, loadAlreadyRequested);

async function open() {
  dialog.value = true;
  info.value = null;
  loadError.value = null;
  sendError.value = null;
  note.value = "";
  loading.value = true;
  const answer = await getAduanaPricingRequestInfo(props.quoteId);
  loading.value = false;
  if (answer.estadoflag && answer.data[0]) info.value = answer.data[0];
  else loadError.value = hasFailed(answer) ? answer.mensaje : NOT_FOUND;
}

async function send() {
  sending.value = true;
  sendError.value = null;
  const sentNote = newNoteToSend(note.value);
  const answer = await requestAduanaPricing(props.quoteId, sentNote);
  sending.value = false;
  if (!answer.estadoflag) {
    sendError.value = answer.mensaje;
    return;
  }
  dialog.value = false;
  alreadyRequested.value = true;
  alreadyRequestedReason.value = null;
  emit("requested", sentNote);
  if (sentNote) aduanaThreadChanged();
  notifySuccess(answer.mensaje || "Enviamos la solicitud a pricing.");
}
</script>

<template>
  <v-tooltip
    v-if="alreadyRequested || blocked"
    location="top"
  >
    <template #activator="{ props: tooltip }">
      <span v-bind="tooltip">
        <v-btn
          v-if="activator === 'text'"
          variant="elevated"
          class="mx-1"
          disabled
        >
          <v-icon
            class="mx-1"
            size="small"
          >
            mdi-account-check
          </v-icon>
          YA FUE SOLICITADO
        </v-btn>
        <v-btn
          v-else
          variant="text"
          icon
          size="x-small"
          disabled
          aria-label="Ya fue solicitado"
        >
          <v-icon size="small">
            mdi-account-check
          </v-icon>
        </v-btn>
      </span>
    </template>
    <span>{{ alreadyRequestedTooltip(alreadyRequestedReason, requestedAt) }}</span>
  </v-tooltip>
  <v-btn
    v-else-if="activator === 'text'"
    variant="elevated"
    class="mx-1"
    color="light-blue-darken-3"
    @click="open"
  >
    <v-icon
      class="mx-1"
      size="small"
    >
      mdi-account-arrow-right
    </v-icon>
    SOLICITAR A PRICING
  </v-btn>
  <v-tooltip
    v-else
    location="top"
  >
    <template #activator="{ props: tooltip }">
      <v-btn
        v-bind="tooltip"
        variant="text"
        icon
        size="x-small"
        aria-label="Solicitar a pricing"
        @click="open"
      >
        <v-icon
          color="#1A237E"
          size="small"
        >
          mdi-account-arrow-right
        </v-icon>
      </v-btn>
    </template>
    <span>Solicitar a pricing</span>
  </v-tooltip>

  <AduanaPricingRequestDialog
    v-model:open="dialog"
    v-model:note="note"
    :quote-id="quoteId"
    :info="info"
    :loading="loading"
    :sending="sending"
    :notice="loadError ?? info?.blocked_reason ?? null"
    :error="sendError"
    @send="send"
  />
</template>
