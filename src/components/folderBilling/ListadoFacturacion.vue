<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import axios from "axios";
import { useRouter } from "vue-router";
import { useDisplay } from "vuetify";
import Swal from "sweetalert2";
import CargarFacturaFiscalDialog from "@/components/folderBilling/CargarFacturaFiscalDialog.vue";
import { verArchivoEnModal } from "@/composables/useVisorArchivo";
import { useEnterprisesStore } from "@/stores/enterprises";
import type { EncabezadoTabla, FacturaListado } from "@/types/billing";
import { sessionBranchId } from "@/utils/sesion";
import { hasFailed, request } from "@/utils/request";
import { usePermissions } from "@/composables/usePermissions";

const enterprisesStore = useEnterprisesStore();
const { can, canOpen } = usePermissions();
const router = useRouter();
const { smAndDown, width: displayWidth } = useDisplay();

const search = ref("");
const cargando = ref(false);
const lstFac = ref<FacturaListado[]>([]);
const headers = ref<EncabezadoTabla[]>([
  { title: "Correlativo", key: "correlativo", align: "start", sortable: true },
  { title: "Expediente", key: "code_master", align: "start", sortable: true },
  { title: "Cliente", key: "cliente", align: "start", sortable: true },
  { title: "Origen", key: "pais_origen", align: "start", sortable: true },
  { title: "Destino", key: "pais_destino", align: "start", sortable: true },
  { title: "Shipment", key: "shipment", align: "start", sortable: true },
  { title: "Moneda", key: "symbol", align: "center", sortable: true },
  { title: "Monto", key: "total_monto", align: "end", sortable: true },
  { title: "IGV", key: "total_igv", align: "end", sortable: true },
  { title: "Total", key: "total", align: "end", sortable: true },
  { title: "Estado", key: "estado", align: "center", sortable: true },
  { title: "Factura Fiscal", key: "existe_fiscal", align: "center", sortable: true },
  { title: "Acciones", key: "url", align: "center", sortable: false, nowrap: true },
]);

onMounted(async () => {
  await listadoFacturacion();
  await enterprisesStore.obtenerImpuestoXEmpresa();
  headers.value[8]!.title =
    enterprisesStore.impuesto.nombre_impuesto!;
});

async function listadoFacturacion() {
  cargando.value = true;
  const response = await request<FacturaListado>({ method: "get", url: import.meta.env.VITE_URL_MAIN + "listar_Factura/" + sessionBranchId() });
  if (hasFailed(response)) Swal.fire({ icon: "error", text: response.mensaje });
  lstFac.value = response.estadoflag ? response.data : [];
  cargando.value = false;
}

// ---- Filtros por columna (panel lateral, igual que Pricing): se aplican al pulsar "Filtrar" ----
type CampoFiltro = "correlativo" | "code_master" | "cliente" | "pais_origen" | "pais_destino" | "shipment" | "symbol" | "estado";
const FILTROS: { campo: CampoFiltro; etiqueta: string }[] = [
  { campo: "correlativo", etiqueta: "Correlativo" },
  { campo: "code_master", etiqueta: "Expediente" },
  { campo: "cliente", etiqueta: "Cliente" },
  { campo: "pais_origen", etiqueta: "Origen" },
  { campo: "pais_destino", etiqueta: "Destino" },
  { campo: "shipment", etiqueta: "Shipment" },
  { campo: "symbol", etiqueta: "Moneda" },
  { campo: "estado", etiqueta: "Estado" },
];
const OPCIONES_FISCAL = [
  { title: "Con factura fiscal", value: "SI" },
  { title: "Sin factura fiscal", value: "NO" },
];
interface FiltroFacturas {
  campos: Record<CampoFiltro, string[]>;
  fiscal: "SI" | "NO" | null;
  totalDesde: string | null;
  totalHasta: string | null;
}
function filtroVacio(): FiltroFacturas {
  return {
    campos: { correlativo: [], code_master: [], cliente: [], pais_origen: [], pais_destino: [], shipment: [], symbol: [], estado: [] },
    fiscal: null,
    totalDesde: null,
    totalHasta: null,
  };
}
const copiar = (f: FiltroFacturas): FiltroFacturas => ({ ...f, campos: JSON.parse(JSON.stringify(f.campos)) });
const filtrarFlag = ref(false);
const borrador = ref<FiltroFacturas>(filtroVacio()); // lo que se edita en el panel
const aplicado = ref<FiltroFacturas>(filtroVacio()); // lo que filtra la tabla

const valorTexto = (f: FacturaListado, campo: CampoFiltro) => String(f[campo] ?? "").trim();
// opciones de cada combo: valores únicos del listado, ordenados
const opciones = computed(() => {
  const res = {} as Record<CampoFiltro, string[]>;
  for (const { campo } of FILTROS) {
    const unicos = new Set(lstFac.value.map((f) => valorTexto(f, campo)).filter(Boolean));
    res[campo] = [...unicos].sort((a, b) => (campo === "correlativo" ? b.localeCompare(a) : a.localeCompare(b, "es")));
  }
  return res;
});
const numero = (v: string | null) => (v === null || v === "" ? null : Number(v));
const filtrosActivos = computed(() => {
  const f = aplicado.value;
  return (
    FILTROS.filter(({ campo }) => f.campos[campo].length > 0).length +
    (f.fiscal ? 1 : 0) +
    (numero(f.totalDesde) !== null ? 1 : 0) +
    (numero(f.totalHasta) !== null ? 1 : 0)
  );
});
const facturasFiltradas = computed(() => {
  const f = aplicado.value;
  const desde = numero(f.totalDesde);
  const hasta = numero(f.totalHasta);
  return lstFac.value.filter((fac) => {
    for (const { campo } of FILTROS) {
      const elegidos = f.campos[campo];
      if (elegidos.length && !elegidos.includes(valorTexto(fac, campo))) return false;
    }
    if (f.fiscal && !!fac.existe_fiscal !== (f.fiscal === "SI")) return false;
    const total = Number(fac.total || 0);
    if (desde !== null && total < desde) return false;
    if (hasta !== null && total > hasta) return false;
    return true;
  });
});
function abrirFiltro() {
  borrador.value = copiar(aplicado.value);
  filtrarFlag.value = true;
}
function filtrar() {
  const desde = numero(borrador.value.totalDesde);
  const hasta = numero(borrador.value.totalHasta);
  if (desde !== null && hasta !== null && desde > hasta) {
    Swal.fire({ icon: "warning", text: "El \"Total desde\" no puede ser mayor que el \"Total hasta\"." });
    return;
  }
  aplicado.value = copiar(borrador.value);
  filtrarFlag.value = false;
}
function limpiar() {
  borrador.value = filtroVacio();
  aplicado.value = filtroVacio();
  search.value = "";
  filtrarFlag.value = false;
}

// ---- Buscar (número, cliente, expediente, país...) + paginación propia ----
const pagina = ref(1);
const porPagina = ref(10);
const OPCIONES_POR_PAGINA = [10, 25, 50, 100];
const CAMPOS_BUSQUEDA: (keyof FacturaListado)[] = [
  "correlativo", "code_master", "nro_master", "cliente", "pais_origen", "pais_destino", "shipment", "symbol", "estado", "total",
];
const facturasVisibles = computed(() => {
  const texto = (search.value ?? "").trim().toLocaleUpperCase();
  if (!texto) return facturasFiltradas.value;
  return facturasFiltradas.value.filter((f) =>
    CAMPOS_BUSQUEDA.some((c) => String(f[c] ?? "").toLocaleUpperCase().includes(texto)),
  );
});
const totalPaginas = computed(() => Math.max(1, Math.ceil(facturasVisibles.value.length / porPagina.value)));
const rangoMostrado = computed(() => {
  const total = facturasVisibles.value.length;
  if (!total) return "0";
  const desde = (pagina.value - 1) * porPagina.value + 1;
  return `${desde} – ${Math.min(pagina.value * porPagina.value, total)}`;
});
watch([search, aplicado, porPagina], () => (pagina.value = 1));

function formatoMonto(valor: number | string | null | undefined) {
  return Number(valor || 0).toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
}
const tonoPais = (i: number) => (i === 0 ? "lf__chip--origen" : "lf__chip--destino");

// ---- Exportar: Excel con las facturas que se ven (filtros + búsqueda) ----
const exportando = ref(false);
async function exportar() {
  if (!facturasVisibles.value.length) {
    Swal.fire({ icon: "info", text: "No hay facturas para exportar con los filtros actuales." });
    return;
  }
  exportando.value = true;
  try {
    const hayFiltro = facturasVisibles.value.length !== lstFac.value.length;
    const response = await axios.post(
      import.meta.env.VITE_URL_MAIN + "exportar_facturas",
      { ids: hayFiltro ? facturasVisibles.value.map((f) => f.id) : [] },
      { responseType: "blob" },
    );
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement("a");
    link.href = url;
    link.download = `Lista de Facturas ${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch {
    Swal.fire({ icon: "error", text: "No pudimos generar el Excel. Intenta de nuevo." });
  } finally {
    exportando.value = false;
  }
}

// ---- Expediente: Control de Gastos en otra pestaña ----
function abrirControlGastos(item: FacturaListado) {
  if (!item.id_master) return;
  const { href } = router.resolve({ name: "verControlGasto", params: { id: item.id_master, id_branch: item.id_branch ?? sessionBranchId() } });
  window.open(href, "_blank");
}

// ---- Factura fiscal ----
const puedeExportar = can("lstFacturacion", "EXPORTAR");
const puedeCargarFiscal = can("lstFacturacion", "NUEVO") || can("listControlGastos", "NUEVO");
const esActiva = (f: FacturaListado) => f.estatus === true || f.estatus === 1;
const dialogFiscal = ref(false);
const facturaFiscal = ref<FacturaListado | null>(null);
function abrirCargaFiscal(item: FacturaListado) {
  facturaFiscal.value = item;
  dialogFiscal.value = true;
}
// "2026-12-16T18:53:00" → "16-Dic-2026" (la hora va debajo, como las aprobaciones de Solicitudes de Pago)
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
function formatoFecha(valor: string) {
  const [anio, mes, dia] = valor.slice(0, 10).split("-");
  return `${dia}-${MESES[Number(mes) - 1]}-${anio}`;
}
function verFacturaFiscal(item: FacturaListado) {
  verArchivoEnModal(item.fiscal_url, item.fiscal_nombre || `Factura fiscal de la factura ${item.correlativo}`);
}

function verFactura(url: string) {
  window.open(url);
}

async function anular(data: FacturaListado) {
  const { value: motivo } = await Swal.fire({
    icon: "question",
    title: "Anular factura",
    html: `Vas a anular la factura <b>${data.correlativo}</b> del cliente <b>${data.cliente}</b>. Escribe el motivo.`,
    input: "textarea",
    inputPlaceholder: "Por ejemplo: datos del cliente errados",
    showCancelButton: true,
    confirmButtonText: "Anular factura",
    cancelButtonText: "Cancelar",
    inputValidator: (text) => (text.trim() ? null : "Escribe el motivo de la anulación."),
  });
  if (!motivo) return;

  const response = await request({ method: "put", url: import.meta.env.VITE_URL_MAIN + "anular_factura", data: { id: data.id, motivo } });
  if (!response.estadoflag) {
    Swal.fire({ icon: response.tipomensaje === "TMSGERR" ? "error" : "warning", text: response.mensaje });
    return;
  }
  Swal.fire({ icon: "success", title: "Factura anulada", text: response.mensaje });
  await listadoFacturacion();
}

function verMotivoAnulacion(data: FacturaListado) {
  Swal.fire({ icon: "info", title: `Motivo de anulación de la factura ${data.correlativo}`, text: data.motivo_anulacion! });
}
</script>

<template>
  <div class="lf">
    <div class="lf__head">
      <div>
        <p class="lf__subtitle">
          Consulta y gestiona todas tus facturas de manera rápida y sencilla.
        </p>
      </div>
      <div class="lf__head-actions">
        <v-btn
          v-if="filtrosActivos || search"
          variant="text"
          color="primary"
          prepend-icon="mdi-filter-remove-outline"
          class="lf__btn"
          @click="limpiar"
        >
          Limpiar filtros
        </v-btn>
        <v-btn
          color="#1f6bff"
          variant="flat"
          prepend-icon="mdi-filter-outline"
          class="lf__btn"
          @click="abrirFiltro"
        >
          Filtrar
          <v-badge
            v-if="filtrosActivos"
            :content="filtrosActivos"
            color="white"
            text-color="primary"
            inline
          />
        </v-btn>
        <v-btn
          v-if="puedeExportar"
          variant="outlined"
          prepend-icon="mdi-tray-arrow-down"
          class="lf__btn lf__btn--outline"
          :loading="exportando"
          @click="exportar"
        >
          Exportar
        </v-btn>
      </div>
    </div>

    <v-text-field
      v-model="search"
      placeholder="Buscar por número, cliente o expediente..."
      prepend-inner-icon="mdi-magnify"
      variant="outlined"
      density="compact"
      clearable
      hide-details
      class="lf__buscar"
    />

    <v-card
      class="lf__card"
      elevation="0"
    >
      <v-data-table
        v-model:page="pagina"
        v-model:items-per-page="porPagina"
        :headers="headers"
        :items="facturasVisibles"
        item-value="id"
        :loading="cargando"
        loading-text="Cargando la lista de facturas..."
        :no-data-text="lstFac.length ? 'Ninguna factura coincide con la búsqueda o los filtros. Usa Limpiar filtros para ver todas.' : 'Aún no hay facturas emitidas. Emítelas desde el control de gastos de un master.'"
        hide-default-footer
        class="lf__table"
      >
        <template #[`item.correlativo`]="{ item }">
          <b>{{ item.correlativo }}</b>
        </template>
        <template #[`item.code_master`]="{ item }">
          <div class="lf__exp">
            <span>{{ item.code_master || item.nro_master }}</span>
            <v-btn
              v-if="item.id_master && canOpen('listControlGastos')"
              icon
              variant="text"
              size="x-small"
              color="primary"
              title="Ver el Control de Gastos del expediente (pestaña nueva)"
              aria-label="Ver el Control de Gastos del expediente"
              @click="abrirControlGastos(item)"
            >
              <v-icon size="18">
                mdi-eye-outline
              </v-icon>
            </v-btn>
          </div>
        </template>
        <template #[`item.pais_origen`]="{ item }">
          <span
            v-if="item.pais_origen"
            class="lf__chip"
            :class="tonoPais(0)"
          >{{ item.pais_origen }}</span>
        </template>
        <template #[`item.pais_destino`]="{ item }">
          <span
            v-if="item.pais_destino"
            class="lf__chip"
            :class="tonoPais(1)"
          >{{ item.pais_destino }}</span>
        </template>
        <template #[`item.symbol`]="{ item }">
          <span class="lf__chip lf__chip--origen">{{ item.symbol }}</span>
        </template>
        <template #[`item.total_monto`]="{ item }">
          {{ formatoMonto(item.total_monto) }}
        </template>
        <template #[`item.total_igv`]="{ item }">
          {{ formatoMonto(item.total_igv) }}
        </template>
        <template #[`item.total`]="{ item }">
          <b>{{ formatoMonto(item.total) }}</b>
        </template>
        <template #[`item.estado`]="{ item }">
          <span
            class="lf__estado"
            :class="esActiva(item) ? 'lf__estado--activa' : 'lf__estado--anulada'"
          >
            <span class="lf__dot" />
            {{ esActiva(item) ? "Activa" : "Anulada" }}
          </span>
        </template>
        <template #[`item.existe_fiscal`]="{ item }">
          <div
            v-if="item.existe_fiscal"
            class="lf__aprob"
          >
            <div class="lf__aprobuser">
              {{ item.fiscal_usuario || "—" }}
              <v-btn
                icon
                variant="text"
                size="small"
                color="green-darken-2"
                density="comfortable"
                title="Ver factura fiscal"
                aria-label="Ver factura fiscal"
                :disabled="!item.fiscal_url"
                @click="verFacturaFiscal(item)"
              >
                <v-icon>mdi-eye-outline</v-icon>
              </v-btn>
            </div>
            <span
              v-if="item.fiscal_fecha"
              class="lf__aprobfecha"
            >{{ formatoFecha(item.fiscal_fecha) }}<br>{{ item.fiscal_fecha.slice(11, 16) }}</span>
          </div>
          <v-btn
            v-else-if="esActiva(item) && puedeCargarFiscal"
            size="small"
            variant="tonal"
            color="deep-purple"
            prepend-icon="mdi-tray-arrow-up"
            class="lf__cargar"
            @click="abrirCargaFiscal(item)"
          >
            Cargar factura fiscal
          </v-btn>
          <span
            v-else
            class="lf__muted"
          >Sin factura fiscal</span>
        </template>
        <template #[`item.url`]="{ item }">
          <div class="lf__acciones">
            <v-btn
              icon
              variant="tonal"
              color="red"
              size="small"
              density="comfortable"
              class="lf__accion"
              title="Ver factura (PDF)"
              aria-label="Ver factura (PDF)"
              @click="verFactura(item.url)"
            >
              <v-icon size="20">
                mdi-file-pdf-box
              </v-icon>
            </v-btn>
            <v-btn
              v-if="esActiva(item) && can('lstFacturacion', 'ELIMINAR')"
              icon
              variant="tonal"
              color="red"
              size="small"
              density="comfortable"
              class="lf__accion"
              title="Anular factura"
              aria-label="Anular factura"
              @click="anular(item)"
            >
              <v-icon size="20">
                mdi-cancel
              </v-icon>
            </v-btn>
            <v-btn
              v-if="item.motivo_anulacion"
              icon
              variant="tonal"
              color="grey-darken-1"
              size="small"
              density="comfortable"
              class="lf__accion"
              title="Ver motivo de anulación"
              aria-label="Ver motivo de anulación"
              @click="verMotivoAnulacion(item)"
            >
              <v-icon size="20">
                mdi-comment-text-outline
              </v-icon>
            </v-btn>
          </div>
        </template>
      </v-data-table>

      <div class="lf__footer">
        <span>Mostrando <b>{{ rangoMostrado }}</b> de <b>{{ facturasVisibles.length }}</b> facturas</span>
        <v-spacer />
        <div class="lf__porpagina">
          <span>Items por página:</span>
          <v-select
            v-model="porPagina"
            :items="OPCIONES_POR_PAGINA"
            variant="outlined"
            density="compact"
            hide-details
            class="lf__porpagina-select"
          />
        </div>
        <v-pagination
          v-model="pagina"
          :length="totalPaginas"
          :total-visible="smAndDown ? 3 : 5"
          density="comfortable"
          rounded="lg"
          active-color="#1f6bff"
          class="lf__paginas"
        />
      </div>
    </v-card>

    <v-navigation-drawer
      v-model="filtrarFlag"
      location="right"
      :width="smAndDown ? displayWidth : '40%'"
      temporary
    >
      <v-card elevation="5">
        <v-card-title class="d-flex align-center flex-wrap">
          Filtrar Facturas <v-spacer />
          <v-btn
            variant="text"
            icon
            aria-label="Cerrar"
            @click="filtrarFlag = false"
          >
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-container>
            <v-row>
              <v-col
                v-for="f in FILTROS"
                :key="f.campo"
                cols="12"
                md="6"
                class="py-1"
              >
                <v-autocomplete
                  v-model="borrador.campos[f.campo]"
                  :items="opciones[f.campo]"
                  :label="f.etiqueta"
                  :no-data-text="`No hay ${f.etiqueta.toLowerCase()} con ese texto`"
                  density="compact"
                  multiple
                  chips
                  closable-chips
                  clearable
                />
              </v-col>
              <v-col
                cols="12"
                md="6"
                class="py-1"
              >
                <v-select
                  v-model="borrador.fiscal"
                  :items="OPCIONES_FISCAL"
                  label="Factura fiscal"
                  density="compact"
                  clearable
                />
              </v-col>
              <v-col
                cols="6"
                md="3"
                class="py-1"
              >
                <v-text-field
                  v-model="borrador.totalDesde"
                  label="Total desde"
                  type="number"
                  min="0"
                  density="compact"
                  clearable
                />
              </v-col>
              <v-col
                cols="6"
                md="3"
                class="py-1"
              >
                <v-text-field
                  v-model="borrador.totalHasta"
                  label="Total hasta"
                  type="number"
                  min="0"
                  density="compact"
                  clearable
                />
              </v-col>
            </v-row>
          </v-container>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            class="mx-1"
            color="success"
            @click="filtrar"
          >
            Filtrar
          </v-btn>
          <v-btn
            class="mx-1"
            color="default"
            @click="limpiar"
          >
            Limpiar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-navigation-drawer>

    <CargarFacturaFiscalDialog
      v-model="dialogFiscal"
      :factura="facturaFiscal"
      @guardado="listadoFacturacion"
    />
  </div>
</template>

<style scoped>
.lf {
  padding: 18px 20px;
  background: #f5f7fb;
  color: #0a1f44;
}
.lf__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.lf__subtitle {
  margin: 0;
  color: #5b6b86;
  font-size: 0.9rem;
}
.lf__head-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.lf__btn {
  min-height: 40px;
  border-radius: 10px !important;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: none;
}
.lf__btn--outline {
  border-color: #c9d3e1 !important;
  background: #ffffff;
  color: #0a1f44 !important;
}
.lf__buscar {
  max-width: 540px;
  margin-bottom: 14px;
}
.lf__buscar :deep(.v-field) {
  border-radius: 10px;
  background: #ffffff;
}
.lf__card {
  overflow: hidden;
  border: 1px solid #e3e9f3;
  border-radius: 14px !important;
}
.lf__table :deep(thead th) {
  background: #eef3fb !important;
  color: #0a1f44 !important;
  font-weight: 700 !important;
  white-space: nowrap;
}
.lf__table :deep(tbody td) {
  font-size: 0.85rem;
}
.lf__exp {
  display: flex;
  align-items: center;
  gap: 2px;
  white-space: nowrap;
}
.lf__chip {
  display: inline-block;
  padding: 2px 12px;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
}
.lf__chip--origen {
  background: #e7efff;
  color: #1f4fbf;
}
.lf__chip--destino {
  background: #f1e9ff;
  color: #6a3fc1;
}
.lf__estado {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 12px;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 700;
}
.lf__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}
.lf__estado--activa {
  background: #e6f6ec;
  color: #178a3e;
}
.lf__estado--anulada {
  background: #fdeaea;
  color: #c62828;
}
.lf__aprob {
  font-size: 0.8rem;
  line-height: 1.5;
  text-align: center;
}
.lf__aprobuser {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-weight: 600;
  white-space: nowrap;
}
.lf__aprobfecha {
  display: inline-block;
  margin-top: 2px;
  padding: 2px 10px;
  border-radius: 8px;
  background: #e7efff;
  color: #1e3a8a;
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1.3;
  text-align: center;
}
.lf__cargar {
  border-radius: 8px !important;
  letter-spacing: 0;
  text-transform: none;
}
.lf__muted {
  color: #8a96a8;
  font-size: 12px;
}
.lf__acciones {
  display: inline-flex;
  gap: 6px;
}
.lf__accion {
  border-radius: 8px !important;
}
.lf__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  border-top: 1px solid #e3e9f3;
  color: #3b4a63;
  font-size: 0.85rem;
}
.lf__porpagina {
  display: flex;
  align-items: center;
  gap: 8px;
}
.lf__porpagina-select {
  width: 86px;
}
.lf__porpagina-select :deep(.v-field) {
  border-radius: 10px;
}
.lf__paginas {
  margin: 0;
}
@media (max-width: 600px) {
  .lf {
    padding: 12px;
  }
  .lf__head-actions,
  .lf__head-actions .v-btn {
    flex: 1 1 auto;
  }
}
</style>
