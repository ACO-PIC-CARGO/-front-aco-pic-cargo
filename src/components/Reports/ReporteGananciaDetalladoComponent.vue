<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAppStore } from "@/stores/app";
import { useReportesStore } from "@/stores/reportes";
import axios from "@/api/http";
import type { ApiResponse } from "@/types/api";
import type {
  DetalleExpedienteMes,
  HouseDetalleMaster,
  TotalesMasterGeneralAgrupadoReporte,
} from "@/types/reportes";
import { registeredYears } from "@/utils/operationalReports";
import { usePermissions } from "@/composables/usePermissions";

const appStore = useAppStore();
const route = useRoute();
const appRouter = useRouter();
const reportesStore = useReportesStore();
const canExport = usePermissions().can("ReporteGananciaDetallado", "EXPORTAR");

const year = ref(new Date().getFullYear());
const page = ref(1);
const itemsPerPage = ref(10);
const anios = computed(() => registeredYears(appStore.year));

const elementPorPage = [
  { value: 10, label: "10" },
  { value: 20, label: "20" },
  { value: 25, label: "25" },
  { value: 50, label: "50" },
  { value: 100, label: "100" },
  { value: -1, label: "Todos" },
];
const menuMeses = ref(false);

const mesesSeleccionados = ref([
  "01",
  "02",
  "03",
  "04",
  "05",
  "06",
  "07",
  "08",
  "09",
  "10",
  "11",
  "12",
]);

const mesesTemporales = ref([
  "01",
  "02",
  "03",
  "04",
  "05",
  "06",
  "07",
  "08",
  "09",
  "10",
  "11",
  "12",
]);

const pagina = ref(1);

const meses = [
  {
    value: "01",
    text: "Enero",
  },
  {
    value: "02",
    text: "Febrero",
  },
  {
    value: "03",
    text: "Marzo",
  },
  {
    value: "04",
    text: "Abril",
  },
  {
    value: "05",
    text: "Mayo",
  },
  {
    value: "06",
    text: "Junio",
  },
  {
    value: "07",
    text: "Julio",
  },
  {
    value: "08",
    text: "Agosto",
  },
  {
    value: "09",
    text: "Septiembre",
  },
  {
    value: "10",
    text: "Octubre",
  },
  {
    value: "11",
    text: "Noviembre",
  },
  {
    value: "12",
    text: "Diciembre",
  },
];

const headers = [
  { key: "mes", title: "MES" },
  { key: "exp_codemaster", title: "EXP" },
  { key: "cliente", title: "CLIENTE" },
  { key: "tipo_embarque", title: "TIPO EMBARQUE", align: "center" },
  { key: "total_pr", title: "GANANCIA PRICING (USD)", align: "center" },
  {
    key: "total_op",
    title: "GANANCIA OPERACIONES (USD)",
    align: "center",
  },
] as const;

const todosLosMeses = computed(() => {
  return mesesTemporales.value.length === meses.length;
});

const mesesTexto = computed(() => {
  if (mesesSeleccionados.value.length === 0) {
    return "Ninguno";
  }

  if (mesesSeleccionados.value.length === 12) {
    return "Todos los meses";
  }

  return meses
    .filter((m) => mesesSeleccionados.value.includes(m.value))
    .map((m) => m.text)
    .join(", ");
});
const totalMasterAgrupado = computed(
  () =>
    (reportesStore.totalMasterAgrupado || {
      total_clientes: 0,
      total_expedientes: 0,
      total_op: 0,
      total_pr: 0,
    }) as unknown as TotalesMasterGeneralAgrupadoReporte,
);

const totalMasterPorMes = computed(
  () => (reportesStore.totalMasterPorMes || []) as unknown as DetalleExpedienteMes[],
);
const totalPaginas = computed(() => {
  if (itemsPerPage.value < 0) {
    return 1;
  }
  return Math.ceil(totalMasterPorMes.value.length / itemsPerPage.value);
});

onMounted(() => {
  appStore._getChargeYear();
  const { code_mes, year: queryYear } = route.query;
  console.log("query", route.query);
  if (code_mes && queryYear) {
    mesesSeleccionados.value = [code_mes as string];
    mesesTemporales.value = [code_mes as string];
    year.value = Number(queryYear);
    console.log("year", queryYear);
    recargarFiltro();
    return;
  }
  recargarFiltro();
});

watch(itemsPerPage, () => {
  page.value = 1;
});

async function recargarFiltro(): Promise<void> {
  appStore.spiner = true;
  page.value = 1;
  await Promise.all([
    reportesStore.getTotalesMasterGeneralAgrupado({
      year: year.value,
      mes: mesesSeleccionados.value.join(","),
    }),
    reportesStore.getTotalesMasterGeneralPorMes({
      year: year.value,
      mes: mesesSeleccionados.value.join(","),
    }),
  ]);
  appStore.spiner = false;
}
function toggleMes(value: string): void {
  const index = mesesTemporales.value.indexOf(value);

  if (index === -1) {
    mesesTemporales.value.push(value);
  } else {
    mesesTemporales.value.splice(index, 1);
  }
}

function toggleTodos(): void {
  if (mesesTemporales.value.length === 12) {
    mesesTemporales.value = [];
  } else {
    mesesTemporales.value = meses.map((mes) => mes.value);
  }
}

function cancelarMeses(): void {
  mesesTemporales.value = [...mesesSeleccionados.value];

  menuMeses.value = false;
}

function aplicarMeses(): void {
  mesesSeleccionados.value = [...mesesTemporales.value];

  menuMeses.value = false;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function aplicarFiltros(): void {
  recargarFiltro();
}

function imprimirPDF(): void {
  reportesStore.imprimirReporteGananciaDetallado({
    year: year.value,
    mes: mesesSeleccionados.value.join(","),
  });
}

function volverReporte(): void {
  appRouter.push({
    name: "ReporteGanancia",
  });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function paginaAnterior(): void {
  if (pagina.value > 1) {
    pagina.value--;
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function paginaSiguiente(): void {
  pagina.value++;
}

// Ver detalle (cliente "Varios"): houses del master en un modal
const houseHeaders = [
  { key: "code_house", title: "House" },
  { key: "cliente", title: "Cliente" },
  { key: "peso", title: "Peso (kg)", align: "end" },
  { key: "volumen", title: "Volumen (m³)", align: "end" },
  { key: "carga", title: "Bultos / Contenedores" },
  { key: "puerto_origen", title: "Puerto de origen" },
  { key: "puerto_destino", title: "Puerto de destino" },
] as const;
const detalleDialog = ref(false);
const detalleCargando = ref(false);
const detalleError = ref("");
const detalleExpediente = ref<DetalleExpedienteMes | null>(null);
const detalleHouses = ref<HouseDetalleMaster[]>([]);

async function verDetalle(item: DetalleExpedienteMes): Promise<void> {
  detalleExpediente.value = item;
  detalleHouses.value = [];
  detalleError.value = "";
  detalleDialog.value = true;
  detalleCargando.value = true;
  try {
    const { data } = await axios.get<ApiResponse<HouseDetalleMaster[]>>("obtener_master_houses_detalle", {
      params: { id_master: item.id_master },
    });
    if (data.estadoflag) detalleHouses.value = data.data;
    else detalleError.value = data.mensaje || "No se encontraron los houses de este expediente.";
  } catch (error) {
    console.error("Ver detalle houses:", error);
    detalleError.value = "No se pudo cargar el detalle. Inténtalo de nuevo.";
  } finally {
    detalleCargando.value = false;
  }
}

function cargaHouse(house: HouseDetalleMaster): string {
  if (house.tipo_embarque === "FCL") return house.contenedores || "Sin contenedores";
  return `${formatNumber(house.bultos)} bultos`;
}

function formatNumber(value: unknown): string {
  return Number(value || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function formatMoney(value: unknown): string {
  return Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function shipmentClass(tipo: string): string {
  switch (tipo) {
    case "LCL":
      return "shipment-lcl";

    case "FCL":
      return "shipment-fcl";

    case "AÉREO":
      return "shipment-grupal";

    default:
      return "";
  }
}
</script>

<template>
  <v-container fluid>
    <!-- CONTENEDOR PRINCIPAL -->
    <v-card
      class="main-card"
      flat
    >
      <!-- HEADER -->

      <div class="header-section">
        <v-btn
          variant="text"
          size="small"
          class="back-btn"
          @click="volverReporte"
        >
          <v-icon
            size="small"
            start
          >
            mdi-arrow-left
          </v-icon>
          Volver al reporte general
        </v-btn>
        <h1 class="page-title">
          DETALLE DE EXPEDIENTES
        </h1>

        <!-- MENSAJE INFORMATIVO -->
        <div class="info-message">
          <v-icon size="small">
            mdi-information
          </v-icon>

          <span>
            Los datos mostrados corresponden al año
            <strong>{{ year }}</strong>
            y a los meses seleccionados:
            <strong>{{ mesesTexto }}</strong>.
          </span>
        </div>
      </div>

      <!-- FILTROS -->
      <v-card
        class="filters-card"
        flat
        border
      >
        <v-row
          no-gutters
          class="filters-row align-center"
        >
          <!-- AÑO -->
          <v-col
            cols="12"
            sm="2"
            class="filter-col"
          >
            <label>Año</label>

            <v-select
              item-title="text"
              v-model="year"
              :items="anios"
              density="compact"
              variant="outlined"
              hide-details
              class="filter-input"
              style="max-width: 130px"
              prepend-inner-icon="mdi-calendar-month"
            />
          </v-col>

          <!-- MESES -->
          <v-col
            cols="12"
            sm="3"
            md="2"
            class="filter-col"
          >
            <label>Meses</label>

            <v-menu
              v-model="menuMeses"
              :close-on-content-click="false"
            >
              <template #activator="{ props }">
                <v-btn
                 
                  v-bind="props"
                  variant="outlined"
                  block
                  class="month-selector"
                >
                  <span>
                    Seleccionar meses ({{ mesesSeleccionados.length }})
                  </span>

                  <v-icon
                    size="small"
                    end
                  >
                    mdi-chevron-down
                  </v-icon>
                </v-btn>
              </template>

              <v-card class="">
                <v-list density="compact">
                  <!-- TODOS -->
                  <v-list-item
                    density="compact"
                    @click="toggleTodos"
                  >
                    <v-list-item-action>
                      <v-checkbox
                        :model-value="todosLosMeses"
                        hide-details
                        color="primary"
                      />
                    </v-list-item-action>

                    
                    <v-list-item-title> Todos los meses </v-list-item-title>
                  </v-list-item>

                  <v-divider />

                  <!-- MESES -->
                  <v-list-item
                    v-for="mes in meses"
                    :key="mes.value"
                    density="compact"
                    @click="toggleMes(mes.value)"
                  >
                    <v-list-item-action>
                      <v-checkbox
                        :model-value="mesesTemporales.includes(mes.value)"
                        hide-details
                        color="primary"
                      />
                    </v-list-item-action>

                    
                    <v-list-item-title>
                      {{ mes.text }}
                    </v-list-item-title>
                  </v-list-item>
                </v-list>

                <v-divider />

                <div class="menu-actions">
                  <v-btn
                    variant="text"
                    size="small"
                    @click="cancelarMeses"
                  >
                    Cancelar
                  </v-btn>

                  <v-btn
                    color="primary"
                    size="small"
                    variant="flat"
                    @click="aplicarMeses"
                  >
                    Aplicar
                  </v-btn>
                </div>
              </v-card>
            </v-menu>
          </v-col>

          <v-spacer />

          <!-- IMPRIMIR -->
          <v-col
            cols="6"
            sm="2"
            md="2"
            class="action-col mt-4 mx-10"
          >
            <v-btn
              v-if="canExport"
              variant="outlined"
              block
              class="print-btn"
              @click="imprimirPDF"
            >
              <v-icon
                size="small"
                start
              >
                mdi-printer
              </v-icon>

              Imprimir PDF
            </v-btn>
          </v-col>

          <!-- FILTROS -->
          <v-col
            cols="6"
            sm="2"
            md="2"
            class="action-col mt-4 mx-10"
          >
            <v-btn
              color="primary"
              block
              variant="flat"
              class="apply-filter-btn"
              @click="recargarFiltro()"
            >
              <v-icon
                size="small"
                start
              >
                mdi-filter
              </v-icon>

              Aplicar filtros
            </v-btn>
          </v-col>
        </v-row>
      </v-card>

      <!-- KPIs -->
      <v-row
        class="kpi-row"
        no-gutters
      >
        <!-- EXPEDIENTES -->
        <v-col
          cols="12"
          sm="6"
          md="3"
        >
          <div class="kpi-card">
            <div>
              <v-icon
                color="blue"
                class="mr-5"
                size="50px"
              >
                mdi-folder-open
              </v-icon>
            </div>

            <div class="kpi-content">
              <div class="kpi-label">
                TOTAL
                <br>
                EXPEDIENTES
              </div>

              <div class="kpi-value blue-text">
                {{ totalMasterAgrupado.total_expedientes }}
              </div>
            </div>
          </div>
        </v-col>

        <!-- CLIENTES -->
        <v-col
          cols="12"
          sm="6"
          md="3"
        >
          <div class="kpi-card">
            <div>
              <v-icon
                color="orange"
                class="mr-5"
                size="50px"
              >
                mdi-account-group
              </v-icon>
            </div>

            <div class="kpi-content">
              <div class="kpi-label">
                TOTAL
                <br>
                HOUSES
              </div>

              <div class="kpi-value orange-text">
                {{ totalMasterAgrupado.total_clientes }}
              </div>
            </div>
          </div>
        </v-col>

        <!-- GANANCIA PRICING -->
        <v-col
          cols="12"
          sm="6"
          md="3"
        >
          <div class="kpi-card">
            <div>
              <v-icon
                color="purple"
                class="mr-5"
                size="50px"
              >
                mdi-tag
              </v-icon>
            </div>

            <div class="kpi-content">
              <div class="kpi-label">
                GANANCIA S/ PRICING
              </div>

              <div class="kpi-value purple-text">
                USD {{ formatMoney(totalMasterAgrupado.total_pr) }}
              </div>
            </div>
          </div>
        </v-col>

        <!-- GANANCIA OPERACIONES -->
        <v-col
          cols="12"
          sm="6"
          md="3"
        >
          <div class="kpi-card">
            <div>
              <v-icon
                color="green"
                class="mr-5"
                size="50px"
              >
                mdi-cog
              </v-icon>
            </div>

            <div class="kpi-content">
              <div class="kpi-label">
                GANANCIA S/ OPERACIONES
              </div>

              <div class="kpi-value green-text">
                USD {{ formatMoney(totalMasterAgrupado.total_op) }}
              </div>
            </div>
          </div>
        </v-col>
      </v-row>

      <!-- TABLA -->
      <v-data-table
        :headers="headers"
        :items="totalMasterPorMes"
        class="expedientes-table"
        hide-default-footer
        :page="page"
        :items-per-page="itemsPerPage"
      >
        <template #[`item.mes`]="{ item }">
          <span
            class="month-badge"
            :class="'month-' + item.mesnumero"
          >
            {{ item.mes }}
          </span>
        </template>
        <template #[`item.exp_codemaster`]="{ item }">
          <span class="expediente">
            {{ item.exp_codemaster }}
          </span>
        </template>

        <template #[`item.cliente`]="{ item }">
          <div :class="{ 'py-2': item.cantidad_houses > 1 }">
            <div :class="{ 'font-weight-bold': item.cantidad_houses > 1 }">
              {{ item.cliente }}
            </div>
            <v-btn
              v-if="item.cantidad_houses > 1"
              size="small"
              variant="flat"
              color="primary"
              prepend-icon="mdi-eye-outline"
              class="mt-1"
              @click="verDetalle(item)"
            >
              Ver detalle ({{ item.cantidad_houses }} houses)
            </v-btn>
          </div>
        </template>

        <template #[`item.tipo_embarque`]="{ item }">
          <span
            class="shipment-badge"
            :class="shipmentClass(item.tipo_embarque)"
          >
            {{ item.tipo_embarque }}
          </span>
        </template>

        <template #[`item.total_pr`]="{ item }">
          <span class="money">
            {{ formatMoney(item.total_pr) }}
          </span>
        </template>

        <template #[`item.total_op`]="{ item }">
          <span class="money">
            {{ formatMoney(item.total_op) }}
          </span>
        </template>
      </v-data-table>

      <!-- VER DETALLE: houses del expediente -->
      <v-dialog
        v-model="detalleDialog"
        max-width="1100"
        scrollable
      >
        <v-card>
          <v-card-title class="d-flex align-center flex-wrap ga-2">
            Houses del expediente {{ detalleExpediente?.exp_codemaster }}
            <v-chip
              v-if="detalleExpediente"
              size="small"
              :class="shipmentClass(detalleExpediente.tipo_embarque)"
            >
              {{ detalleExpediente.tipo_embarque }}
            </v-chip>
            <v-spacer />
            <v-btn
              icon="mdi-close"
              variant="text"
              aria-label="Cerrar"
              @click="detalleDialog = false"
            />
          </v-card-title>
          <v-divider />
          <v-card-text>
            <v-alert
              v-if="detalleError"
              type="info"
              variant="tonal"
            >
              {{ detalleError }}
            </v-alert>
            <v-data-table
              v-else
              :headers="houseHeaders"
              :items="detalleHouses"
              :loading="detalleCargando"
              loading-text="Cargando houses..."
              no-data-text="Sin houses"
              :items-per-page="-1"
              hide-default-footer
              density="compact"
            >
              <template #[`item.peso`]="{ item }">
                {{ formatNumber(item.peso) }}
              </template>
              <template #[`item.volumen`]="{ item }">
                {{ formatNumber(item.volumen) }}
              </template>
              <template #[`item.carga`]="{ item }">
                {{ cargaHouse(item) }}
              </template>
            </v-data-table>
          </v-card-text>
          <v-divider />
          <v-card-actions>
            <v-spacer />
            <v-btn
              color="primary"
              variant="text"
              @click="detalleDialog = false"
            >
              Cerrar
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>

      <!-- FOOTER TABLA -->
      <div class="table-footer">
        <div class="showing-text">
          Mostrando
          <strong>
            {{ itemsPerPage < 0 ? "Todos" : Math.min(itemsPerPage * page, totalMasterPorMes.length) }}
          </strong>
          de
          <strong>{{ totalMasterPorMes.length }}</strong>
          expedientes ({{ mesesTexto }} {{ year }})
        </div>

        <div class="pagination-container my-5">
          <v-select
            variant="outlined"
            :items="elementPorPage"
            v-model="itemsPerPage"
            item-title="label"
            label="Mostrar"
            hide-details
            density="compact"
            style="max-width: 150px"
          />
          <v-pagination
            v-model="page"
            :total-visible="10"
            :length="totalPaginas"
            color="#063c79"
          />
        </div>
      </div>

      <!-- TOTAL -->
      <!-- <div class="total-row">
        <div class="total-label">TOTAL ({{ mesesTexto }} {{ year }})</div>

        <div class="total-pricing">
          USD {{ formatMoney(totalMasterAgrupado.total_pr) }}
        </div>

        <div class="total-operaciones">
          USD {{ formatMoney(totalMasterAgrupado.total_op) }}
        </div>
      </div> -->

      <!-- NOTA -->
      <div class="note-box">
        <div class="note-icon">
          <v-icon> mdi-information </v-icon>
        </div>

        <div>
          <div class="note-title">
            Nota:
          </div>

          <div class="note-text">
            Los datos mostrados corresponden al periodo y filtros seleccionados. Los montos están en dólares (USD) e incluyen IGV.
          </div>
        </div>
      </div>
    </v-card>
  </v-container>
</template>

<style scoped>
/* =========================================================
   GENERAL
========================================================= */

.detalle-page {
  min-height: 100vh;
  background: #f5f8fb;
  padding: 20px;
  font-family: "Montserrat", Arial, sans-serif;
  color: #17365d;
}

.main-card {
  /* max-width: 1100px; */
  margin: 0 auto;
  padding: 14px;
  border: 1px solid #e1e8ef;
  background: #ffffff;
  box-shadow: 0 2px 10px rgba(31, 60, 90, 0.04);
}

/* =========================================================
   HEADER
========================================================= */

.header-section {
  position: relative;
  text-align: center;
}

.back-btn {
  position: absolute;
  left: 0;
  top: 0;
  border: 1px solid #dce6ef;
  color: #16447d !important;
  /* font-size: 11px !important; */
  text-transform: none;
}

.page-title {
  margin: 0;
  padding-top: 0;
  color: #123f78;
  font-size: 25px;
  font-weight: 800;
  letter-spacing: -0.5px;
}

.info-message {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 4px auto 12px;
  padding: 7px 14px;
  border-radius: 6px;
  background: #edf6fd;
  color: #24517e;
  /* font-size: 10px; */
}

.info-message .v-icon {
  color: #1565c0;
}

/* =========================================================
   FILTROS
========================================================= */

.filters-card {
  padding: 8px 10px;
  border-color: #dce5ee !important;
  background: #fbfdff;
}

.filters-row {
  min-height: 45px;
}

.filter-col {
  padding-right: 10px;
}

.filter-col label {
  display: block;
  margin-bottom: 3px;
  color: #24446d;
  /* font-size: 10px; */
  font-weight: 700;
}

.filter-input {
  /* font-size: 11px; */
}

.filter-input :deep(.v-field) {
  min-height: 34px !important;
}

.month-selector {
  min-height: 34px !important;
  justify-content: space-between;
  border-color: #cfdbe7 !important;
  color: #274b76 !important;
  font-size: 14px;
  text-transform: none;
}

.print-btn {
  min-height: 34px !important;
  border-color: #d7e1ea !important;
  color: #234773 !important;
  font-size: 14px;
  text-transform: none;
}

.apply-filter-btn {
  min-height: 34px !important;
  background: #073e7d !important;
  font-size: 14px;
  text-transform: none;
}

.months-menu {
  width: 150px;
}

.months-menu .v-list-item {
  min-height: 27px !important;
}

.months-menu .v-list-item__title {
  font-size: 10px;
}

.months-menu .v-input--selection-controls {
  margin: 0;
  padding: 0;
}

.menu-actions {
  display: flex;
  justify-content: flex-end;
  gap: 5px;
  padding: 7px;
}

.menu-actions .v-btn {
  font-size: 10px;
  text-transform: none;
}

.menu-actions .v-btn:last-child {
  background: #074387;
}

/* =========================================================
   KPI
========================================================= */

.kpi-row {
  margin-top: 10px;
  border: 1px solid #dce5ed;
  border-radius: 5px;
  overflow: hidden;
}

.kpi-card {
  display: flex;
  align-items: center;
  min-height: 66px;
  padding: 10px 22px;
  border-right: 1px solid #e0e7ed;
}

.kpi-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  margin-right: 14px;
}

.kpi-icon .v-icon {
  font-size: 35px;
}

.kpi-icon.blue .v-icon {
  color: #0c58bd;
}

.kpi-icon.orange .v-icon {
  color: #f27c00;
}

.kpi-icon.purple .v-icon {
  color: #9612a5;
}

.kpi-icon.green .v-icon {
  color: #087c43;
}

.kpi-label {
  color: #24446d;
  font-size: 9px;
  font-weight: 700;
  line-height: 1.25;
}

.kpi-value {
  margin-top: 3px;
  font-size: 22px;
  font-weight: 800;
  white-space: nowrap;
}

.blue-text {
  color: #0c58bd;
}

.orange-text {
  color: #f27c00;
}

.purple-text {
  color: #8c169b;
}

.green-text {
  color: #087c43;
}

/* =========================================================
   TABLA
========================================================= */

.table-container {
  margin-top: 10px;
  border: 1px solid #dbe4eb;
  border-radius: 5px;
  overflow: hidden;
}

.expedientes-table {
  width: 100%;
}

.expedientes-table :deep(table) {
  width: 100%;
  border-collapse: collapse;
}

.expedientes-table :deep(thead th) {
  height: 37px !important;
  padding: 5px 8px !important;
  background: #063c79 !important;
  border-right: 1px solid rgba(255, 255, 255, 0.25);
  color: #fff !important;
  /* font-size: 9px !important; */
  font-weight: 700 !important;
  text-align: center !important;
  white-space: nowrap;
}

.expedientes-table :deep(tbody td) {
  height: 27px !important;
  padding: 4px 9px !important;
  border-right: 1px solid #e0e6eb;
  border-bottom: 1px solid #e5eaef;
  color: #24446d;
  /* font-size: 9px !important; */
}

.expedientes-table :deep(tbody tr:hover) {
  background: #f6faff;
}

.expediente {
  font-weight: 600;
}

.money {
  text-align: right;
  font-weight: 500;
}

/* =========================================================
   BADGES
========================================================= */

.month-badge {
  display: inline-block;
  min-width: 55px;
  padding: 3px 8px;
  border-radius: 4px;
  /* font-size: 9px; */
  font-weight: 600;
  text-align: center;
}

.month-1 {
  background: #dbeeff;
  color: #1461a7;
}

.month-2 {
  background: #d9f1dc;
  color: #24752f;
}

.month-3 {
  background: #ffe4d0;
  color: #d05d1a;
}

.month-4 {
  background: #e8ddff;
  color: #6842b5;
}

.month-5 {
  background: #fff0b8;
  color: #a67c00;
}

.month-6 {
  background: #d8f3f5;
  color: #14777d;
}

.month-7 {
  background: #ffdce5;
  color: #b52d50;
}

.month-8 {
  background: #e2e4ff;
  color: #4b51a8;
}

.month-9 {
  background: #ffe0b2;
  color: #a85d00;
}

.month-10 {
  background: #dcefdc;
  color: #3d7a42;
}

.month-11 {
  background: #e5e0f5;
  color: #67558f;
}

.month-12 {
  background: #d9edf7;
  color: #28627a;
}

.shipment-badge {
  display: inline-block;
  min-width: 52px;
  padding: 3px 7px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 700;
  text-align: center;
}

.shipment-lcl {
  background: #d9ebff;
  color: #1764a6;
}

.shipment-fcl {
  background: #d9f2d8;
  color: #267230;
}

.shipment-grupal {
  background: #ffe5d3;
  color: #b8581d;
}

/* =========================================================
   TABLE FOOTER
========================================================= */

.table-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 8px;
}

.showing-text {
  color: #315478;
  font-size: 16px;
}

.pagination-container {
  display: flex;
  gap: 3px;
}

.page-btn {
  min-width: 27px !important;
  height: 25px !important;
  padding: 0 !important;
  border: 1px solid #d8e2eb !important;
  color: #234773 !important;
  font-size: 10px !important;
}

.page-btn.active {
  background: #063f7e !important;
  border-color: #063f7e !important;
  color: white !important;
}

/* =========================================================
   TOTAL
========================================================= */

.total-row {
  display: grid;
  grid-template-columns: 1fr 200px 200px;
  min-height: 39px;
  border-radius: 0 0 5px 5px;
  overflow: hidden;
  background: #063f7e;
  color: white;
}

.total-label,
.total-pricing,
.total-operaciones {
  display: flex;
  align-items: center;
  padding: 0 18px;
  font-size: 13px;
  font-weight: 700;
}

.total-pricing,
.total-operaciones {
  justify-content: center;
  border-left: 1px solid rgba(255, 255, 255, 0.25);
}

/* =========================================================
   NOTE
========================================================= */

.note-box {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 16px;
  padding: 8px;
  border: 1px solid #cfddec;
  border-radius: 5px;
  background: #fbfdff;
}

.note-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 29px;
  height: 29px;
  border-radius: 50%;
  background: #e8f2ff;
}

.note-icon .v-icon {
  color: #0a59b3;
  font-size: 20px;
}

.note-title {
  color: #234773;
  font-size: 11px;
  font-weight: 700;
}

.note-text {
  color: #52708e;
  font-size: 8px;
}

/* =========================================================
   RESPONSIVE
========================================================= */

@media (max-width: 800px) {
  .detalle-page {
    padding: 8px;
  }

  .page-title {
    margin-top: 35px;
    font-size: 20px;
  }

  .back-btn {
    position: relative;
    display: block;
    width: fit-content;
  }

  .info-message {
    font-size: 9px;
  }

  .kpi-card {
    border-bottom: 1px solid #e0e7ed;
  }

  .table-container {
    overflow-x: auto;
  }

  .expedientes-table {
    min-width: 850px;
  }

  .table-footer {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  .total-row {
    grid-template-columns: 1fr;
  }

  .total-label,
  .total-pricing,
  .total-operaciones {
    min-height: 35px;
  }

  .total-pricing,
  .total-operaciones {
    border-left: none;
    border-top: 1px solid rgba(255, 255, 255, 0.25);
  }
}

@media print {
  .detalle-page {
    padding: 0;
    background: white;
  }

  .back-btn,
  .filters-card,
  .pagination-container {
    display: none !important;
  }

  .main-card {
    max-width: none;
    border: none;
    box-shadow: none;
  }
}
</style>
