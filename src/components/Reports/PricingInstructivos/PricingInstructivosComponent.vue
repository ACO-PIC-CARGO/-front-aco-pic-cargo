<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue";
import { useDisplay } from "vuetify";
import { request } from "@/utils/request";
import { downloadExcel } from "@/utils/pdfDownload";
import { currentMonthToDate, shortDate } from "@/utils/dates";
import router from "@/router";
import { usePermissions } from "@/composables/usePermissions";
import FolderTabs from "@/components/comun/FolderTabs.vue";
import FiltroInstructivos from "./FiltroInstructivos.vue";
import SalidaMesCards from "./SalidaMesCards.vue";
import { STATUS_LABEL, activeFilters, amount, cargas, emptyFilter, filterParams, groupByDestino, groupBySalida, matchesSearch, salidasText, sortByFecha, usd } from "./pricingInstructivos";
import type { Destino, InstructivosFilter, PricingInstructivoRow } from "./pricingInstructivos";

const permissions = usePermissions();
const canExport = permissions.can("PricingInstructivos", "EXPORTAR");
const canOpenQuote = permissions.canOpen("lstQuote");
const canOpenControlGastos = permissions.canOpen("listControlGastos");
const canOpenTraffic = permissions.canOpen("lstTraffic");
const showActions = canOpenQuote || canOpenControlGastos || canOpenTraffic;
const canOpenExpediente = (row: PricingInstructivoRow) => (row.id_master ? canOpenControlGastos : canOpenTraffic);
const { smAndDown, width: displayWidth } = useDisplay();

// Por defecto el mes en curso.
const { fechainicio, fechafin } = currentMonthToDate();
const defaults = { desde: fechainicio, hasta: fechafin };
const filter = ref<InstructivosFilter>(emptyFilter(fechainicio, fechafin));
const filterOpen = ref(false);
const filtersCount = computed(() => activeFilters(filter.value));

// "TODOS" lista juntas las cargas de Operativo y de Tráfico.
type Vista = Destino | "TODOS";
const tab = ref<Vista>("TODOS");
const search = ref("");
const rows = shallowRef<PricingInstructivoRow[]>([]);
const loading = ref(false);
const message = ref("");

const VISTA_STYLE: Record<Vista, { icon: string; color: string; title: string }> = {
  OPERATIVO: { icon: "mdi-ferry", color: "#1565c0", title: "Pasaron a Operativo" },
  TRÁFICO: { icon: "mdi-truck-fast-outline", color: "#e65100", title: "Siguen en Tráfico" },
  TODOS: { icon: "mdi-sigma", color: "#00695c", title: "Total Operativo + Tráfico" },
};

// Las tarjetas por mes suman siempre todo; el mes elegido filtra las pestañas, el total y la tabla.
const salida = ref<string | null>(null);
const salidas = computed(() => groupBySalida(rows.value, filter.value.desde, filter.value.hasta));
const salidaActual = computed(() => salidas.value.find((group) => group.key === salida.value));
const salidaRows = computed(() => salidaActual.value?.rows ?? rows.value);
const groups = computed<{ vista: Vista; rows: PricingInstructivoRow[]; ganancia: number }[]>(() => {
  const destinos = groupByDestino(salidaRows.value).map(({ destino, ...group }) => ({ vista: destino, ...group }));
  return [...destinos, { vista: "TODOS", rows: salidaRows.value, ganancia: destinos.reduce((sum, group) => sum + group.ganancia, 0) }];
});
const tabs = computed(() =>
  groups.value.map((group) => ({
    value: group.vista,
    title: VISTA_STYLE[group.vista].title,
    subtitle: loading.value ? "Cargando..." : `${cargas(group.rows.length)} · Ganancia ${usd(group.ganancia)}`,
    details: loading.value ? [] : salidasText(group.rows),
    icon: VISTA_STYLE[group.vista].icon,
    color: VISTA_STYLE[group.vista].color,
  })),
);
const current = computed(() => groups.value.find((group) => group.vista === tab.value)!);
const visible = computed(() => current.value.rows.filter((row) => matchesSearch(row, search.value)));
const visibleProfit = computed(() => visible.value.reduce((sum, row) => sum + amount(row.ganancia), 0));
const rangeText = computed(() => `Fecha de instructivo del ${shortDate(filter.value.desde)} al ${shortDate(filter.value.hasta)}`);

let requestId = 0;
async function load() {
  const id = ++requestId;
  loading.value = true;
  message.value = "";
  const answer = await request<PricingInstructivoRow>({
    method: "get",
    url: `${import.meta.env.VITE_URL_MAIN}pricing_instructivos`,
    params: filterParams(filter.value),
  });
  if (id !== requestId) return;
  loading.value = false;
  salida.value = null;
  rows.value = answer.estadoflag ? sortByFecha(answer.data) : [];
  message.value = answer.estadoflag ? "" : answer.mensaje ?? "No hay registros para mostrar.";
}

function applyFilter(value: InstructivosFilter) {
  filter.value = value;
  filterOpen.value = false;
  load();
}

onMounted(load);

const exporting = ref(false);
async function exportExcel() {
  exporting.value = true;
  await downloadExcel(
    { method: "get", url: `${import.meta.env.VITE_URL_MAIN}pricing_instructivos/excel`, params: filterParams(filter.value) },
    `INSTRUCTIVOS_PRICING_${filter.value.desde}_${filter.value.hasta}.xlsx`,
  );
  exporting.value = false;
}

// "Ver cotización" abre la cotización (solo ver) y "Ver expediente" el expediente, en una pestaña nueva:
// con máster, su Control de Gastos (como "Ver" del listado de Control de Gastos); sin máster, el expediente de Tráfico.
function openInNewTab(location: Parameters<typeof router.resolve>[0]) {
  window.open(router.resolve(location).href, "_blank", "noopener");
}
function openQuote(row: PricingInstructivoRow) {
  openInNewTab({ name: "verQuote", params: { id: row.id_quote } });
}
function openExpediente(row: PricingInstructivoRow) {
  if (row.id_master && row.master_branch) {
    openInNewTab({ name: "verControlGasto", params: { id: row.id_master, id_branch: row.master_branch } });
    return;
  }
  openInNewTab({ name: "trafficVer", params: { id: row.id_house } });
}

const emptyText = computed(() => {
  if (loading.value) return "Cargando instructivos...";
  if (message.value) return message.value;
  if (search.value) return "No hay cargas que coincidan con la búsqueda.";
  if (salidaActual.value) return `No hay cargas en "${VISTA_STYLE[tab.value].title}" para la salida elegida: ${salidaActual.value.title}.`;
  return `No hay cargas en "${VISTA_STYLE[tab.value].title}" con los filtros elegidos.`;
});
const columns = computed(() => (showActions ? 15 : 14));
</script>

<template>
  <div class="pricing-instructivos pa-4 pa-md-6">
    <div class="pricing-instructivos__header mb-4">
      <div class="d-flex align-center">
        <v-icon
          size="44"
          color="primary"
          class="mr-4"
        >
          mdi-file-document-check-outline
        </v-icon>
        <div>
          <h2 class="text-headline-small font-weight-bold">
            Instructivos de Pricing
          </h2>
          <div class="text-body-large">
            Cargas que pasaron a Operativo (incluye las que Tráfico ya envió a Operaciones) y las que siguen en Tráfico. {{ rangeText }}. Ganancia según el instructivo, sin IGV.
          </div>
        </div>
      </div>
      <div class="d-flex flex-wrap ga-2">
        <v-btn
          color="primary"
          prepend-icon="mdi-filter-outline"
          @click="filterOpen = true"
        >
          Filtrar
          <v-badge
            v-if="filtersCount"
            :content="filtersCount"
            color="error"
            inline
          />
        </v-btn>
        <v-btn
          v-if="canExport"
          color="success"
          prepend-icon="mdi-microsoft-excel"
          :loading="exporting"
          :disabled="loading || !rows.length || exporting"
          @click="exportExcel"
        >
          Exportar Excel
        </v-btn>
      </div>
    </div>

    <FolderTabs
      v-model="tab"
      :items="tabs"
    />

    <SalidaMesCards
      v-model="salida"
      :groups="salidas"
      :loading="loading"
    />

    <v-card
      border
      flat
      rounded="lg"
      class="mt-2"
    >
      <div class="pricing-instructivos__toolbar pa-3">
        <v-text-field
          v-model="search"
          label="Buscar quote, expediente, house, MBL, cliente o vendedor"
          prepend-inner-icon="mdi-magnify"
          variant="outlined"
          density="compact"
          clearable
          hide-details
          class="pricing-instructivos__search"
        />
        <v-chip
          v-if="salidaActual"
          color="primary"
          closable
          close-label="Quitar filtro de salida"
          @click:close="salida = null"
        >
          Salida: {{ salidaActual.title }}
        </v-chip>
        <div class="text-body-large">
          <b>{{ cargas(visible.length) }}</b> · Ganancia <b>{{ usd(visibleProfit) }}</b>
        </div>
      </div>
      <v-progress-linear
        v-if="loading"
        indeterminate
        color="primary"
      />
      <div class="pricing-instructivos__scroll">
        <v-table class="pricing-instructivos__table">
          <thead>
            <tr>
              <th class="text-center">
                #
              </th>
              <th class="text-center">
                Fecha instructivo
              </th>
              <th class="text-center">
                Quote
              </th>
              <th class="text-center">
                Expediente
              </th>
              <th class="text-center">
                Status
              </th>
              <th class="text-center">
                House
              </th>
              <th class="text-center">
                Máster (MBL)
              </th>
              <th class="text-center">
                ETD
              </th>
              <th>Cliente</th>
              <th>Vendedor</th>
              <th class="text-center">
                Sentido
              </th>
              <th class="text-center">
                Tipo
              </th>
              <th class="text-center">
                Sub tipo
              </th>
              <th class="text-right">
                Ganancia (USD)
              </th>
              <th
                v-if="showActions"
                class="text-center"
              >
                Ver
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading || !visible.length">
              <td
                :colspan="columns"
                class="text-center text-medium-emphasis py-8"
              >
                {{ emptyText }}
              </td>
            </tr>
            <template v-else>
              <tr
                v-for="(row, index) in visible"
                :key="row.id_house"
              >
                <td class="text-center">
                  {{ index + 1 }}
                </td>
                <td class="text-center text-no-wrap">
                  {{ shortDate(row.fecha_instructivo) }}
                </td>
                <td class="text-center font-weight-bold">
                  {{ row.quote }}
                </td>
                <td class="text-center text-no-wrap">
                  {{ row.expediente }}
                </td>
                <td class="text-center">
                  <v-chip
                    size="small"
                    variant="tonal"
                    :color="VISTA_STYLE[row.destino].color"
                  >
                    {{ STATUS_LABEL[row.destino] }}
                  </v-chip>
                </td>
                <td class="text-center text-no-wrap">
                  {{ row.house }}
                </td>
                <td class="text-center text-no-wrap">
                  {{ row.nro_mbl || "—" }}
                </td>
                <td class="text-center text-no-wrap">
                  <div>{{ row.fecha_etd ? shortDate(row.fecha_etd) : "—" }}</div>
                  <v-chip
                    size="x-small"
                    :color="row.salida_confirmada ? 'success' : 'warning'"
                  >
                    {{ row.salida_confirmada ? "Salida confirmada" : "Por confirmar" }}
                  </v-chip>
                </td>
                <td>{{ row.cliente }}</td>
                <td>{{ row.vendedor }}</td>
                <td class="text-center">
                  {{ row.sentido }}
                </td>
                <td class="text-center">
                  {{ row.tipo }}
                </td>
                <td class="text-center">
                  {{ row.subtipo }}
                </td>
                <td
                  class="text-right text-no-wrap font-weight-bold"
                  :class="{ 'text-error': amount(row.ganancia) < 0 }"
                >
                  {{ usd(amount(row.ganancia)) }}
                </td>
                <td
                  v-if="showActions"
                  class="text-center"
                >
                  <div class="d-flex flex-column ga-1 align-stretch py-1">
                    <v-btn
                      v-if="canOpenQuote"
                      prepend-icon="mdi-eye-outline"
                      variant="tonal"
                      size="small"
                      color="primary"
                      class="pricing-instructivos__ver"
                      :aria-label="`Ver cotización ${row.quote} en una pestaña nueva`"
                      @click="openQuote(row)"
                    >
                      Ver Cotización
                    </v-btn>
                    <v-btn
                      v-if="canOpenExpediente(row)"
                      prepend-icon="mdi-eye-outline"
                      variant="tonal"
                      size="small"
                      color="teal-darken-1"
                      class="pricing-instructivos__ver"
                      :aria-label="`Ver expediente ${row.expediente} en una pestaña nueva`"
                      @click="openExpediente(row)"
                    >
                      Ver Expediente
                    </v-btn>
                  </div>
                </td>
              </tr>
              <tr class="pricing-instructivos__total">
                <td :colspan="13">
                  Total
                </td>
                <td class="text-right text-no-wrap">
                  {{ usd(visibleProfit) }}
                </td>
                <td v-if="showActions" />
              </tr>
            </template>
          </tbody>
        </v-table>
      </div>
    </v-card>

    <v-navigation-drawer
      v-model="filterOpen"
      location="right"
      :width="smAndDown ? displayWidth : '40%'"
      temporary
    >
      <FiltroInstructivos
        :model-value="filter"
        :defaults="defaults"
        @apply="applyFilter"
        @close="filterOpen = false"
      />
    </v-navigation-drawer>
  </div>
</template>

<style scoped>
.pricing-instructivos__ver {
  text-transform: none;
  letter-spacing: 0;
  font-weight: 600;
  justify-content: flex-start;
}
.pricing-instructivos__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.pricing-instructivos__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.pricing-instructivos__search {
  max-width: 480px;
  min-width: 240px;
}

.pricing-instructivos__scroll {
  overflow-x: auto;
}

/* Menos relleno lateral para que la columna "Ver" entre completa. */
.pricing-instructivos__table :is(th, td) {
  padding-inline: 8px !important;
}

.pricing-instructivos__table thead th {
  background: rgb(var(--v-theme-primary), 0.08);
  font-weight: 700 !important;
  white-space: nowrap;
}

.pricing-instructivos__total td {
  background: rgb(var(--v-theme-primary), 0.06);
  font-weight: 700;
}
</style>
