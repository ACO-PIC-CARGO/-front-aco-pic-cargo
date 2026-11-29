<script setup lang="ts">
import { onMounted, ref, shallowRef } from "vue";
import { storeToRefs } from "pinia";
import { useDisplay } from "vuetify";
import Swal from "sweetalert2";
import moment from "moment";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import { usePermissions } from "@/composables/usePermissions";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { AduanaQuoteListRow, Id } from "@/types/aduanaQuote";
import { hasFailed } from "@/utils/request";
import { dayMonthYear, money } from "./aduanaQuoteFormat";

const headers = [
  { title: "Acciones", key: "actions", sortable: false },
  { title: "N°", key: "number", sortable: false },
  { title: "Fecha", key: "created_on", sortable: false },
  { title: "Cliente", key: "client", sortable: false },
  { title: "Sentido", key: "modality", sortable: false },
  { title: "Embarque", key: "shipment", sortable: false },
  { title: "Régimen", key: "regime", sortable: false },
  { title: "Puerto aduanero", key: "customs_port", sortable: false },
  { title: "Estado", key: "status", sortable: false },
  { title: "Prioridad", key: "priority", sortable: false },
  { title: "Ejecutivo", key: "seller", sortable: false },
  { title: "Venta", key: "sale_total", sortable: false, align: "end" },
  { title: "Tipo", key: "is_complete", sortable: false },
] as const;

const store = useAduanaQuoteStore();
const { statuses } = storeToRefs(store);
const { smAndDown } = useDisplay();
const { can } = usePermissions();
const canCreate = can("aduanaQuoteNew", "NUEVO");
const canEdit = can("aduanaQuoteList", "MODIFICAR");

const from = shallowRef<string | null>(moment().startOf("month").format("YYYY-MM-DD"));
const to = shallowRef<string | null>(moment().format("YYYY-MM-DD"));
const statusId = shallowRef<Id | null>(null);
const search = shallowRef("");
const page = shallowRef(1);
const itemsPerPage = shallowRef(25);
const rows = ref<AduanaQuoteListRow[]>([]);
const total = shallowRef(0);
const loading = shallowRef(false);

async function load() {
  loading.value = true;
  const answer = await store.list({
    from: from.value,
    to: to.value,
    status_id: statusId.value,
    search: search.value ?? "",
    page: page.value,
    itemsPerPage: itemsPerPage.value,
  });
  loading.value = false;
  if (hasFailed(answer)) Swal.fire({ icon: "error", text: answer.mensaje });
  rows.value = answer.estadoflag ? answer.data : [];
  total.value = Number(rows.value[0]?.total_count ?? 0);
}

function onOptions(options: { page: number; itemsPerPage: number }) {
  page.value = options.page;
  itemsPerPage.value = options.itemsPerPage;
  load();
}

function applyFilters() {
  page.value = 1;
  load();
}

onMounted(() => store.loadStatuses());
</script>

<template>
  <v-card class="px-3 px-sm-5 py-4">
    <v-row
      density="compact"
      class="mb-2"
    >
      <v-col
        cols="12"
        sm="6"
        md="2"
      >
        <FormatFecha
          v-model="from"
          label="Desde"
          outlined
          dense
          clearable
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
        md="2"
      >
        <FormatFecha
          v-model="to"
          label="Hasta"
          outlined
          dense
          clearable
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
        md="3"
      >
        <v-select
          v-model="statusId"
          :items="statuses"
          item-title="name"
          item-value="id"
          label="Estado"
          clearable
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
        md="3"
      >
        <v-text-field
          v-model="search"
          label="Cliente o número"
          prepend-inner-icon="mdi-magnify"
          clearable
          variant="outlined"
          density="compact"
          @keydown.enter="applyFilters"
        />
      </v-col>
      <v-col
        cols="12"
        md="2"
        class="d-flex flex-wrap ga-2"
      >
        <v-btn
          color="primary"
          variant="tonal"
          prepend-icon="mdi-filter"
          @click="applyFilters"
        >
          Buscar
        </v-btn>
        <v-btn
          v-if="canCreate"
          color="success"
          prepend-icon="mdi-plus"
          :to="{ name: 'aduanaQuoteNew' }"
        >
          Cotizar
        </v-btn>
      </v-col>
    </v-row>

    <v-data-table-server
      :headers="headers"
      :items="rows"
      :items-length="total"
      :items-per-page="itemsPerPage"
      :page="page"
      item-value="id"
      :loading="loading"
      :mobile="smAndDown"
      loading-text="Cargando cotizaciones de aduana…"
      no-data-text="Aún no hay cotizaciones de aduana en estas fechas. Crea una desde COTIZAR ADUANA."
      class="elevation-1"
      @update:options="onOptions"
    >
      <template #[`item.actions`]="{ item }">
        <v-tooltip
          location="top"
          text="Ver"
        >
          <template #activator="{ props: tooltip }">
            <v-btn
              v-bind="tooltip"
              variant="text"
              icon
              size="x-small"
              :aria-label="`Ver la cotización ${item.number}`"
              :to="{ name: 'aduanaQuoteView', params: { quoteId: item.id } }"
            >
              <v-icon
                color="#4A148C"
                size="small"
              >
                mdi-eye
              </v-icon>
            </v-btn>
          </template>
        </v-tooltip>
        <v-tooltip
          v-if="canEdit"
          location="top"
          text="Editar"
        >
          <template #activator="{ props: tooltip }">
            <v-btn
              v-bind="tooltip"
              variant="text"
              icon
              size="x-small"
              :aria-label="`Editar la cotización ${item.number}`"
              :to="{ name: 'aduanaQuoteEdit', params: { quoteId: item.id } }"
            >
              <v-icon
                color="#FB9514"
                size="small"
              >
                mdi-pencil
              </v-icon>
            </v-btn>
          </template>
        </v-tooltip>
      </template>
      <template #[`item.created_on`]="{ item }">
        {{ dayMonthYear(item.created_on) }}
      </template>
      <template #[`item.sale_total`]="{ item }">
        {{ money(Number(item.sale_total ?? 0)) }}
      </template>
      <template #[`item.is_complete`]="{ item }">
        <v-chip
          :color="item.is_complete ? 'success' : 'grey'"
          size="small"
          variant="tonal"
        >
          {{ item.is_complete ? "Completa" : "Borrador" }}
        </v-chip>
      </template>
    </v-data-table-server>
  </v-card>
</template>
