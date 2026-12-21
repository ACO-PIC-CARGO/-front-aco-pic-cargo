<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { useRouter } from "vue-router";
import Swal from "sweetalert2";
import { usePermissions } from "@/composables/usePermissions";
import type { Id } from "@/types/aduanaQuote";
import { LOSES_WORK, MOVES_ON } from "@/utils/pricingSwal";
import { hasFailed, notifySuccess, rowsOf } from "@/utils/request";
import { listConsolidationCandidates, type ConsolidationCandidate, type QuotePair, type QuoteSide } from "./quoteConsolidationApi";
import { consolidationActions, isDraftCandidate, otherQuoteOf, useQuoteConsolidation } from "./useQuoteConsolidation";

const props = defineProps<{ side: QuoteSide; quoteId: Id; sent: boolean; canChange: boolean }>();
/** `preview` asks the screen to open Pricing's preview flow of the unified quote. */
const emit = defineEmits<{ changed: [pair: QuotePair | null]; preview: [] }>();

const OTHER_TEAM = { pricing: "Aduanas", aduana: "Pricing" } as const;
const NOT_READY_STEPS = "Elige su subtipo de aduana, carga sus costos y marca una opción con «Usar». Después podrás unificarla.";

const { pair, load, consolidate, undo } = useQuoteConsolidation(props.side, () => props.quoteId);
const { canOpen } = usePermissions();
const router = useRouter();
const ready = shallowRef(false);
const candidates = shallowRef<ConsolidationCandidate[]>([]);
const chosenId = shallowRef<Id | null>(null);
const loadingCandidates = shallowRef(false);
const consolidating = shallowRef(false);
const notice = shallowRef<{ type: "info" | "warning" | "error"; text: string } | null>(null);

const actions = computed(() => consolidationActions(pair.value, { sent: props.sent, canChange: props.canChange }));
const other = computed(() => (pair.value ? otherQuoteOf(props.side, pair.value) : null));
const otherLink = computed(() => (other.value && canOpen(other.value.list) ? other.value.to : undefined));
const whyNot = computed(() => {
  if (pair.value || actions.value.canConsolidate) return "";
  return props.sent
    ? "Esta cotización ya se envió a Operaciones o Tráfico, así que ya no se puede unificar."
    : `Esta cotización no está unificada con ninguna de ${OTHER_TEAM[props.side]}.`;
});
const candidateProps = (candidate: ConsolidationCandidate) => ({
  subtitle: [
    candidate.created_on,
    candidate.status,
    isDraftCandidate(candidate) ? "Borrador" : "",
    props.side === "pricing" && candidate.aduana_ready === false ? "Sin costos" : "",
  ]
    .filter(Boolean)
    .join(" · "),
});

async function loadCandidates() {
  loadingCandidates.value = true;
  const answer = await listConsolidationCandidates(props.side, props.quoteId);
  loadingCandidates.value = false;
  candidates.value = rowsOf(answer);
  chosenId.value = null;
  notice.value = candidates.value.length ? null : { type: hasFailed(answer) ? "error" : "info", text: answer.mensaje };
}

/** An Aduanas quote without costs is not unified: from Pricing the notice can open it in a new tab. */
async function explainNotReady(candidate: ConsolidationCandidate) {
  if (props.side === "aduana") {
    await Swal.fire({
      icon: "warning",
      title: "Esta cotización de Aduanas aún no tiene costos",
      text: NOT_READY_STEPS,
      showCancelButton: false,
      confirmButtonText: "Entendido",
      ...MOVES_ON,
    });
    return;
  }
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    title: `La cotización de Aduanas ${candidate.code} aún no tiene costos`,
    text: NOT_READY_STEPS,
    showCancelButton: true,
    confirmButtonText: "Ver cotización de Aduanas",
    cancelButtonText: "Cerrar",
    ...MOVES_ON,
  });
  if (isConfirmed) window.open(router.resolve({ name: "aduanaQuoteView", params: { quoteId: candidate.id } }).href, "_blank", "noopener");
}

async function consolidateChosen() {
  if (chosenId.value === null) return;
  const chosen = candidates.value.find((candidate) => String(candidate.id) === String(chosenId.value));
  if (chosen?.aduana_ready === false) return explainNotReady(chosen);
  consolidating.value = true;
  const outcome = await consolidate(chosenId.value);
  consolidating.value = false;
  if (outcome.ok) {
    await offerPreview(outcome.message);
    return;
  }
  void loadCandidates().then(() => (notice.value = { type: "warning", text: outcome.message }));
}

async function offerPreview(unified: string) {
  const { isConfirmed } = await Swal.fire({
    icon: "success",
    title: unified,
    text: "¿Quieres ver la preview de la cotización unificada?",
    showCancelButton: true,
    confirmButtonText: "Ver preview",
    cancelButtonText: "Ahora no",
    ...MOVES_ON,
  });
  if (isConfirmed) emit("preview");
}

async function confirmUndo() {
  if (!pair.value) return;
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    title: "¿Deshacer la unificación?",
    text: "La cotización de Pricing volverá a mostrar sus propios costos e impuestos de aduana.",
    showCancelButton: true,
    confirmButtonText: "Sí, deshacer",
    cancelButtonText: "No, cancelar",
    ...LOSES_WORK,
  });
  if (!isConfirmed) return;
  const outcome = await undo();
  if (outcome.ok) {
    notifySuccess(outcome.message);
    return;
  }
  Swal.fire({ icon: "warning", title: "No pudimos deshacer la unificación", text: outcome.message });
  void load();
}

watch(pair, (current) => emit("changed", current));
watch(
  () => ready.value && actions.value.canConsolidate,
  (offered) => {
    if (offered) void loadCandidates();
  },
);
watch(
  () => props.quoteId,
  async () => {
    await load();
    ready.value = true;
  },
  { immediate: true },
);
</script>

<template>
  <v-container
    v-if="ready"
    fluid
  >
    <template v-if="pair && other">
      <div class="d-flex align-center flex-wrap ga-2">
        <v-icon
          icon="mdi-link-variant"
          color="indigo"
        />
        <span class="text-title-medium">
          Unificada con la cotización de {{ other.team }} <strong>{{ other.code }}</strong>
        </span>
      </div>
      <div class="d-flex align-center flex-wrap ga-2 mt-3">
        <v-btn
          color="#3363A2"
          prepend-icon="mdi-eye"
          @click="emit('preview')"
        >
          PREVIEW COTIZACIÓN
        </v-btn>
        <v-btn
          v-if="otherLink"
          class="text-none"
          variant="text"
          color="indigo"
          prepend-icon="mdi-open-in-new"
          :to="otherLink"
          target="_blank"
        >
          Ver cotización {{ other.code }}
        </v-btn>
        <v-btn
          v-if="actions.canUndo"
          class="text-none"
          variant="text"
          color="error"
          prepend-icon="mdi-link-variant-off"
          @click="confirmUndo"
        >
          Deshacer unificación
        </v-btn>
      </div>
    </template>

    <template v-else-if="actions.canConsolidate">
      <p class="mb-2">
        Unificar con una cotización de {{ OTHER_TEAM[side] }}
      </p>
      <p class="text-medium-emphasis text-body-small mb-3">
        Elige una del mismo cliente, sentido y tipo de embarque. Solo puede unificarse con una.
      </p>
      <div
        v-if="candidates.length || loadingCandidates"
        class="d-flex align-center flex-wrap ga-3"
      >
        <v-select
          v-model="chosenId"
          class="candidate-select"
          density="compact"
          variant="outlined"
          :label="`Cotización de ${OTHER_TEAM[side]}`"
          :items="candidates"
          item-title="code"
          item-value="id"
          :item-props="candidateProps"
          :loading="loadingCandidates"
          :readonly="false"
          hide-details
          clearable
        />
        <v-btn
          color="success"
          :loading="consolidating"
          :disabled="chosenId === null"
          @click="consolidateChosen"
        >
          Unificar
        </v-btn>
      </div>
      <v-alert
        v-if="notice"
        :type="notice.type"
        variant="tonal"
        density="compact"
        class="mt-3"
      >
        {{ notice.text }}
      </v-alert>
    </template>

    <p
      v-else
      class="text-medium-emphasis"
    >
      {{ whyNot }}
    </p>
  </v-container>
</template>

<style scoped>
.candidate-select {
  max-width: 320px;
}
</style>
