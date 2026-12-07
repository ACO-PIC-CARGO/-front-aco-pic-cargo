<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import Swal from "sweetalert2";
import type { Id } from "@/types/aduanaQuote";
import { hasFailed, notifySuccess, rowsOf } from "@/utils/request";
import QuoteConsolidationChip from "./QuoteConsolidationChip.vue";
import {
  listConsolidationCandidates,
  type ConsolidationCandidate,
  type QuotePair,
  type QuoteSide,
} from "./quoteConsolidationApi";
import { consolidationActions, isDraftCandidate, useQuoteConsolidation } from "./useQuoteConsolidation";

const props = defineProps<{ side: QuoteSide; quoteId: Id; sent: boolean; canChange: boolean }>();
const emit = defineEmits<{ changed: [pair: QuotePair | null] }>();

const OTHER_TEAM = { pricing: "Aduanas", aduana: "Pricing" } as const;

const { pair, load, consolidate, undo } = useQuoteConsolidation(props.side, () => props.quoteId);
const ready = shallowRef(false);
const dialogOpen = shallowRef(false);
const candidates = shallowRef<ConsolidationCandidate[]>([]);
const loadingCandidates = shallowRef(false);
const consolidating = shallowRef(false);
const notice = shallowRef<{ type: "info" | "warning" | "error"; text: string } | null>(null);

const actions = computed(() => consolidationActions(pair.value, { sent: props.sent, canChange: props.canChange }));

async function loadCandidates() {
  loadingCandidates.value = true;
  const answer = await listConsolidationCandidates(props.side, props.quoteId);
  loadingCandidates.value = false;
  candidates.value = rowsOf(answer);
  if (!candidates.value.length) notice.value = { type: hasFailed(answer) ? "error" : "info", text: answer.mensaje };
}

function openCandidates() {
  notice.value = null;
  dialogOpen.value = true;
  void loadCandidates();
}

async function choose(candidate: ConsolidationCandidate) {
  consolidating.value = true;
  const outcome = await consolidate(candidate.id);
  consolidating.value = false;
  if (outcome.ok) {
    dialogOpen.value = false;
    notifySuccess(outcome.message);
    return;
  }
  notice.value = { type: "warning", text: outcome.message };
  void loadCandidates();
}

async function confirmUndo() {
  if (!pair.value) return;
  const { isConfirmed } = await Swal.fire({
    icon: "question",
    titleText: "Deshacer consolidación",
    text: `La cotización ${pair.value.pricing_code} de Pricing y la ${pair.value.aduana_code} de Aduanas seguirán por separado.`,
    showCancelButton: true,
    confirmButtonText: "Deshacer consolidación",
    cancelButtonText: "Cancelar",
  });
  if (!isConfirmed) return;
  const outcome = await undo();
  if (outcome.ok) {
    notifySuccess(outcome.message);
    return;
  }
  Swal.fire({ icon: "warning", text: outcome.message });
  void load();
}

watch(pair, (current) => emit("changed", current));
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
  <span
    v-if="ready"
    class="d-inline-flex align-center ga-2"
  >
    <QuoteConsolidationChip
      v-if="pair"
      :side="side"
      :pair="pair"
    />
    <v-btn
      v-if="actions.canUndo"
      class="text-none"
      size="small"
      variant="text"
      color="error"
      prepend-icon="mdi-link-variant-off"
      @click="confirmUndo"
    >
      Deshacer consolidación
    </v-btn>
    <v-btn
      v-if="actions.canConsolidate"
      class="text-none"
      size="small"
      variant="tonal"
      color="indigo"
      prepend-icon="mdi-link-variant-plus"
      @click="openCandidates"
    >
      Consolidar
    </v-btn>
    <v-dialog
      v-model="dialogOpen"
      max-width="520"
    >
      <v-card>
        <v-card-title>Consolidar con una cotización de {{ OTHER_TEAM[side] }}</v-card-title>
        <v-card-text>
          <p class="text-medium-emphasis mb-2">
            Elige una cotización del mismo cliente, sentido y tipo de embarque. Solo puede consolidarse con una.
          </p>
          <v-progress-linear
            v-if="loadingCandidates"
            indeterminate
          />
          <v-list
            v-else-if="candidates.length"
            density="compact"
            lines="two"
          >
            <v-list-item
              v-for="candidate in candidates"
              :key="candidate.id"
              :title="candidate.code"
              :subtitle="`${candidate.created_on} · ${candidate.status}`"
              :disabled="consolidating"
              @click="choose(candidate)"
            >
              <template #append>
                <v-chip
                  v-if="isDraftCandidate(candidate)"
                  size="x-small"
                  variant="tonal"
                >
                  Borrador
                </v-chip>
              </template>
            </v-list-item>
          </v-list>
          <v-alert
            v-if="notice"
            :type="notice.type"
            variant="tonal"
            density="compact"
            class="mt-3"
          >
            {{ notice.text }}
          </v-alert>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            variant="text"
            @click="dialogOpen = false"
          >
            Cancelar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </span>
</template>
