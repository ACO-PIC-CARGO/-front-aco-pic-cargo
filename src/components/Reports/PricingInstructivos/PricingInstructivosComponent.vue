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
import { activeFilters, amount, cargas, emptyFilter, filterParams, groupByDestino, matchesSearch, usd } from "./pricingInstructivos";
import type { Destino, InstructivosFilter, PricingInstructivoRow } from "./pricingInstructivos";

const permissions = usePermissions();
const canExport = permissions.can("PricingInstructivos", "EXPORTAR");
const canOpenQuote = permissions.canOpen("lstQuote");
const { smAndDown, width: displayWidth } = useDisplay();

// Por defecto el mes en curso.
const { fechainicio, fechafin } = currentMonthToDate();
const defaults = { desde: fechainicio, hasta: fechafin };
const filter = ref<InstructivosFilter>(emptyFilter(fechainicio, fechafin));
const filterOpen = ref(false);
const filtersCount = computed(() => activeFilters(filter.value));

const tab = ref<Destino>("OPERATIVO");
const search = ref("");
const rows = shallowRef<PricingInstructivoRow[]>([]);
const loading = ref(false);
const message = ref("");

const DESTINO_STYLE: Record<Destino, { icon: string; color: string; title: string }> = {
  OPERATIVO: { icon: "mdi-ferry", color: "#1565c0", title: "Pasaron a Operativo" },
  TRÁFICO: { icon: "mdi-truck-fast-outline", color: "#e65100", title: "Pasaron a Tráfico" },
};

const groups = computed(() => groupByDestino(rows.value));
const tabs = computed(() =>
  groups.value.map((group) => ({
    value: group.destino,
    title: DESTINO_STYLE[group.destino].title,
    subtitle: loading.value ? "Cargando..." : `${cargas(group.rows.length)} · Ganancia ${usd(group.ganancia)}`,
    icon: DESTINO_STYLE[group.destino].icon,
    color: DESTINO_STYLE[group.destino].color,
  })),
);
const current = computed(() => groups.value.find((group) => group.destino === tab.value)!);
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
  rows.value = answer.estadoflag ? answer.data : [];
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

// El ojo abre la cotización (solo ver) en una pestaña nueva.
function openQuote(row: PricingInstructivoRow) {
  window.open(router.resolve({ name: "verQuote", params: { id: row.id_quote } }).href, "_blank", "noopener");
}

const emptyText = computed(() => {
  if (loading.value) return "Cargando instructivos...";
  if (message.value) return message.value;
  if (search.value) return "No hay cargas que coincidan con la búsqueda.";
  return `No hay cargas que pasaran a ${tab.value === "OPERATIVO" ? "Operativo" : "Tráfico"} con los filtros elegidos.`;
});
const columns = computed(() => (canOpenQuote ? 12 : 11));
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
            Cargas que pasaron a Operativo o a Tráfico. {{ rangeText }}.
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

    <v-card
      border
      flat
      rounded="lg"
      class="mt-2"
    >
      <div class="pricing-instructivos__toolbar pa-3">
        <v-text-field
          v-model="search"
          label="Buscar quote, expediente, house, cliente o vendedor"
          prepend-inner-icon="mdi-magnify"
          variant="outlined"
          density="compact"
          clearable
          hide-details
          class="pricing-instructivos__search"
        />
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
                House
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
                v-if="canOpenQuote"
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
                <td class="text-center text-no-wrap">
                  {{ row.house }}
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
                  v-if="canOpenQuote"
                  class="text-center"
                >
                  <v-btn
                    icon="mdi-eye-outline"
                    variant="text"
                    size="small"
                    color="primary"
                    :aria-label="`Ver cotización ${row.quote}`"
                    @click="openQuote(row)"
                  />
                </td>
              </tr>
              <tr class="pricing-instructivos__total">
                <td :colspan="10">
                  Total
                </td>
                <td class="text-right text-no-wrap">
                  {{ usd(visibleProfit) }}
                </td>
                <td v-if="canOpenQuote" />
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
