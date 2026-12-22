<script setup lang="ts">
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch, watchEffect } from "vue";
import { useRoute, useRouter } from "vue-router";
import moment from "moment";
import { useDebouncedSearch } from "@/composables/useDebouncedSearch";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { useAppStore } from "@/stores/app";
import { askAdminCredentials } from "@/utils/adminCredentials";
import { accent, aduanaNotice } from "@/utils/aduanaNotice";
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
import AduanaQuoteUnifyDialog from "./AduanaQuoteUnifyDialog.vue";
import { bornFromPricing } from "./aduanaQuoteBornFromPricing";
import { requestPricingAfterSave, showRequestOutcome, type SaveChoice } from "./aduanaQuoteFlow";
import { dollars } from "./aduanaQuoteFormat";
import { adValoremProblem, completeProblem, valuesProblem } from "./aduanaQuoteRules";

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
const notesStep = useTemplateRef("notesStep");
const saving = shallowRef(false);
const notesOpened = shallowRef(false);
const quotePair = shallowRef<QuotePair | null>(null);
const unifying = shallowRef(false);
const unifyDialogsClosed = shallowRef(0);
const createdFromPricing = computed(() => bornFromPricing(store.saved, canOpen("lstQuote")));
const hasOptions = computed(() => store.options.length > 0);
const isShown = computed(() => !props.quoteId || store.saved !== null);
const instructivoShown = computed(() => store.readonly && Boolean(store.saved?.is_complete));
const canUnify = computed(() => canEdit && Boolean(store.saved) && !store.saved?.approved_at && !quotePair.value);
const notesReachable = computed(() => store.readonly || notesOpened.value || Boolean(store.saved?.options.length));

// Before the steps are created, since they start from the store's mode.
store.reset();

watchEffect(() => {
  appStore.mainTitle = props.quoteId
    ? `${isReadonly ? "VER" : "EDITAR"} COTIZACIÓN DE ADUANA - ${store.saved ? `${store.saved.number}-A` : ""}`
    : "Nueva Cotización de Aduana";
});

async function confirmSubtypeChange(bringsPrices: boolean) {
  const { isConfirmed } = await aduanaNotice("loss", {
    title: ["Los costos y las ventas ", ...(bringsPrices ? [accent("se reemplazarán")] : ["quedarán ", accent("en cero")])],
    text: bringsPrices
      ? "Se cargarán los precios del nuevo subtipo en todas las opciones.\n¿Quieres cambiar el subtipo de aduana?"
      : "¿Quieres cambiar el subtipo de aduana?",
    confirm: bringsPrices ? "Sí, cambiar y reemplazar" : "Sí, cambiar y poner en cero",
    cancel: "Cancelar",
  });
  return isConfirmed;
}

async function syncRoute() {
  const failure = await store.syncRoute(confirmSubtypeChange);
  if (failure) aduanaNotice("failure", { title: "No pudimos cargar los costos del subtipo", text: failure });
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

/** Explains what keeps the quote from being saved, or answers true. */
async function passesChecks(isComplete: boolean) {
  if (!(await syncRoute())) return false;
  const dataProblem = isComplete ? await dataStep.value?.findProblem() : null;
  if (dataProblem) {
    step.value = STEP.data;
    aduanaNotice("notice", dataProblem);
    return false;
  }
  const problem =
    valuesProblem(store.options, store.cargo) ??
    (isComplete ? completeProblem(store.options, store.cargo, moment().format("YYYY-MM-DD")) : null);
  if (problem) {
    aduanaNotice("notice", { title: "Revisa la cotización antes de guardarla", text: problem });
    return false;
  }
  const unanswered = isComplete ? adValoremProblem(store.options, store.adValorem) : null;
  if (unanswered) {
    goToSale();
    aduanaNotice("notice", unanswered);
    return false;
  }
  return true;
}

/** Answers the server's answer once saved, or null after explaining why it was not. */
async function persist(isComplete: boolean) {
  const answer = await store.save(isComplete);
  if (!answer.estadoflag) {
    aduanaNotice("failure", { title: "No se guardó la cotización", text: answer.mensaje });
    return null;
  }
  notifySuccess(answer.mensaje);
  return answer;
}

async function checkAndSave(isComplete: boolean, choice?: SaveChoice) {
  if (!(await passesChecks(isComplete))) return;
  const saveChoice = choice ?? (canRequest ? await saveChoiceDialog.value?.ask() : "save_only");
  if (!saveChoice) return;
  const answer = await persist(isComplete);
  if (!answer) return;
  const outcome = await requestPricingAfterSave(saveChoice, { saved: true, quoteId: store.saved?.id ?? rowsOf(answer)[0]?.id });
  await router.push(
    store.saved ? { name: "aduanaQuoteView", params: { quoteId: store.saved.id } } : { name: "aduanaQuoteList" },
  );
  if (outcome) showRequestOutcome(outcome);
}

/** Unifying works on the saved quote, so what is on screen is saved first, with the subtype's costs when it has none yet. */
async function saveBeforeUnifying(isReady: boolean) {
  if (saving.value) return false;
  if (isReady && !store.hasChanges()) return true;
  saving.value = true;
  try {
    if (!(await syncRoute())) return false;
    store.startCosts();
    if (!(await passesChecks(true)) || !(await persist(true))) return false;
    await store.refreshSaved();
    return true;
  } finally {
    saving.value = false;
  }
}

const edition = computed(() =>
  store.editing ? { hasSubtype: store.header.aduana_subtype_id !== null, save: saveBeforeUnifying } : undefined,
);

/** In the dialog, the field that keeps the quote from being saved is behind it. */
const dialogEdition = computed(
  () =>
    edition.value && {
      ...edition.value,
      save: async (isReady: boolean) => {
        const saved = await saveBeforeUnifying(isReady);
        if (!saved) unifying.value = false;
        return saved;
      },
    },
);

// The «Unificar Cotización» step has its own copy of the pair: it is read again after the dialog.
watch(unifying, (opened) => {
  if (!opened) unifyDialogsClosed.value++;
});

async function previewUnified() {
  unifying.value = false;
  await nextTick();
  notesStep.value?.openPreview();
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
    await aduanaNotice("failure", { title: "No pudimos abrir la cotización", text: failure, confirm: "Volver al listado", allowOutsideClick: false });
    await router.push({ name: "aduanaQuoteList" });
    return;
  }
  if (!isReadonly && store.saved?.approved_at) await authorizeApprovedEdit();
  else if (route.query.step === String(STEP.instructivo) && instructivoShown.value) step.value = STEP.instructivo;
}

onMounted(async () => {
  if (props.quoteId) return openSaved(props.quoteId);
  const answer = await store.loadCatalogs();
  if (hasFailed(answer)) aduanaNotice("failure", { title: "No pudimos cargar los datos para cotizar", text: answer.mensaje });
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
              :unified="Boolean(quotePair)"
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
            <AduanaQuoteNotesStep
              ref="notesStep"
              :pricing-quote-id="quotePair?.pricing_quote_id ?? null"
              :can-unify="canUnify"
              @unify="unifying = true"
            />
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
              :key="unifyDialogsClosed"
              side="aduana"
              :quote-id="store.saved.id"
              :sent="Boolean(store.saved.approved_at)"
              :can-change="canEdit"
              :edition="edition"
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
    <AduanaQuoteUnifyDialog
      v-if="store.saved"
      v-model="unifying"
      :quote-id="store.saved.id"
      :edition="dialogEdition"
      @changed="(pair) => (quotePair = pair)"
      @preview="previewUnified"
    />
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
