<script setup lang="ts">
import { computed, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import { useRouter } from "vue-router";
import Swal from "sweetalert2";
import moment from "moment";
import { useDebouncedSearch } from "@/composables/useDebouncedSearch";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { hasFailed, notifySuccess } from "@/utils/request";
import AduanaQuoteActionDialog from "./AduanaQuoteActionDialog.vue";
import AduanaQuoteComparisonStep from "./AduanaQuoteComparisonStep.vue";
import AduanaQuoteCostsStep from "./AduanaQuoteCostsStep.vue";
import AduanaQuoteDataStep from "./AduanaQuoteDataStep.vue";
import AduanaQuoteNotesStep from "./AduanaQuoteNotesStep.vue";
import { dollars } from "./aduanaQuoteFormat";
import { completeProblem, valuesProblem } from "./aduanaQuoteRules";

const STEP = { data: 1, costs: 2, comparison: 3, notes: 4 };
const ROUTE_DEBOUNCE_MS = 400;

const store = useAduanaQuoteStore();
const router = useRouter();
const { can } = usePermissions();
const canSave = can("aduanaQuoteNew", "NUEVO");
const step = shallowRef(STEP.data);
const dataStep = useTemplateRef("dataStep");
const actionDialog = useTemplateRef("actionDialog");
const saving = shallowRef(false);
const notesOpened = shallowRef(false);
const hasOptions = computed(() => store.options.length > 0);

const warn = (text: string) => Swal.fire({ icon: "warning", text });

async function confirmReload() {
  const { isConfirmed } = await Swal.fire({
    icon: "question",
    titleText: "Cambiaste la ruta",
    text: "¿Recargamos los costos y los impuestos del catálogo en todas las opciones? Se conserva lo que agregaste a mano; lo que editaste en los del catálogo se pierde.",
    showCancelButton: true,
    confirmButtonText: "Recargar costos",
    cancelButtonText: "Mantener los costos actuales",
  });
  return isConfirmed;
}

async function syncRoute() {
  const failure = await store.syncRoute(confirmReload);
  if (failure) Swal.fire({ icon: "error", text: failure });
  return !failure;
}

watch(() => store.routeKey, useDebouncedSearch(syncRoute, ROUTE_DEBOUNCE_MS));

// Untouched notes are rebuilt each time the step opens, so they follow later changes to options and services.
watch(step, (current) => {
  if (current !== STEP.notes) return;
  notesOpened.value = true;
  store.ensureNotes();
});

async function afterData() {
  if (!(await syncRoute())) return;
  const action = await actionDialog.value?.ask();
  if (action === "draft") await save(false);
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
async function save(isComplete: boolean) {
  if (saving.value) return;
  saving.value = true;
  try {
    await checkAndSave(isComplete);
  } finally {
    saving.value = false;
  }
}

async function checkAndSave(isComplete: boolean) {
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
  const answer = await store.save(isComplete);
  if (!answer.estadoflag) {
    warn(answer.mensaje);
    return;
  }
  notifySuccess(answer.mensaje);
  await router.push({ name: "aduanaQuoteList" });
}

onMounted(async () => {
  store.reset();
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
      <span class="quote-profit">Profit / Ganancia {{ dollars(store.currentTotals?.profit ?? 0) }}</span>
      <template v-if="canSave && hasOptions">
        <v-spacer />
        <v-btn
          variant="elevated"
          color="#009688"
          :loading="saving"
          @click="save(true)"
        >
          GUARDAR
        </v-btn>
      </template>
    </Teleport>
    <v-stepper
      v-model="step"
      class="pt-0"
    >
      <v-stepper-header>
        <v-stepper-item
          title="Datos de la Carga"
          :value="STEP.data"
          :complete="step > STEP.data"
          editable
        />
        <v-divider />
        <v-stepper-item
          title="Costos de la Cotización"
          :value="STEP.costs"
          :complete="step > STEP.costs"
          :editable="hasOptions"
        />
        <v-divider />
        <v-stepper-item
          title="Comparativa"
          :value="STEP.comparison"
          :editable="store.options.length > 1"
        />
        <v-divider />
        <v-stepper-item
          title="Notas"
          :value="STEP.notes"
          :editable="notesOpened"
        />
      </v-stepper-header>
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
          <AduanaQuoteNotesStep />
        </v-stepper-window-item>
      </v-stepper-window>
    </v-stepper>
    <AduanaQuoteActionDialog
      ref="actionDialog"
      :can-save="canSave"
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
