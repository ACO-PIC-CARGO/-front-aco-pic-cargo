<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import Swal from "sweetalert2";
import router from "@/router";
import EditarPricing from "./EditarPricing.vue";
import QuoteUpdateRequestSummary from "@/components/folderPricing/QuoteUpdateRequest/QuoteUpdateRequestSummary.vue";
import { calendarDateLabel } from "@/components/HouseFile/houseTrackingFormat";
import { usePricingStore } from "@/stores/pricing";
import { pendingRequestedChanges, useQuoteUpdateRequestStore } from "@/stores/quoteUpdateRequest";
import { notifySuccess } from "@/utils/request";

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

// Aplica a la opción seleccionada la vigencia que pidió Operaciones (se guarda con "Guardar").
function applyRequestedValidity() {
  const date = detail.value?.date_end_operaciones;
  if (!date) return;
  pricingStore.opcionCostos.filter((option) => option.selected).forEach((option) => (option.date_end = date));
  notifySuccess(`Vigencia al ${calendarDateLabel(date)}. Pulsa «Guardar» para registrar la cotización.`);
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

    <v-card
      v-if="detail && ready"
      variant="outlined"
      color="primary"
      class="ma-3 pa-3"
    >
      <div class="d-flex flex-wrap align-center ga-3">
        <div class="validity-box validity-box--client">
          <div class="validity-box__label">
            Vigencia de la Cotización (Cliente)
          </div>
          <div class="validity-box__value">
            {{ calendarDateLabel(detail.date_end_original) }}
          </div>
        </div>
        <div class="validity-box validity-box--operations">
          <div class="validity-box__label">
            Vigencia para Operaciones
          </div>
          <div class="validity-box__value">
            {{ calendarDateLabel(detail.date_end_operaciones) }}
          </div>
        </div>
        <v-btn
          color="primary"
          variant="flat"
          size="large"
          prepend-icon="mdi-sync"
          @click="applyRequestedValidity"
        >
          Actualizar vigencia para Operaciones
        </v-btn>
        <v-spacer />
        <div class="text-body-small text-medium-emphasis">
          Solicitud {{ detail.codigo }} · House {{ detail.code_house || "—" }}
        </div>
      </div>
    </v-card>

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

<style scoped>
.validity-box {
  min-width: 220px;
  padding: 8px 16px;
  border-radius: 6px;
}

.validity-box--client {
  background: #eef1f5;
}

.validity-box--operations {
  background: #e8f1fb;
}

.validity-box__label {
  font-size: 12px;
  color: #4a5263;
}

.validity-box__value {
  font-size: 20px;
  font-weight: 700;
}
</style>
