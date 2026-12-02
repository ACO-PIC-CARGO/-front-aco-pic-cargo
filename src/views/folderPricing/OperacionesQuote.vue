<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import Swal from "sweetalert2";
import router from "@/router";
import EditarPricing from "./EditarPricing.vue";
import QuoteUpdateRequestSummary from "@/components/folderPricing/QuoteUpdateRequest/QuoteUpdateRequestSummary.vue";
import { usePricingStore } from "@/stores/pricing";
import { pendingRequestedChanges, useQuoteUpdateRequestStore } from "@/stores/quoteUpdateRequest";

// "Editar a la solicitud de Operaciones": la edición de siempre (EditarPricing) sobre la cotización del House,
// con el resumen de lo pedido. Guardar registra una cotización nueva (ver NotasComponent → saveFromOperations).
const HEADER_TARGET = "#house-header-actions";

const route = useRoute();
const pricingStore = usePricingStore();
const store = useQuoteUpdateRequestStore();
const requestId = Number(route.params.requestId) || 0;
const ready = ref(false);
const summary = ref(false);
const hasHeaderTarget = ref(Boolean(document.querySelector(HEADER_TARGET)));

const detail = computed(() => store.current);
const saving = ref(false);

// On a full reload the app bar mounts after this view, so wait for its slot.
function waitForHeaderTarget(attempts = 50) {
  if (hasHeaderTarget.value) return;
  if (document.querySelector(HEADER_TARGET)) {
    hasHeaderTarget.value = true;
    return;
  }
  if (attempts > 0) setTimeout(() => waitForHeaderTarget(attempts - 1), 100);
}

async function backToList(text: string) {
  await Swal.fire({ icon: "warning", text });
  await router.push({ name: "lstQuote" });
}

onMounted(async () => {
  waitForHeaderTarget();
  const error = await store.loadRequest(requestId);
  if (error || !detail.value) return backToList(error || "No encontramos esa solicitud de actualización.");
  if (detail.value.actualizadoflag) {
    summary.value = true;
    return;
  }
  ready.value = true;
});

function onQuoteLoaded() {
  store.rememberLoadedQuote();
  summary.value = true;
}

// Guarda todo: cotización nueva con lo editado, asociada al House (y Control de Gastos si cambió la carga o los costos).
async function save() {
  if (!detail.value || saving.value) return;
  const pending = pendingRequestedChanges(detail.value, pricingStore);
  const { isConfirmed } = await Swal.fire({
    icon: pending.length ? "warning" : "question",
    titleText: pending.length ? "Algunos datos no han sido actualizados" : "¿Guardar la actualización?",
    html: pending.length
      ? `Falta actualizar: <b>${pending.join(", ")}</b>.<br>¿Desea continuar?`
      : `Se registrará una cotización nueva y se asociará al House ${detail.value.code_house ?? ""}.`,
    showCancelButton: true,
    confirmButtonText: pending.length ? "Sí, continuar" : "Sí, guardar",
    cancelButtonText: "No",
  });
  if (!isConfirmed) return;
  saving.value = true;
  const saved = await store.saveFromOperations(requestId);
  saving.value = false;
  if (saved) await router.push({ name: "lstQuote", query: { tab: "operations" } });
}
</script>

<template>
  <div>
    <Teleport
      v-if="hasHeaderTarget && detail"
      :to="HEADER_TARGET"
      defer
    >
      <v-btn
        color="deep-purple-lighten-1"
        variant="elevated"
        prepend-icon="mdi-eye-outline"
        @click="summary = true"
      >
        Cambios solicitados
      </v-btn>
      <v-btn
        v-if="ready"
        color="primary"
        variant="elevated"
        prepend-icon="mdi-content-save-outline"
        :loading="saving"
        @click="save"
      >
        Guardar
      </v-btn>
    </Teleport>

    <EditarPricing
      v-if="detail && ready"
      :quote-id="detail.id_quote"
      operations-update
      @loaded="onQuoteLoaded"
    />

    <QuoteUpdateRequestSummary
      v-if="detail"
      v-model="summary"
      :detail="detail"
    />
  </div>
</template>
