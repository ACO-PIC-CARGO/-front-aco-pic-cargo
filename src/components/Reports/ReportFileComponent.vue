<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useAppStore } from "@/stores/app";
import Swal from "sweetalert2";
import FiltroExpedientesPanel from "../filtros/FiltroExpedientesPanel.vue";
import { filtroExpedientesVacio, paramsControlFile } from "../filtros/filtroExpedientes";
import { useReportesStore } from "@/stores/reportes";
import { reportDay } from "@/utils/operationalReports";
import { usePermissions } from "@/composables/usePermissions";
import type { FiltroExpedientesRaiz } from "@/types/app";
import type {
  ExpedienteMasterReporte,
  ResumenOperador,
} from "@/types/reportes";

defineProps<{
  // statusReport: Boolean,
  statusList?: string;
}>();

const appStore = useAppStore();
const appRouter = useRouter();
const reportesStore = useReportesStore();
const canExport = usePermissions().can("reportsControlFile", "EXPORTAR");

const itemsReportFileAll = computed<ExpedienteMasterReporte[]>(
  () => appStore.itemsReportFileAll,
);

const filterFlag = ref(false);
// mismo panel de filtros que la Lista de Expedientes; por defecto, expedientes operativos abiertos
const filtroInicial = (): FiltroExpedientesRaiz => ({
  ...filtroExpedientesVacio(),
  status_operativo: "0",
  status_administrativo: "2",
});
const filtro = ref<FiltroExpedientesRaiz>(filtroInicial());
// lo último buscado, en el formato del backend (también lo usan los PDF)
const filtroAplicado = ref<Record<string, unknown>>(paramsControlFile(filtro.value));

const headers = [
  { title: "EXP MASTER", key: "datos_expedientes" },
  {
    title: "GENERALES EMBARQUE",
    align: "start",
    key: "datos_embarque",
  },

  { title: "Telex", key: "house_telex" },
  { title: "OPERADOR / FECHAS", key: "datos_operador" },
] as const;
// color de la fila según arrival_status (1 = ya llegó, 2 = llega en 5 días o menos); los demás van sin color
const leyenda = [
  { estado: 1, color: "#FF6B6B", texto: "Ya llegado" },
  { estado: 2, color: "#FDDD0C", texto: "Próximos a llegar (5 días)" },
];
const colorFila = (estado: unknown): string | undefined =>
  leyenda.find((item) => item.estado === Number(estado))?.color;
const loading = ref(false);
const resumenOperador = ref<Record<string, ResumenOperador> | never[]>([]);

// created() {
//   this._getOperador();
// },

onMounted(async () => {
  loading.value = true;
  await appStore._getOperador();
  await appStore._getControlFileAll({ ...filtroAplicado.value });
  await getResumen();
  loading.value = false;
});

function getResumen(): void {
  const data: ExpedienteMasterReporte[] = appStore.itemsReportFileAll;
  const operadoresInfo: Record<string, ResumenOperador> = {};

  // Itera sobre las etiquetas
  data.forEach((etiqueta) => {
    const operador = etiqueta.operador;
    if (!operadoresInfo[operador]) {
      operadoresInfo[operador] = {
        operador: operador,
        totalAbiertas: 0,
        totalCerradas: 0,
        totalFiles: 0,
      };
    }

    operadoresInfo[operador]!.totalFiles++;

    if (etiqueta.statuslock === 1) {
      operadoresInfo[operador]!.totalAbiertas++;
    } else if (etiqueta.statuslock === 0) {
      operadoresInfo[operador]!.totalCerradas++;
    }
  });
  resumenOperador.value = operadoresInfo;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function selectHouse(id: number): void {
  appRouter.push("/home/folderBilling/billControlGastos/" + id);
}
async function refreshReport(): Promise<void> {
  loading.value = true;
  filterFlag.value = true;
  const params = paramsControlFile(filtro.value);
  await appStore._getControlFileAll({ ...params });
  filtroAplicado.value = params;
  await getResumen();
  appStore.reportsDialog = false;
  filterFlag.value = false;
  loading.value = false;
}
async function limpiarFiltros(): Promise<void> {
  filtro.value = filtroInicial();
  await refreshReport();
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function getRowBackground(item: { background: string }): string {
  const backgroundValue = item.background;
  return `background-color: ${backgroundValue};`;
}

const generandoPdf = ref(false);
async function _generatePDF(): Promise<boolean | undefined> {
  if (appStore.itemsReportFileAll.length == 0) {
    Swal.fire({
      icon: "info",
      text: "No hay expedientes para imprimir. Cambia los filtros y busca de nuevo.",
    });
    return false;
  }

  // Versión nueva = diseño del EXPORTAR de Lista de Control de Gastos; detallada = el PDF de siempre.
  const eleccion = await Swal.fire({
    icon: "question",
    title: "¿Qué versión del reporte quieres?",
    text: "Se usan los mismos expedientes y filtros que ves en pantalla.",
    showDenyButton: true,
    showCancelButton: true,
    confirmButtonText: "Versión nueva",
    denyButtonText: "Versión anterior",
    cancelButtonText: "Cancelar",
    denyButtonColor: "#00897B",
  });
  if (eleccion.isDismissed) return;

  generandoPdf.value = true;
  try {
    // los dos PDF imprimen lo filtrado ("Filtros aplicados"): van los nombres de lo elegido
    const operador = (appStore.itemsOperadorList || []).find(
      (item) => String(item.id) === String(filtroAplicado.value.id_operativo ?? ""),
    )?.namelong;
    const filtros = { ...filtroAplicado.value, operador: operador ?? null };
    if (eleccion.isConfirmed) {
      await reportesStore.exportReporteFileNuevo(filtros);
    } else {
      await reportesStore.exportReporteFile(filtros);
    }
  } catch (error) {
    console.error("Generar PDF Control de File:", error);
    Swal.fire({
      icon: "error",
      text: "No se pudo generar el PDF. Recarga la página (F5) e inténtalo de nuevo.",
    });
  } finally {
    generandoPdf.value = false;
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function getColor(color: string): string {
  return `${color} !important`;
}
</script>

<template>
  <div>
    <!-- filtros: mismo panel lateral que la Lista de Expedientes -->
    <v-navigation-drawer
      v-if="appStore.reportsDialog"
      v-model="appStore.reportsDialog"
      location="right"
      width="30%"
      temporary
    >
      <FiltroExpedientesPanel
        v-model="filtro"
        titulo="CONTROL DE FILE"
        :cargando="loading"
        @aceptar="refreshReport()"
        @limpiar="limpiarFiltros()"
        @cerrar="appStore.reportsDialog = false"
      />
    </v-navigation-drawer>
    <v-card elevation="0">
      <v-card-title class="d-flex align-center flex-wrap">
        LISTA DE EXPEDIENTES MASTER's
        <v-btn
          @click="appStore.reportsDialog = !appStore.reportsDialog"
          class="ml-4"
          rounded
          elevation="0"
          color="primary"
          :loading="loading"
        >
          FILTRAR
        </v-btn><v-btn
          v-if="canExport"
          @click="_generatePDF()"
          class="ml-4"
          rounded
          elevation="0"
          color="success"
          prepend-icon="mdi-file-pdf-box"
          :loading="loading || generandoPdf"
        >
          GENERAR PDF
        </v-btn>
        <v-spacer />
        <div class="control-file__legend">
          <span
            v-for="item in leyenda"
            :key="item.texto"
            class="control-file__legend-item"
          >
            <span
              class="control-file__legend-dot"
              :style="{ backgroundColor: item.color }"
            />
            {{ item.texto }}
          </span>
        </div>
      </v-card-title>

      <v-data-table
        :headers="headers"
        :items="itemsReportFileAll"
        item-value="index"
        :loading="loading"
        :items-per-page="-1"
        fixed-header
        disable-sort
        hide-default-footer
        class="div_table__Main"
        height="650"
        density="compact"
      >
        <template #item="{ item }">
          <tr :style="{ backgroundColor: colorFila(item.arrival_status) }">
            <td width="25%">
              <p class="ma-0">
                <b>{{ item.code_master }}</b>

                <!-- <b></b> -->
              </p>
              <p class="ma-0">
                {{ item.modality }} {{ item.shipment }}
              </p>
              <p class="ma-0">
                {{ item.port_begin }}
              </p>
              <p class="ma-0">
                {{ item.port_end }}
              </p>
              <p class="ma-0">
                Salida: {{ reportDay(item.fecha_eta) }}
              </p>
              <p class="ma-0">
                Llegada: {{ reportDay(item.fecha_etd) }}
              </p>
              <p class="ma-0">
                Disponibilidad:{{ reportDay(item.fecha_disponibilidad) }}
              </p>
              <p class="ma-0">
                Incoterms: {{ item.incoterms }}
              </p>
            </td>
            <td width="25%">
              <p class="ma-0">
                Cliente: {{ item.listhouse }}
              </p>
              <p class="ma-0">
                <b>Comentarios:</b>
              </p>
              <p
                class="ma-0"
                v-for="(i, index) in item.comentario"
                :key="index"
              >
                {{ i.fecha }} ({{ i.namelong }}) :
                {{ i.comentario }}
              </p>
            </td>
            <td width="25%">
              <table width="100%">
                <tr
                  v-for="(telex, index) in item.house_telex"
                  :key="index"
                >
                  <td width="80%">
                    {{ telex.nombrecompleto }}
                  </td>
                  <td width="10%">
                    {{ telex.fechaconfirmaciontelex }}
                  </td>
                </tr>
              </table>
              <p />
            </td>
            <td width="25%">
              <p class="ma-0">
                <b>Operador:</b> {{ item.operador }}
              </p>

              <p class="ma-0">
                <b>Fecha Registro:</b> {{ reportDay(item.created) }}
              </p>
              <!-- <p>Ejecutivo de Ventas</p> -->
              <p> <b>N° Manifiesto: </b> {{ item.nro_manifiesto || 'Sin Nro Manifesto' }}</p>
              <!-- <p>Declaración Aduana</p> -->
              <p>
                <b>Canal:</b>
                <span>
                  {{ item.color ? item.color : "N/A" }}
                </span>
              </p>
              <!-- <p class="ma-0">
                Status Expediente Op.:{{
                  item.statuslock == 0 ? "Abierto" : "Cerrado"
                }}
              </p>
              <p class="ma-0">
                Status Expediente Adm.:{{
                  item.statuslockadm == 0 ? "Abierto" : "Cerrado"
                }}
              </p> -->
            </td>
            <v-divider />
          </tr>
        </template>
      </v-data-table>

      <!-- este es el pie de pagina -->
      <v-container class="div__total">
        <v-row>
          <v-col
            cols="12"
            md="3"
          >
            <p>
              Total de Expedientes Master:
              {{ appStore.itemsReportFileAll.length }}
            </p>
          </v-col>

          <v-col
            cols="12"
            md="2"
          >
            <p>
              Total Llegados:
              {{
                itemsReportFileAll.filter((v) => v.arrival_status == 1)
                  .length
              }}
            </p>
            <p>
              Total por Llegar:
              {{
                itemsReportFileAll.filter((v) => v.arrival_status == 2)
                  .length
              }}
            </p>
            <p>
              Total de Otras:
              {{
                itemsReportFileAll.filter((v) => v.arrival_status == 3)
                  .length
              }}
            </p>
          </v-col>

          <v-col
            cols="12"
            md="5"
          >
            <v-table density="compact">
              <template #default>
                <thead>
                  <tr>
                    <th class="text-left">
                      Operador
                    </th>
                    <th class="text-left">
                      Cerradas
                    </th>
                    <th class="text-left">
                      Abiertas
                    </th>
                    <th class="text-left">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(item, index) in resumenOperador"
                    :key="index"
                  >
                    <td>{{ item.operador }}</td>
                    <td>{{ item.totalAbiertas }}</td>
                    <td>{{ item.totalCerradas }}</td>
                    <td>{{ item.totalFiles }}</td>
                  </tr>
                </tbody>
              </template>
            </v-table>
          </v-col>
        </v-row>
      </v-container>
    </v-card>
  </div>
</template>

<style lang="scss" scoped>
.control-file__legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 18px;
  font-size: 15px;
}
.control-file__legend-item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}
.control-file__legend-dot {
  width: 18px;
  height: 18px;
  border-radius: 50%;
}
.div_table__Main p {
  margin: 0px;
  font-size: 13px;
}

.div__total {
  box-shadow: -1px -49px 26px -46px rgba(191, 191, 191, 1);
}

.div__total p {
  margin: 0px;
}
.custom-data-table tbody tr:nth-child(odd) {
  background-color: #e6f7ff; /* Establece el color de fondo azul para las filas impares */
}
.table-data[data-v-02d9b950] {
  background: red;
}
</style>
