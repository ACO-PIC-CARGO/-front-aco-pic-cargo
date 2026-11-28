<script setup lang="ts">
import { ref } from "vue";
import { storeToRefs } from "pinia";
import router from "@/router";
import { useBranchTimeZoneStore } from "@/stores/branchTimeZone";
import { useQuoteUpdateRequestStore } from "@/stores/quoteUpdateRequest";
import { calendarDateLabel, stepDateTimeLabel } from "./houseTrackingFormat";
import { containersLabel, formatAmount } from "@/components/QuoteUpdateRequest/quoteUpdateComparison";
import type { HouseQuoteHistoryRow } from "@/types/quoteUpdateRequest";

// "Ver historial" under the house's quote number: every quote that was replaced by a rate update.
const props = defineProps<{ houseId: number | null | undefined }>();

const store = useQuoteUpdateRequestStore();
const { timeZone } = storeToRefs(useBranchTimeZoneStore());
const open = ref(false);
const loading = ref(false);
const rows = ref<HouseQuoteHistoryRow[]>([]);
const error = ref("");

const HEADERS = [
  { title: "Solicitud", key: "codigo", sortable: false },
  { title: "Cotización original", key: "nro_quote", sortable: false },
  { title: "Vigencia original", key: "date_end_original", sortable: false },
  { title: "Carga original", key: "carga", sortable: false },
  { title: "Valor mercancía (USD)", key: "monto_original", sortable: false, align: "end" as const },
  { title: "Reemplazada por", key: "nro_quote_new", sortable: false },
  { title: "Costos recalculados", key: "recalculadoflag", sortable: false },
  { title: "Solicitado por", key: "usuario_solicitud", sortable: false },
  { title: "Actualizado por", key: "usuario_atencion", sortable: false },
];

async function show() {
  if (!props.houseId) return;
  open.value = true;
  loading.value = true;
  const result = await store.houseHistory(props.houseId);
  loading.value = false;
  rows.value = result.rows;
  error.value = result.error ?? "";
}

function viewQuote(id: number | null) {
  if (!id) return;
  window.open(router.resolve(`/home/folderPricing/verQuote/${id}`).href, "_blank", "noopener");
}

const dateTime = (iso: string | null) => (iso ? stepDateTimeLabel(iso, timeZone.value) : "—");
</script>

<template>
  <div>
    <v-btn
      variant="text"
      density="compact"
      size="small"
      color="primary"
      prepend-icon="mdi-history"
      class="text-none px-1"
      :disabled="!houseId"
      @click="show"
    >
      Ver historial
    </v-btn>
    <v-dialog
      v-model="open"
      max-width="1200"
      scrollable
      content-class="aco-ui"
    >
      <v-card class="aco-card">
        <v-card-title class="d-flex align-center pt-4 px-6">
          <span class="text-title-large font-weight-bold">Historial de cotizaciones</span>
          <v-spacer />
          <v-btn
            icon="mdi-close"
            variant="text"
            size="small"
            aria-label="Cerrar"
            @click="open = false"
          />
        </v-card-title>
        <v-card-text class="px-6">
          <v-alert
            v-if="error"
            type="warning"
            variant="tonal"
            density="compact"
            :text="error"
          />
          <v-data-table
            :headers="HEADERS"
            :items="rows"
            :loading="loading"
            density="compact"
            items-per-page="-1"
            hide-default-footer
            no-data-text="El expediente no tiene cotizaciones actualizadas."
          >
            <template #[`item.nro_quote`]="{ item }">
              <span class="text-no-wrap">
                {{ item.nro_quote }}
                <v-btn
                  icon="mdi-eye-outline"
                  variant="text"
                  size="small"
                  color="primary"
                  :aria-label="`Ver cotización ${item.nro_quote}`"
                  @click="viewQuote(item.id_quote)"
                />
              </span>
            </template>
            <template #[`item.date_end_original`]="{ item }">
              {{ calendarDateLabel(item.date_end_original) }}
            </template>
            <template #[`item.carga`]="{ item }">
              <span v-if="item.esfclflag">{{ containersLabel(item.contenedores_original) }}</span>
              <span
                v-else
                class="text-no-wrap"
              >{{ formatAmount(item.peso_original) }} kg · {{ formatAmount(item.volumen_original, 3) }} m³</span>
            </template>
            <template #[`item.monto_original`]="{ item }">
              {{ formatAmount(item.monto_original) }}
            </template>
            <template #[`item.nro_quote_new`]="{ item }">
              <span class="text-no-wrap">
                {{ item.nro_quote_new }}
                <v-btn
                  icon="mdi-eye-outline"
                  variant="text"
                  size="small"
                  color="primary"
                  :aria-label="`Ver cotización ${item.nro_quote_new}`"
                  @click="viewQuote(item.id_quote_new)"
                />
              </span>
              <div class="text-body-small text-medium-emphasis">Vigencia {{ calendarDateLabel(item.date_end_new) }}</div>
            </template>
            <template #[`item.recalculadoflag`]="{ item }">
              <v-chip
                size="small"
                label
                :color="item.recalculadoflag ? 'success' : undefined"
                variant="tonal"
              >
                {{ item.recalculadoflag ? "SI" : "NO" }}
              </v-chip>
            </template>
            <template #[`item.usuario_solicitud`]="{ item }">
              <div>{{ item.usuario_solicitud || "—" }}</div>
              <div class="text-body-small text-medium-emphasis">{{ dateTime(item.created_at) }}</div>
            </template>
            <template #[`item.usuario_atencion`]="{ item }">
              <div>{{ item.usuario_atencion || "—" }}</div>
              <div class="text-body-small text-medium-emphasis">{{ dateTime(item.fecha_atencion) }}</div>
            </template>
          </v-data-table>
        </v-card-text>
      </v-card>
    </v-dialog>
  </div>
</template>
