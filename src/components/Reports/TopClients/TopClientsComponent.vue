<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { request } from "@/utils/request";
import { downloadPdf } from "@/utils/pdfDownload";
import { usePermissions } from "@/composables/usePermissions";
import { recentYears } from "@/utils/operationalReports";
import {
  ORDER_OPTIONS,
  PAGE_SIZES,
  count,
  monthYear,
  rangeText,
  rankClients,
  totalsOf,
  usd,
  yearsParam,
} from "./topClients";
import type { SortDirection, TopClientRow, TopClientsOrder } from "./topClients";

const canExport = usePermissions().can("TopClientes", "EXPORTAR");
const yearOptions = recentYears();
const years = ref<number[]>(yearOptions.slice(0, 3).reverse());
const yearsMenu = ref(false);
let loadedYears: string | null = null;
const order = ref<TopClientsOrder>("shipments");
const direction = ref<SortDirection>("desc");
const pageSize = ref(50);
const page = ref(1);

const rows = shallowRef<TopClientRow[]>([]);
const loading = ref(false);
const message = ref("");

const columns: { key: TopClientsOrder; title: string; subtitle?: string }[] = [
  { key: "shipments", title: "Embarques" },
  { key: "profit", title: "Utilidad" },
  { key: "lastShipment", title: "Último embarque", subtitle: "(Mes / Año)" },
];

// El combo muestra embarques o utilidad; al ordenar por la columna "Último embarque" queda en blanco.
const orderSelected = computed({
  get: () => (order.value === "lastShipment" ? null : order.value),
  set: (value: TopClientsOrder | null) => {
    if (!value) return;
    order.value = value;
    direction.value = "desc";
  },
});

function sortBy(key: TopClientsOrder) {
  direction.value = order.value === key && direction.value === "desc" ? "asc" : "desc";
  order.value = key;
}

const sortIcon = (key: TopClientsOrder) =>
  order.value !== key ? "mdi-unfold-more-horizontal" : direction.value === "desc" ? "mdi-arrow-down" : "mdi-arrow-up";

const ranked = computed(() => rankClients(rows.value, order.value, direction.value));
const visible = ranked;
const pageRows = computed(() => visible.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value));
const pages = computed(() => Math.max(1, Math.ceil(visible.value.length / pageSize.value)));
const totals = computed(() => totalsOf(ranked.value));

const cards = computed(() => [
  { title: "Clientes totales", value: count(totals.value.clients), icon: "mdi-account-group" },
  { title: "Embarques totales", value: count(totals.value.shipments), icon: "mdi-ferry" },
  { title: "Utilidad total", value: usd(totals.value.profit), icon: "mdi-cash-multiple" },
]);

watch([order, direction, pageSize], () => (page.value = 1));

let current = 0;
async function load() {
  const requestId = ++current;
  page.value = 1;
  loadedYears = yearsParam(years.value);
  if (!years.value.length) {
    rows.value = [];
    message.value = "Elige al menos un año para ver el ranking.";
    return;
  }
  loading.value = true;
  const answer = await request<TopClientRow>({
    method: "get",
    url: `${import.meta.env.VITE_URL_MAIN}top_clientes`,
    params: { years: yearsParam(years.value) },
  });
  if (requestId !== current) return;
  loading.value = false;
  rows.value = answer.estadoflag ? answer.data : [];
  message.value = answer.estadoflag ? "" : answer.mensaje ?? "No hay registros para mostrar.";
}

// Mientras el combo de años está abierto solo se marcan; al cerrarlo (o al quitar un chip) se recarga.
const reloadIfChanged = () => {
  if (!yearsMenu.value && yearsParam(years.value) !== loadedYears) load();
};
watch(yearsMenu, reloadIfChanged);

// PDF con los mismos años y el mismo orden que se ve en pantalla.
const exporting = ref(false);
async function exportPdf() {
  exporting.value = true;
  const selected = yearsParam(years.value);
  await downloadPdf(
    {
      method: "get",
      url: `${import.meta.env.VITE_URL_MAIN}top_clientes/pdf`,
      params: { years: selected, order: order.value, direction: direction.value },
    },
    `TOP_CLIENTES_${selected.replace(/,/g, "_")}.pdf`,
  );
  exporting.value = false;
}
watch(years, reloadIfChanged);
onMounted(load);
</script>

<template>
  <div class="top-clients pa-4 pa-md-6">
    <div class="d-flex align-center mb-5">
      <v-icon
        size="44"
        color="primary"
        class="mr-4"
      >
        mdi-account-group
      </v-icon>
      <div class="flex-grow-1">
        <h2 class="text-headline-small font-weight-bold">
          Top clientes
        </h2>
        <div class="text-body-large">
          Ranking de clientes por embarques realizados y utilidad del Control de Gastos.
        </div>
      </div>
      <v-btn
        v-if="canExport"
        color="primary"
        prepend-icon="mdi-file-pdf-box"
        :loading="exporting"
        :disabled="loading || !rows.length"
        @click="exportPdf"
      >
        Exportar PDF
      </v-btn>
    </div>

    <v-card
      flat
      border
      rounded="lg"
      class="pa-3 mb-4"
    >
      <div class="top-clients__filters">
        <div class="d-flex align-center ga-2">
          <v-icon>mdi-calendar-month-outline</v-icon>
          <span class="text-body-large text-no-wrap">Periodo (Año):</span>
          <v-select
            v-model="years"
            v-model:menu="yearsMenu"
            :items="yearOptions"
            multiple
            chips
            closable-chips
            variant="outlined"
            density="compact"
            hide-details
            :disabled="loading"
            placeholder="Elige al menos un año"
            class="top-clients__years"
          />
        </div>

        <div class="d-flex align-center ga-2">
          <span class="text-body-large text-no-wrap">Ordenar por:</span>
          <v-select
            v-model="orderSelected"
            :items="ORDER_OPTIONS"
            item-title="title"
            item-value="value"
            :item-props="(option) => ({ prependIcon: option.icon })"
            placeholder="Último embarque"
            variant="outlined"
            density="compact"
            hide-details
            class="top-clients__order"
          />
        </div>

        <div class="d-flex align-center ga-2">
          <span class="text-body-large">Mostrar:</span>
          <v-select
            v-model="pageSize"
            :items="PAGE_SIZES"
            variant="outlined"
            density="compact"
            hide-details
            class="top-clients__size"
          />
        </div>
      </div>
    </v-card>

    <v-row class="mb-2">
      <v-col
        v-for="card in cards"
        :key="card.title"
        cols="12"
        sm="4"
      >
        <v-card
          border
          flat
          rounded="lg"
          class="d-flex align-center pa-4"
        >
          <v-avatar
            color="primary"
            variant="tonal"
            size="64"
            class="mr-4"
          >
            <v-icon size="34">
              {{ card.icon }}
            </v-icon>
          </v-avatar>
          <div>
            <div class="text-title-medium font-weight-bold">
              {{ card.title }}
            </div>
            <div class="text-headline-medium font-weight-bold">
              <v-progress-circular
                v-if="loading"
                indeterminate
                size="24"
                width="2"
              />
              <span v-else>{{ card.value }}</span>
            </div>
          </div>
        </v-card>
      </v-col>
    </v-row>

    <v-card
      border
      flat
      rounded="lg"
    >
      <v-progress-linear
        v-if="loading"
        indeterminate
        color="primary"
      />
      <v-table class="top-clients__table">
        <thead>
          <tr>
            <th class="text-center top-clients__rank">
              #
            </th>
            <th>Cliente</th>
            <th
              v-for="column in columns"
              :key="column.key"
              :class="['text-center', 'top-clients__sortable', { 'top-clients__active': order === column.key }]"
              :aria-sort="order === column.key ? (direction === 'desc' ? 'descending' : 'ascending') : 'none'"
              @click="sortBy(column.key)"
            >
              <div class="d-inline-flex align-center ga-1">
                <div>
                  <div>{{ column.title }}</div>
                  <div
                    v-if="column.subtitle"
                    class="text-body-small"
                  >
                    {{ column.subtitle }}
                  </div>
                </div>
                <v-icon size="small">
                  {{ sortIcon(column.key) }}
                </v-icon>
              </div>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading && !rows.length">
            <td
              colspan="5"
              class="text-center text-medium-emphasis py-8"
            >
              Calculando el ranking de clientes…
            </td>
          </tr>
          <tr v-else-if="!pageRows.length">
            <td
              colspan="5"
              class="text-center text-medium-emphasis py-8"
            >
              {{ message || "No hay registros para mostrar." }}
            </td>
          </tr>
          <tr
            v-for="row in pageRows"
            :key="row.id"
          >
            <td class="text-center font-weight-bold">
              {{ row.rank }}
            </td>
            <td>
              <div class="font-weight-bold">
                {{ row.client }}
              </div>
              <div
                v-if="row.document"
                class="text-body-small text-medium-emphasis"
              >
                {{ row.document }}
              </div>
            </td>
            <td class="text-center">
              {{ count(row.shipments) }}
            </td>
            <td class="text-center">
              <v-chip
                :color="row.profit < 0 ? 'error' : 'success'"
                variant="tonal"
                label
                class="font-weight-bold top-clients__profit"
              >
                {{ usd(row.profit) }}
              </v-chip>
            </td>
            <td class="text-center">
              {{ monthYear(row.lastShipment) }}
            </td>
          </tr>
        </tbody>
      </v-table>
    </v-card>

    <div class="top-clients__footer mt-4">
      <span class="text-body-large">{{ rangeText(page, pageSize, visible.length) }}</span>
      <v-pagination
        v-model="page"
        :length="pages"
        :total-visible="5"
        density="comfortable"
        rounded="lg"
        active-color="primary"
        variant="outlined"
      />
      <div class="d-flex align-center ga-2 justify-end">
        <span class="text-body-large">Mostrar:</span>
        <v-select
          v-model="pageSize"
          :items="PAGE_SIZES"
          variant="outlined"
          density="compact"
          hide-details
          class="top-clients__size"
        />
      </div>
    </div>

    <div class="text-body-small text-medium-emphasis mt-2">
      Embarques = houses del cliente según la fecha de disponibilidad del expediente. Utilidad = ingresos − costos
      (Total Operaciones) del Control de Gastos de cada house; los costos cargados solo al expediente se reparten en
      partes iguales entre sus houses.
    </div>
  </div>
</template>

<style scoped>
.top-clients__filters {
  display: grid;
  grid-template-columns: minmax(320px, 1.4fr) minmax(300px, 1fr) auto;
  gap: 16px;
  align-items: center;
}

.top-clients__years :deep(.v-chip) {
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  font-weight: 600;
}

.top-clients__order {
  min-width: 240px;
}

.top-clients__size {
  width: 100px;
  flex: none;
}

.top-clients__table thead th {
  background: rgb(var(--v-theme-primary), 0.08);
  font-weight: 700 !important;
  white-space: nowrap;
}

.top-clients__rank {
  width: 64px;
}

.top-clients__sortable {
  cursor: pointer;
  user-select: none;
}

.top-clients__active {
  background: rgb(var(--v-theme-primary)) !important;
  color: rgb(var(--v-theme-on-primary)) !important;
}

.top-clients__profit {
  min-width: 120px;
  justify-content: center;
}

.top-clients__footer {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 16px;
}

@media (max-width: 960px) {
  .top-clients__filters,
  .top-clients__footer {
    grid-template-columns: 1fr;
  }
}
</style>
