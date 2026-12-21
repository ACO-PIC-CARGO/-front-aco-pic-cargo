<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { request } from "@/utils/request";
import { downloadExcel, downloadPdf } from "@/utils/pdfDownload";
import router from "@/router";
import { usePermissions } from "@/composables/usePermissions";
import { recentYears } from "@/utils/operationalReports";
import {
  ORDER_OPTIONS,
  PAGE_SIZES,
  amount,
  clienteVarios,
  count,
  displayDate,
  monthYear,
  rangeText,
  rankClients,
  totalsOf,
  usd,
  yearsParam,
} from "./topClients";
import type { RankedClient, SortDirection, TopClientRow, TopClientShipment, TopClientsOrder } from "./topClients";

const permissions = usePermissions();
const canExport = permissions.can("TopClientes", "EXPORTAR");
const canOpenMaster = permissions.canOpen("listControlGastos");
const yearOptions = recentYears();
// Por defecto solo el año vigente.
const years = ref<number[]>([new Date().getFullYear()]);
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
  { key: "lastShipment", title: "Último embarque", subtitle: "(Mes / Año)" },
  { key: "profitPr", title: "Profit PR" },
  { key: "profit", title: "Profit OP" },
];

// El combo muestra embarques, Profit PR o Profit OP; al ordenar por la columna "Último embarque" queda en blanco.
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
  { title: "Profit PR total", value: usd(totals.value.profitPr), icon: "mdi-cash-multiple" },
  { title: "Profit OP total", value: usd(totals.value.profit), icon: "mdi-cash-multiple" },
]);

watch([order, direction, pageSize], () => (page.value = 1));

// Detalle de cada cliente: sus expedientes, pedidos al abrir la fila y guardados mientras no cambien los años.
interface ClientDetail {
  loading: boolean;
  rows: TopClientShipment[];
  message: string;
}
const opened = ref<string[]>([]);
const details = ref<Record<string, ClientDetail>>({});

async function loadDetail(client: RankedClient) {
  details.value[client.id] = { loading: true, rows: [], message: "" };
  const answer = await request<TopClientShipment>({
    method: "get",
    url: `${import.meta.env.VITE_URL_MAIN}top_clientes/expedientes`,
    params: { years: loadedYears, client: client.clientKey },
  });
  details.value[client.id] = {
    loading: false,
    rows: answer.estadoflag ? answer.data : [],
    message: answer.estadoflag ? "" : answer.mensaje ?? "No se pudieron cargar los expedientes.",
  };
}

function toggle(client: RankedClient) {
  if (opened.value.includes(client.id)) {
    opened.value = opened.value.filter((id) => id !== client.id);
    return;
  }
  opened.value = [...opened.value, client.id];
  if (!details.value[client.id] || details.value[client.id]!.message) loadDetail(client);
}

// El ojo abre el Control de Gastos del expediente (solo ver) en una pestaña nueva.
function openMaster(shipment: TopClientShipment) {
  window.open(router.resolve({ name: "verControlGasto", params: { id: shipment.id_master, id_branch: shipment.id_branch } }).href, "_blank", "noopener");
}

let current = 0;
async function load() {
  const requestId = ++current;
  page.value = 1;
  opened.value = [];
  details.value = {};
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

// PDF y Excel con los mismos años y el mismo orden que se ve en pantalla, con el detalle de cada cliente.
const exporting = ref<"pdf" | "excel" | null>(null);
async function exportReport(format: "pdf" | "excel") {
  exporting.value = format;
  const selected = yearsParam(years.value);
  const config = {
    method: "get",
    url: `${import.meta.env.VITE_URL_MAIN}top_clientes/${format}`,
    params: { years: selected, order: order.value, direction: direction.value },
  };
  const fileName = `TOP_CLIENTES_${selected.replace(/,/g, "_")}`;
  if (format === "pdf") await downloadPdf(config, `${fileName}.pdf`);
  else await downloadExcel(config, `${fileName}.xlsx`);
  exporting.value = null;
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
          Ranking de clientes por embarques realizados y profit (Pricing y Operaciones) del Control de Gastos.
        </div>
      </div>
      <div
        v-if="canExport"
        class="d-flex ga-2"
      >
        <v-btn
          color="primary"
          prepend-icon="mdi-file-pdf-box"
          :loading="exporting === 'pdf'"
          :disabled="loading || !rows.length || !!exporting"
          @click="exportReport('pdf')"
        >
          Exportar PDF
        </v-btn>
        <v-btn
          color="success"
          prepend-icon="mdi-microsoft-excel"
          :loading="exporting === 'excel'"
          :disabled="loading || !rows.length || !!exporting"
          @click="exportReport('excel')"
        >
          Exportar Excel
        </v-btn>
      </div>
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
              colspan="6"
              class="text-center text-medium-emphasis py-8"
            >
              Calculando el ranking de clientes…
            </td>
          </tr>
          <tr v-else-if="!pageRows.length">
            <td
              colspan="6"
              class="text-center text-medium-emphasis py-8"
            >
              {{ message || "No hay registros para mostrar." }}
            </td>
          </tr>
          <template
            v-for="row in pageRows"
            :key="row.id"
          >
            <tr
              class="top-clients__row"
              :class="{ 'top-clients__row--open': opened.includes(row.id) }"
              tabindex="0"
              :aria-expanded="opened.includes(row.id)"
              @click="toggle(row)"
              @keydown.enter="toggle(row)"
            >
              <td class="text-center font-weight-bold">
                {{ row.rank }}
              </td>
              <td>
                <div class="d-flex align-center ga-2">
                  <v-icon
                    size="small"
                    color="primary"
                  >
                    {{ opened.includes(row.id) ? "mdi-chevron-down" : "mdi-chevron-right" }}
                  </v-icon>
                  <div>
                    <div class="font-weight-bold">
                      {{ row.client }}
                    </div>
                    <div
                      v-if="row.document"
                      class="text-body-small text-medium-emphasis"
                    >
                      {{ row.document }}
                    </div>
                  </div>
                </div>
              </td>
              <td class="text-center">
                <v-chip
                  variant="outlined"
                  color="primary"
                  size="small"
                  class="font-weight-bold"
                >
                  {{ count(row.shipments) }}
                </v-chip>
              </td>
              <td class="text-center">
                {{ monthYear(row.lastShipment) }}
              </td>
              <td class="text-center">
                <v-chip
                  :color="row.profitPr < 0 ? 'error' : 'success'"
                  variant="tonal"
                  label
                  class="font-weight-bold top-clients__profit"
                >
                  {{ usd(row.profitPr) }}
                </v-chip>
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
            </tr>
            <tr
              v-if="opened.includes(row.id)"
              class="top-clients__detail"
            >
              <td />
              <td colspan="5">
                <div
                  v-if="details[row.id]?.loading"
                  class="d-flex align-center ga-2 py-3 text-medium-emphasis"
                >
                  <v-progress-circular
                    indeterminate
                    size="18"
                    width="2"
                    color="primary"
                  />
                  Cargando los expedientes del cliente…
                </div>
                <div
                  v-else-if="details[row.id]?.message"
                  class="py-3 text-medium-emphasis"
                >
                  {{ details[row.id]?.message }}
                </div>
                <v-table
                  v-else
                  density="compact"
                  class="top-clients__shipments my-2"
                >
                  <thead>
                    <tr>
                      <th>Expediente</th>
                      <th class="text-center">
                        Cliente Varios
                      </th>
                      <th class="text-center">
                        Fecha disp.
                      </th>
                      <th class="text-right">
                        Ingreso PR
                      </th>
                      <th class="text-right">
                        Costo PR
                      </th>
                      <th class="text-right">
                        Ingreso OP
                      </th>
                      <th class="text-right">
                        Costo OP
                      </th>
                      <th class="text-right">
                        Profit PR
                      </th>
                      <th class="text-right">
                        Profit OP
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="shipment in details[row.id]?.rows"
                      :key="shipment.id_master"
                    >
                      <td>
                        <div class="d-flex align-center ga-1">
                          <v-btn
                            v-if="canOpenMaster"
                            v-tooltip="'Ver el control de gastos'"
                            icon="mdi-eye-outline"
                            variant="text"
                            size="small"
                            density="comfortable"
                            color="primary"
                            aria-label="Ver el control de gastos"
                            @click.stop="openMaster(shipment)"
                          />
                          <div>
                            <div class="font-weight-bold">
                              {{ shipment.code_master }}
                            </div>
                            <div class="text-body-small text-medium-emphasis">
                              {{ shipment.code_house.includes(",") ? "Houses" : "House" }} {{ shipment.code_house }}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td class="text-center">
                        <v-chip
                          size="small"
                          label
                          :color="clienteVarios(shipment) === 'Grupal' ? 'deep-purple' : 'blue-grey'"
                          variant="tonal"
                        >
                          {{ clienteVarios(shipment) }}
                        </v-chip>
                        <div
                          v-if="clienteVarios(shipment) === 'Grupal'"
                          class="text-body-small text-medium-emphasis"
                        >
                          {{ shipment.houses_master }} houses · {{ amount(shipment.reparto_pct) }}% {{ shipment.reparto === "partes iguales" ? "(partes iguales)" : `de ${shipment.reparto ?? "volumen"}` }}
                        </div>
                      </td>
                      <td class="text-center">
                        {{ displayDate(shipment.fecha) }}
                      </td>
                      <td class="text-right">
                        {{ usd(amount(shipment.income_pr)) }}
                      </td>
                      <td class="text-right">
                        {{ usd(amount(shipment.cost_pr)) }}
                      </td>
                      <td class="text-right">
                        {{ usd(amount(shipment.income_op)) }}
                      </td>
                      <td class="text-right">
                        {{ usd(amount(shipment.cost_op)) }}
                      </td>
                      <td
                        class="text-right font-weight-bold"
                        :class="amount(shipment.profit_pr) < 0 ? 'text-error' : 'text-success'"
                      >
                        {{ usd(amount(shipment.profit_pr)) }}
                      </td>
                      <td
                        class="text-right font-weight-bold"
                        :class="amount(shipment.profit_op) < 0 ? 'text-error' : 'text-success'"
                      >
                        {{ usd(amount(shipment.profit_op)) }}
                      </td>
                    </tr>
                  </tbody>
                </v-table>
              </td>
            </tr>
          </template>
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
      Embarques = houses del cliente según la fecha de disponibilidad del expediente. Profit PR / Profit OP = ingresos − costos
      de Pricing / de Operaciones del Control de Gastos de los houses del cliente: cuando el expediente tiene varios houses, cada
      cliente suma lo de sus houses y los costos cargados al expediente se reparten (Grupal): FCL por contenedores, el resto por volumen. Haz clic en un cliente para ver sus expedientes.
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

.top-clients__row {
  cursor: pointer;
}

.top-clients__row:hover td,
.top-clients__row--open td {
  background: rgb(var(--v-theme-primary), 0.04);
}

.top-clients__detail > td {
  background: rgb(var(--v-theme-primary), 0.02);
}

.top-clients__shipments {
  border: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
  border-radius: 8px;
}

.top-clients__shipments thead th {
  background: rgb(var(--v-theme-primary), 0.06) !important;
  white-space: nowrap;
}

.top-clients__shipments td {
  white-space: nowrap;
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
