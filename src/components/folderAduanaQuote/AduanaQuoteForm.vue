<script setup lang="ts">
import { computed, onMounted, shallowRef, useTemplateRef, watch, watchEffect } from "vue";
import { useRoute, useRouter } from "vue-router";
import Swal from "sweetalert2";
import moment from "moment";
import { useDebouncedSearch } from "@/composables/useDebouncedSearch";
import { usePermissions } from "@/composables/usePermissions";
import { type RouteChange, useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { useAppStore } from "@/stores/app";
import { askAdminCredentials } from "@/utils/adminCredentials";
import { LOSES_WORK } from "@/utils/pricingSwal";
import { returnToQuoteList } from "@/utils/quoteScreen";
import { hasFailed, notifySuccess, rowsOf } from "@/utils/request";
import QuoteSaveChoiceDialog from "@/components/folderPricing/PricingRequest/QuoteSaveChoiceDialog.vue";
import QuoteConsolidationChip from "@/components/quoteConsolidation/QuoteConsolidationChip.vue";
import QuoteConsolidationControl from "@/components/quoteConsolidation/QuoteConsolidationControl.vue";
import type { QuotePair } from "@/components/quoteConsolidation/quoteConsolidationApi";
import AduanaPricingRequestButton from "./AduanaPricingRequestButton.vue";
import AduanaQuoteActionDialog from "./AduanaQuoteActionDialog.vue";
import AduanaQuoteComparisonStep from "./AduanaQuoteComparisonStep.vue";
import AduanaQuoteCostsStep from "./AduanaQuoteCostsStep.vue";
import AduanaQuoteDataStep from "./AduanaQuoteDataStep.vue";
import AduanaPricingPreviewFlow from "./AduanaPricingPreviewFlow.vue";
import AduanaQuoteInstructivoStep from "./AduanaQuoteInstructivoStep.vue";
import AduanaQuoteNotesStep from "./AduanaQuoteNotesStep.vue";
import { bornFromPricing } from "./aduanaQuoteBornFromPricing";
import { requestPricingAfterSave, showRequestOutcome, type SaveChoice } from "./aduanaQuoteFlow";
import { dollars } from "./aduanaQuoteFormat";
import { completeProblem, valuesProblem } from "./aduanaQuoteRules";

/** Without a quote the form creates one; with it, it edits the saved quote, or only shows it when read-only. */
const props = defineProps<{ quoteId?: string; readonly?: boolean }>();

const STEP = { data: 1, costs: 2, comparison: 3, notes: 4, instructivo: 5, unify: 6 };
const ROUTE_DEBOUNCE_MS = 400;
const READONLY = { readonly: true };
const READONLY_FIELDS = {
  VAutocomplete: READONLY,
  VCheckbox: READONLY,
  VCheckboxBtn: READONLY,
  VSelect: READONLY,
  VTextarea: READONLY,
  VTextField: READONLY,
};

const store = useAduanaQuoteStore();
const appStore = useAppStore();
const router = useRouter();
const route = useRoute();
const { can, canOpen } = usePermissions();
const canEdit = can("aduanaQuoteList", "MODIFICAR");
const canSave = props.quoteId ? canEdit : can("aduanaQuoteNew", "NUEVO");
const canRequest = canSave && canEdit;
const isReadonly = props.readonly || (props.quoteId !== undefined && !canEdit);
const step = shallowRef(STEP.data);
const dataStep = useTemplateRef("dataStep");
const actionDialog = useTemplateRef("actionDialog");
const saveChoiceDialog = useTemplateRef("saveChoiceDialog");
const pairPreview = useTemplateRef("pairPreview");
const saving = shallowRef(false);
const notesOpened = shallowRef(false);
const quotePair = shallowRef<QuotePair | null>(null);
const createdFromPricing = computed(() => bornFromPricing(store.saved, canOpen("lstQuote")));
const hasOptions = computed(() => store.options.length > 0);
const isShown = computed(() => !props.quoteId || store.saved !== null);
const instructivoShown = computed(() => store.readonly && Boolean(store.saved?.is_complete));
const notesReachable = computed(() => store.readonly || notesOpened.value || Boolean(store.saved?.options.length));

// Before the steps are created, since they start from the store's mode.
store.reset();

watchEffect(() => {
  appStore.mainTitle = props.quoteId
    ? `${isReadonly ? "VER" : "EDITAR"} COTIZACIÓN DE ADUANA - ${store.saved ? `${store.saved.number}-A` : ""}`
    : "Nueva Cotización de Aduana";
});

const warn = (text: string) => Swal.fire({ icon: "warning", text });

async function confirmReload(change: RouteChange) {
  const subtype = store.setup.subtypes.find((item) => String(item.id) === String(store.header.aduana_subtype_id));
  const question =
    change === "subtype"
      ? {
          title: "Cambiaste el subtipo",
          text: `Cambiar el subtipo reemplaza los costos de la cotización por los conceptos de «${subtype?.name ?? "el subtipo elegido"}», en todas las opciones. Lo que editaste o agregaste a mano se pierde. ¿Continuar?`,
          confirmButtonText: "Reemplazar costos",
          cancelButtonText: "Mantener el subtipo anterior",
        }
      : {
          title: "Cambiaste el sentido",
          text: "¿Recargamos los impuestos de la mercancía del nuevo sentido en todas las opciones? Lo que editaste en ellos se pierde.",
          confirmButtonText: "Recargar impuestos",
          cancelButtonText: "Mantener los impuestos actuales",
        };
  const { isConfirmed } = await Swal.fire({ icon: "warning", showCancelButton: true, ...question, ...LOSES_WORK });
  return isConfirmed;
}

async function syncRoute() {
  const failure = await store.syncRoute(confirmReload);
  if (failure) Swal.fire({ icon: "error", text: failure });
  return !failure;
}

watch(() => store.routeKey, useDebouncedSearch(syncRoute, ROUTE_DEBOUNCE_MS));

// Untouched notes are rebuilt each time the step opens, so they follow later changes to options and concepts.
watch(step, (current) => {
  if (current !== STEP.notes) return;
  notesOpened.value = true;
  store.ensureNotes();
});

async function afterData() {
  if (!(await syncRoute())) return;
  const action = await actionDialog.value?.ask();
  if (action === "draft" || action === "draft_and_request") await save(false, action === "draft" ? "save_only" : "save_and_request");
  if (action !== "quote") return;
  store.startCosts();
  step.value = STEP.costs;
}

function backToCosts() {
  store.selling = false;
  store.currentNumber = store.options[store.options.length - 1]?.number ?? 1;
  step.value = STEP.costs;
}

function goToSale() {
  store.selling = true;
  store.currentNumber = store.usedOptions[0]?.number ?? 1;
  step.value = STEP.costs;
}

// Set before the first await, so a second click during the route sync or the checks cannot start another save.
async function save(isComplete: boolean, choice?: SaveChoice) {
  if (saving.value) return;
  saving.value = true;
  try {
    await checkAndSave(isComplete, choice);
  } finally {
    saving.value = false;
  }
}

async function checkAndSave(isComplete: boolean, choice?: SaveChoice) {
  if (!(await syncRoute())) return;
  const dataProblem = isComplete ? await dataStep.value?.findProblem() : null;
  if (dataProblem) {
    step.value = STEP.data;
    warn(dataProblem);
    return;
  }
  const problem =
    valuesProblem(store.options, store.cargo) ??
    (isComplete ? completeProblem(store.options, store.cargo, moment().format("YYYY-MM-DD")) : null);
  if (problem) {
    warn(problem);
    return;
  }
  const saveChoice = choice ?? (canRequest ? await saveChoiceDialog.value?.ask() : "save_only");
  if (!saveChoice) return;
  const answer = await store.save(isComplete);
  if (!answer.estadoflag) {
    warn(answer.mensaje);
    return;
  }
  notifySuccess(answer.mensaje);
  const outcome = await requestPricingAfterSave(saveChoice, { saved: true, quoteId: store.saved?.id ?? rowsOf(answer)[0]?.id });
  await router.push(
    store.saved ? { name: "aduanaQuoteView", params: { quoteId: store.saved.id } } : { name: "aduanaQuoteList" },
  );
  if (outcome) showRequestOutcome(outcome);
}

async function authorizeApprovedEdit() {
  const admin = await askAdminCredentials(
    "Esta cotización ya está aprobada. Para editarla, escribe el usuario y la clave de un administrador. Al guardar quedará pendiente de aprobar otra vez.",
    [["aduanaQuoteList", "MODIFICAR"]],
  );
  if (!admin) {
    await router.push({ name: "aduanaQuoteList" });
    return;
  }
  store.approvedEditAdmin = admin;
}

async function openSaved(quoteId: string) {
  appStore.spiner = true;
  const failure = await store.openSaved(quoteId, { readonly: isReadonly });
  appStore.spiner = false;
  if (failure) {
    await returnToQuoteList(failure, "aduanaQuoteList");
    return;
  }
  if (!isReadonly && store.saved?.approved_at) await authorizeApprovedEdit();
  else if (route.query.step === String(STEP.instructivo) && instructivoShown.value) step.value = STEP.instructivo;
}

onMounted(async () => {
  if (props.quoteId) return openSaved(props.quoteId);
  const answer = await store.loadCatalogs();
  if (hasFailed(answer)) Swal.fire({ icon: "error", text: answer.mensaje });
});
</script>

<template>
  <v-container
    fluid
    class="pt-0 px-0"
  >
    <Teleport
      defer
      to="#quote-bar-slot"
    >
      <QuoteConsolidationChip
        v-if="quotePair"
        side="aduana"
        :pair="quotePair"
        class="mx-2"
        bar
      />
      <span class="quote-profit">Profit / Ganancia {{ dollars(store.currentTotals?.profit ?? 0) }}</span>
      <v-spacer />
      <AduanaPricingRequestButton
        v-if="canEdit && store.saved"
        :quote-id="store.saved.id"
        activator="text"
      />
      <template v-if="canSave && hasOptions && !store.readonly">
        <v-btn
          variant="elevated"
          color="#009688"
          :loading="saving"
          @click="save(true)"
        >
          GUARDAR
        </v-btn>
      </template>
      <template v-else-if="canEdit && store.readonly && store.saved">
        <v-btn
          variant="elevated"
          color="#009688"
          prepend-icon="mdi-pencil"
          :to="{ name: 'aduanaQuoteEdit', params: { quoteId: store.saved.id } }"
        >
          EDITAR
        </v-btn>
      </template>
    </Teleport>
    <div
      v-if="createdFromPricing"
      class="px-4 pt-2"
    >
      <v-chip
        size="small"
        color="indigo"
        variant="tonal"
        prepend-icon="mdi-open-in-new"
        :to="createdFromPricing.to"
        :target="createdFromPricing.to ? '_blank' : undefined"
      >
        {{ createdFromPricing.label }}
      </v-chip>
    </div>
    <v-stepper
      v-if="isShown"
      v-model="step"
      class="pt-0"
    >
      <v-stepper-header>
        <v-stepper-item
          title="Datos de la Carga"
          :value="STEP.data"
          :complete="store.readonly || step > STEP.data"
          editable
        />
        <v-divider />
        <v-stepper-item
          title="Costos de la Cotización"
          :value="STEP.costs"
          :complete="store.readonly || step > STEP.costs"
          :editable="store.readonly || hasOptions"
        />
        <v-divider />
        <v-stepper-item
          title="Comparativa"
          :value="STEP.comparison"
          :complete="store.readonly"
          :editable="store.readonly || store.options.length > 1"
        />
        <v-divider />
        <v-stepper-item
          title="Notas"
          :value="STEP.notes"
          :complete="store.readonly"
          :editable="notesReachable"
        />
        <template v-if="instructivoShown">
          <v-divider />
          <v-stepper-item
            title="Instructivo"
            :value="STEP.instructivo"
            :complete="Boolean(store.saved?.approved_at)"
            editable
          />
        </template>
        <template v-if="store.saved">
          <v-divider />
          <v-stepper-item
            title="Unificar Cotización"
            :value="STEP.unify"
            :complete="Boolean(quotePair)"
            editable
          />
        </template>
      </v-stepper-header>
      <v-defaults-provider :defaults="store.readonly ? READONLY_FIELDS : undefined">
        <v-stepper-window>
          <v-stepper-window-item
            :value="STEP.data"
            eager
          >
            <AduanaQuoteDataStep
              ref="dataStep"
              @continue="afterData"
            />
          </v-stepper-window-item>
          <v-stepper-window-item
            :value="STEP.costs"
            eager
          >
            <AduanaQuoteCostsStep
              @compare="step = STEP.comparison"
              @notes="step = STEP.notes"
            />
          </v-stepper-window-item>
          <v-stepper-window-item :value="STEP.comparison">
            <AduanaQuoteComparisonStep
              @back="backToCosts"
              @sell="goToSale"
            />
          </v-stepper-window-item>
          <v-stepper-window-item :value="STEP.notes">
            <AduanaQuoteNotesStep :pricing-quote-id="quotePair?.pricing_quote_id ?? null" />
          </v-stepper-window-item>
          <v-stepper-window-item
            v-if="instructivoShown"
            :value="STEP.instructivo"
          >
            <AduanaQuoteInstructivoStep v-if="step === STEP.instructivo" />
          </v-stepper-window-item>
          <!-- Eager: the notes and instructivo steps need the pair before this step is opened. -->
          <v-stepper-window-item
            v-if="store.saved"
            :value="STEP.unify"
            eager
          >
            <QuoteConsolidationControl
              side="aduana"
              :quote-id="store.saved.id"
              :sent="Boolean(store.saved.approved_at)"
              :can-change="canEdit"
              @changed="(pair) => (quotePair = pair)"
              @preview="pairPreview?.open()"
            />
          </v-stepper-window-item>
        </v-stepper-window>
      </v-defaults-provider>
    </v-stepper>
    <AduanaQuoteActionDialog
      ref="actionDialog"
      :can-save="canSave"
      :can-request="canRequest"
    />
    <QuoteSaveChoiceDialog ref="saveChoiceDialog" />
    <AduanaPricingPreviewFlow
      v-if="quotePair"
      ref="pairPreview"
      :pricing-quote-id="quotePair.pricing_quote_id"
    />
  </v-container>
</template>

<style scoped>
.quote-profit {
  margin-inline-start: 16px;
  font-size: 2rem;
  white-space: nowrap;
}

@media (max-width: 1919.98px) {
  .quote-profit {
    font-size: 1.125rem;
  }
}

@media (max-width: 599.98px) {
  .quote-profit {
    margin-inline-start: 0;
    font-size: 0.8rem;
  }
}
</style>
