<script setup lang="ts">
import { computed, onMounted, shallowRef, useTemplateRef, watch } from "vue";
import { useRouter } from "vue-router";
import Swal from "sweetalert2";
import moment from "moment";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { hasFailed, notifySuccess } from "@/utils/request";
import AduanaQuoteComparisonStep from "./AduanaQuoteComparisonStep.vue";
import AduanaQuoteCostsStep from "./AduanaQuoteCostsStep.vue";
import AduanaQuoteDataStep from "./AduanaQuoteDataStep.vue";
import AduanaQuoteNotesStep from "./AduanaQuoteNotesStep.vue";
import { amountsProblem, completeProblem } from "./aduanaQuoteRules";

const ROUTE_DEBOUNCE_MS = 400;

const store = useAduanaQuoteStore();
const router = useRouter();
const { can } = usePermissions();
const canSave = can("aduanaQuoteNew", "NUEVO");
const step = shallowRef("data");
const dataStep = useTemplateRef("dataStep");
const saving = shallowRef(false);
const hasOptions = computed(() => store.options.length > 0);
let routeTimer: ReturnType<typeof setTimeout> | undefined;

/** Loads the costs of the current route; when the quote already has costs, asks before replacing the catalog ones. */
async function syncRoute() {
  if (!store.routeReady || store.routeKey === store.loadedRoute) return true;
  const hadCosts = store.options.some((option) => option.lines.length > 0);
  const answer = await store.loadCosts();
  if (hasFailed(answer)) {
    Swal.fire({ icon: "error", text: answer.mensaje });
    return false;
  }
  if (hadCosts) {
    const { isConfirmed } = await Swal.fire({
      icon: "question",
      titleText: "Cambiaste la ruta",
      text: "¿Recargamos los costos del catálogo en todas las opciones? Tus costos manuales se conservan.",
      showCancelButton: true,
      confirmButtonText: "Recargar costos",
      cancelButtonText: "Mantener los costos actuales",
    });
    if (isConfirmed) store.reloadFromCatalog();
  }
  return true;
}

// Untouched notes are rebuilt each time the step opens, so they follow later changes to options and services.
watch(step, (current) => {
  if (current === "notes") store.ensureNotes();
});

watch(
  () => store.routeKey,
  () => {
    clearTimeout(routeTimer);
    routeTimer = setTimeout(syncRoute, ROUTE_DEBOUNCE_MS);
  },
);

async function afterData() {
  if (!(await syncRoute())) return;
  const choice = await Swal.fire({
    icon: "question",
    titleText: "Datos de la carga listos",
    text: canSave ? "Puedes guardar un borrador ahora o seguir con los costos." : "Sigue con los costos de la cotización.",
    showDenyButton: canSave,
    showCancelButton: true,
    confirmButtonText: "Continuar con los costos",
    denyButtonText: "Guardar borrador",
    cancelButtonText: "Cancelar",
  });
  if (choice.isConfirmed) {
    store.startCosts();
    step.value = "costs";
  } else if (choice.isDenied) {
    await save(false);
  }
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
  if (isComplete) {
    if (!(await dataStep.value?.validate())) {
      step.value = "data";
      Swal.fire({ icon: "warning", text: "Revisa los datos de la carga: hay campos sin completar." });
      return;
    }
    const problem = completeProblem(store.options, store.cargo, moment().format("YYYY-MM-DD"));
    if (problem) {
      Swal.fire({ icon: "warning", text: problem });
      return;
    }
  }
  const amounts = amountsProblem(store.options, store.cargo);
  if (amounts) {
    Swal.fire({ icon: "warning", text: amounts });
    return;
  }
  const answer = await store.save(isComplete);
  if (!answer.estadoflag) {
    Swal.fire({ icon: "warning", text: answer.mensaje });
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
  <v-card class="px-3 px-sm-5 py-4">
    <div class="d-flex flex-wrap align-center ga-3 mb-3">
      <v-tabs
        v-model="step"
        color="primary"
      >
        <v-tab value="data">
          1. Datos de la carga
        </v-tab>
        <v-tab
          value="costs"
          :disabled="!hasOptions"
        >
          2. Costos
        </v-tab>
        <v-tab
          value="comparison"
          :disabled="store.options.length < 2"
        >
          3. Comparativa
        </v-tab>
        <v-tab
          value="notes"
          :disabled="!hasOptions"
        >
          4. Notas
        </v-tab>
      </v-tabs>
      <v-spacer />
      <v-btn
        v-if="canSave"
        color="success"
        prepend-icon="mdi-content-save"
        :loading="saving"
        :disabled="!hasOptions"
        @click="save(true)"
      >
        Guardar
      </v-btn>
    </div>
    <v-window v-model="step">
      <v-window-item value="data">
        <AduanaQuoteDataStep
          ref="dataStep"
          @continue="afterData"
        />
      </v-window-item>
      <v-window-item value="costs">
        <AduanaQuoteCostsStep />
      </v-window-item>
      <v-window-item value="comparison">
        <AduanaQuoteComparisonStep />
      </v-window-item>
      <v-window-item value="notes">
        <AduanaQuoteNotesStep />
      </v-window-item>
    </v-window>
  </v-card>
</template>
