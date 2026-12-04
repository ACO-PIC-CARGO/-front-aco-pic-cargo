<script setup lang="ts">
import { onMounted, ref } from "vue";
import { storeToRefs } from "pinia";
import router from "@/router";
import { useBranchTimeZoneStore } from "@/stores/branchTimeZone";
import { OPERATIONS_UPDATE_ROUTE, useQuoteUpdateRequestStore } from "@/stores/quoteUpdateRequest";
import { calendarDateLabel, stepDateTimeLabel } from "@/components/HouseFile/houseTrackingFormat";
import type { QuoteUpdateRequestRow } from "@/types/quoteUpdateRequest";

// Pestaña "Solicitudes de Operaciones": cotizaciones con solicitudactualizacionflag, pendientes primero.
const store = useQuoteUpdateRequestStore();
const { requests, loadingList, listError } = storeToRefs(store);
const { timeZone } = storeToRefs(useBranchTimeZoneStore());
const search = ref("");

const HEADERS = [
  { title: "", key: "actions", sortable: false, width: 96 },
  { title: "Solicitud", key: "codigo" },
  { title: "Actualizado", key: "actualizadoflag" },
  { title: "N° Cotización", key: "nro_quote" },
  { title: "House", key: "code_house" },
  { title: "Cliente", key: "cliente" },
  { title: "Ejecutivo Pricing", key: "ejecutivo_pricing" },
  { title: "Solicitado por", key: "usuario_solicitud" },
  { title: "Sentido", key: "sentido" },
  { title: "T.C.", key: "tipo_embarque" },
  { title: "Incoterms", key: "incoterm" },
  { title: "Origen", key: "origen" },
  { title: "Destino", key: "destino" },
  { title: "Vigencia original", key: "date_end_original" },
  { title: "Vigencia para Operaciones", key: "date_end_operaciones" },
];

onMounted(() => store.loadRequests());

function viewQuote(id: number | null) {
  if (!id) return;
  window.open(router.resolve(`/home/folderPricing/verQuote/${id}`).href, "_blank", "noopener");
}

function attend(row: QuoteUpdateRequestRow) {
  router.push({ name: OPERATIONS_UPDATE_ROUTE, params: { requestId: row.id } });
}

const rowProps = ({ item }: { item: QuoteUpdateRequestRow }) => ({ class: item.actualizadoflag ? "update-request--done" : "" });
const dateTime = (iso: string | null) => (iso ? stepDateTimeLabel(iso, timeZone.value) : "");
</script>

<template>
  <v-card
    variant="flat"
    class="mx-4 mb-4"
  >
    <div class="d-flex flex-wrap align-center ga-3 pa-3">
      <v-text-field
        v-model="search"
        label="Buscar"
        append-inner-icon="mdi-magnify"
        variant="outlined"
        density="compact"
        hide-details
        clearable
        class="update-request__search"
      />
      <v-spacer />
      <v-btn
        variant="outlined"
        prepend-icon="mdi-refresh"
        :loading="loadingList"
        @click="store.loadRequests()"
      >
        Actualizar
      </v-btn>
    </div>
    <v-alert
      v-if="listError"
      type="warning"
      variant="tonal"
      density="compact"
      class="mx-3"
      :text="listError"
    />
    <v-data-table
      :headers="HEADERS"
      :items="requests"
      :search="search"
      :loading="loadingList"
      :row-props="rowProps"
      density="compact"
      items-per-page="25"
      no-data-text="No hay solicitudes de actualización."
      class="update-request__table"
    >
      <template #[`item.actions`]="{ item }">
        <div class="d-flex ga-1">
          <v-btn
            icon="mdi-eye-outline"
            variant="text"
            size="small"
            color="primary"
            :aria-label="`Ver cotización ${item.nro_quote}`"
            @click="viewQuote(item.id_quote_new ?? item.id_quote)"
          />
          <v-btn
            v-if="!item.actualizadoflag"
            icon="mdi-pencil"
            variant="text"
            size="small"
            color="warning"
            :aria-label="`Atender solicitud ${item.codigo}`"
            @click="attend(item)"
          />
        </div>
      </template>
      <template #[`item.codigo`]="{ item }">
        <div class="font-weight-bold">
          {{ item.codigo }}
        </div>
        <div class="text-body-small text-medium-emphasis text-no-wrap">
          {{ dateTime(item.created_at) }}
        </div>
      </template>
      <template #[`item.actualizadoflag`]="{ item }">
        <v-chip
          size="small"
          label
          variant="flat"
          :color="item.actualizadoflag ? 'success' : 'warning'"
        >
          {{ item.actualizadoflag ? "SI" : "NO" }}
        </v-chip>
      </template>
      <template #[`item.nro_quote`]="{ item }">
        <div>{{ item.nro_quote }}</div>
        <div
          v-if="item.nro_quote_new"
          class="text-body-small text-success text-no-wrap"
        >
          → {{ item.nro_quote_new }}
        </div>
      </template>
      <template #[`item.date_end_original`]="{ item }">
        <span class="text-no-wrap">{{ calendarDateLabel(item.date_end_original) }}</span>
      </template>
      <template #[`item.date_end_operaciones`]="{ item }">
        <span class="text-no-wrap">{{ calendarDateLabel(item.date_end_operaciones) }}</span>
      </template>
    </v-data-table>
  </v-card>
</template>

<style scoped>
.update-request__search {
  max-width: 380px;
}

.update-request__table :deep(.update-request--done) {
  background: #e8f5e9;
}
</style>
