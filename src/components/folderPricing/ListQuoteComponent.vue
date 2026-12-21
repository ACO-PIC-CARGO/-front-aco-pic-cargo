<script setup lang="ts">
import { useDisplay } from "vuetify";
import { computed, onMounted, ref, useTemplateRef, watch } from "vue";
import { useRouter } from "vue-router";
import { useAppStore } from "@/stores/app";
import { useDebouncedSearch } from "@/composables/useDebouncedSearch";
import moment from "moment";
import Swal from "sweetalert2";
import axios from "@/api/http";
import GuardarUrlPricing from "../comun/GuardarUrlPricing.vue";
import { usePricingStore } from "@/stores/pricing";
import { useShipmentSubtypeStore } from "@/stores/shipmentSubtype";
import {
  quoteListHeaders,
  showsCallActions,
  rowClickDetail,
  toggledRowDetail,
  type RowDetail,
  showsReturnToSalesAction,
  reloadsAfterPricingRequest,
  showsCancelRequestAction,
  withLastMessage,
} from "@/components/folderPricing/quoteListActions";
import InternalCommunicationThread from "@/components/folderPricing/InternalCommunication/InternalCommunicationThread.vue";
import LastCommentPill from "@/components/folderPricing/LastCommentPill.vue";
import { viewDateFilterBy } from "@/components/folderPricing/quoteListViewDates";
import type { MessageDirection } from "@/components/folderPricing/InternalCommunication/messageLabel";
import { usePermissions } from "@/composables/usePermissions";
import QuoteConsolidationChip from "@/components/quoteConsolidation/QuoteConsolidationChip.vue";
import { useQuoteConsolidationPairs } from "@/components/quoteConsolidation/useQuoteConsolidation";
import { sessionBranchId, sessionUser, sessionUserIdOrEmpty } from "@/utils/sesion";
import QuotePriorityChip from "@/components/folderPricing/QuotePriorityChip.vue";
import PricingRequestButton from "@/components/folderPricing/PricingRequest/PricingRequestButton.vue";
import ReturnQuoteDialog from "@/components/folderPricing/QuoteReturn/ReturnQuoteDialog.vue";
import CancelRequestDialog from "@/components/folderPricing/QuoteCancel/CancelRequestDialog.vue";
import { isApprovedQuote } from "@/utils/quoteApproval";
import { chosenOptionTitle } from "@/utils/selectOptions";
import type { ApiResponse } from "@/types/api";
import type { RegistroConUrlCarpeta } from "@/types/archivos";
import type {
  CotizacionListado,
  FormNotaLlamada,
  HouseDisponible,
  HouseListado,
} from "@/types/cotizacion";

// celular / tablet: tablas en tarjetas y modales a pantalla completa
const { smAndDown } = useDisplay();

withDefaults(
  defineProps<{ filtrosSeleccionados?: Record<string, unknown> }>(),
  { filtrosSeleccionados: () => ({}) },
);

const router = useRouter();
const appStore = useAppStore();
const pricingStore = usePricingStore();
const shipmentSubtypeStore = useShipmentSubtypeStore();
const { can } = usePermissions();
const consolidationPairs = useQuoteConsolidationPairs("pricing");
watch(
  () => pricingStore.listQuotes,
  (quotes) => void consolidationPairs.load(quotes.flatMap((quote) => (quote.id ? [quote.id] : []))),
  { immediate: true },
);
const itemsPerPageOptions = [10, 15, 20, 50, 100];
const pageCount = computed(() => Math.max(1, Math.ceil(pricingStore.totalregistro / pricingStore.limit)));
const quoteRange = computed(() => {
  const total = pricingStore.totalregistro;
  if (!total) return "0-0 de 0";
  const start = (pricingStore.pagina - 1) * pricingStore.limit + 1;
  return `${start}-${Math.min(pricingStore.pagina * pricingStore.limit, total)} de ${total}`;
});

const dialogUrl = ref(false);
const search = ref("");
const masterEditar = ref<RegistroConUrlCarpeta>({});
const url_folderonedrive = ref<string | null>(null);
const id_status = ref<number | string | null>(null);
const comentario = ref("");
const dialogRegistroNotaLlamada = ref(false);
const callQuoteApproved = ref(false);
const savingCall = ref(false);
const expanded = ref<CotizacionListado[]>([]);
const singleExpand = true;
const loading = ref(false);
const loading3 = ref(false);
const dialog = ref(false);
const fromData = ref<FormNotaLlamada>({
  date: moment().format("YYYY-MM-DD"),
  descripcion: "",
  identities: sessionUserIdOrEmpty(),
});
const aprobarflag = ref(false);
const modalEnlazarHouse = ref(false);
const housesDisponibles = ref<HouseDisponible[]>([]);
const loadingHouses = ref(false);
const quoteSeleccionada = ref<CotizacionListado | null>(null);
const headersHouses = [
  { title: "Código House", key: "codigo" },
  { title: "Master", key: "master" },
  { title: "Cliente", key: "cliente" },
  { title: "Origen", key: "origen" },
  { title: "Destino", key: "destino" },
  { title: "Acciones", key: "actions", sortable: false },
] as const;
const cabCotizaciones = [
  {
    key: "acciones",
    title: "",
    align: "center",
    groupable: true,
    estado: true,
  },
  {
    key: "priority_name",
    title: "PRIORIDAD",
    align: "center",
    sortable: false,
  },
  {
    key: "created",
    title: "FECHA CREACIÓN",
    align: "center",
    groupable: true,
    estado: true,
    dataType: "Date",
  },
  // {
  //   value: "recibidocotizacion",
  //   text: "RECIBIDO COTIZACION EN PRICING",
  //   align: "center",
  //   groupable: true,
  //   estado: true,
  // },
  // {
  //   value: "enviadocliente",
  //   text: "ENVIADO AL CLIENTE",
  //   align: "center",
  //   groupable: true,
  //   estado: true,
  // },
  {
    key: "status",
    title: "ESTATUS",
    align: "center",
    groupable: true,
    estado: true,
  },

  {
    key: "codigo",
    title: "NÚMERO DE COTIZACIÓN",
    align: "center",
    groupable: true,
    estado: true,
  },
  {
    key: "pricing",
    title: "EJECUTIVO PRICING",
    align: "center",
    groupable: true,
    estado: true,
  },
  {
    key: "ejecutivo_ventas",
    title: "EJECUTIVO VENTAS",
    align: "center",
    groupable: true,
    estado: true,
  },
  {
    key: "nombres",
    title: "CLIENTE",
    align: "center",
    groupable: true,
    estado: true,
  },
  {
    key: "telefono",
    title: "TÉLEFONO",
    align: "center",
    groupable: true,
    estado: true,
  },
  {
    key: "sentido",
    title: "SENTIDO",
    align: "center",
    groupable: true,
    estado: true,
  },
  {
    key: "tipo_de_carga",
    title: "T. C.",
    align: "center",
    groupable: true,
    estado: true,
  },
  {
    key: "subtipo_embarque",
    title: "SUB TIPO",
    align: "center",
    groupable: true,
    estado: true,
  },
  {
    key: "incoterms",
    title: "INCOTERMS",
    align: "center",
    groupable: true,
    estado: true,
  },
  {
    key: "origen",
    title: "ORIGEN",
    align: "center",
    groupable: true,
    estado: true,
  },
  {
    key: "destino",
    title: "DESTINO",
    align: "center",
    groupable: true,
    estado: true,
  },
  {
    key: "marketing",
    title: "MARKETING",
    align: "center",
    groupable: true,
    estado: true,
  },
  {
    key: "fechaemisionpdf",
    title: "FECHA ENVIADO A CLIENTE",
    align: "center",
  },
] as const;

const returningQuoteId = ref<number | null>(null);
async function onQuoteReturned() {
  returningQuoteId.value = null;
  await pricingStore.reloadQuoteList();
}
const cancellingQuoteId = ref<number | null>(null);
async function onRequestCancelled() {
  cancellingQuoteId.value = null;
  await pricingStore.reloadQuoteList();
}
const NO_DATA_TEXTS = {
  "": "No hay cotizaciones en este rango. Cambia las fechas o limpia los filtros.",
  pending_send: "No hay cotizaciones pendientes en esas fechas. Amplía las fechas en el filtro.",
  sent_to_client: "No hay cotizaciones enviadas al cliente en esas fechas. Amplía las fechas en el filtro.",
  returned: "No hay solicitudes retornadas a Ventas por corregir.",
} as const;
const noDataText = computed(() => NO_DATA_TEXTS[pricingStore.pricingView]);
const viewDates = computed(() => viewDateFilterBy(pricingStore.pricingView));
const rowDetail = ref<RowDetail>(rowClickDetail(pricingStore.pricingView));
const cellDetail = computed(() => rowClickDetail(pricingStore.pricingView));
const headersCotizaciones = computed(() => quoteListHeaders(pricingStore.pricingView, cabCotizaciones));
const visibleColumns = computed(() => new Set(headersCotizaciones.value.map((header) => header.key)));
function onThreadMessageSent(item: CotizacionListado, message: { direction: MessageDirection; body: string }) {
  Object.assign(item, withLastMessage(item, message));
}
async function onPricingRequested(item: CotizacionListado, note: string | null) {
  if (reloadsAfterPricingRequest(pricingStore.pricingView)) {
    await pricingStore.reloadQuoteList();
    return;
  }
  item.pricing_request_blocked = true;
  item.last_pricing_request_at = moment().format("DD/MM/YYYY HH:mm");
  if (note) onThreadMessageSent(item, { direction: "sales_to_pricing", body: note });
}
// filtro: {
//   idmarketing: null,
//   idstatus: null,
//   identities: null,
//   idmodality: null,
//   idshipment: null,
//   idincoterm: null,
//   fechainicio: null,
//   fechafin: null,
//   estado: "activo",
// },
const quote = ref<CotizacionListado | null>(null);
const id_master_recibidocotizacion = ref<number | string>("");
const id_master_enviadocliente = ref<number | string>("");
const fecha_enviocliente = ref("");
const nuevoexpediente = ref(true);
const id_exp = ref<number | string>("");
let fecha_validez: string | undefined;
const frmEstado = useTemplateRef("frmEstado");
const detallenota = useTemplateRef("detallenota");
const frmAprobar = useTemplateRef("frmAprobar");

function mostrarBoton(item: CotizacionListado) {
  return item.statusmain != 0 && !isApprovedQuote(item);
}
function formatearFecha(fecha: string | null | undefined) {
  if (!fecha) return "";

  return moment(fecha).format("YYYY-MMM-DD").toUpperCase();
}
pricingStore.search = "";
pricingStore.pagina = 1;
const buscar = useDebouncedSearch((texto: string) => {
  pricingStore.search = texto;
}, 500);

async function cambiarPagina() {
  appStore.spiner = true;
  await pricingStore.getListQuote();
  appStore.spiner = false;
}
function cambiarItemsPorPagina(limit: number) {
  pricingStore.limit = limit;
  pricingStore.pagina = 1;
}
async function limpiar() {
  appStore.spiner = true;
  pricingStore.resetQuoteFilter();
  await pricingStore.reloadQuoteList();
  pricingStore.filtrarQuoteFlag = false;
  appStore.spiner = false;
}
function displayMarketing(item: CotizacionListado) {
  // Prefer server-provided friendly name if present
  if (item.marketing) return item.marketing;
  const id = item.id_marketing || item.idmarketing || item.idMarketing;
  if (!id) return "";
  const m = (pricingStore.listMarketing || []).find(
    (v) => String(v.id) === String(id),
  );
  return m ? m.name : "";
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function fecha(fecha: string) {
  moment.locale("es");
  const newFecha = moment(fecha).format("YYYY-MMM-DD HH:mm");
  return newFecha;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function clickRow(item: CotizacionListado, event: { isExpanded: boolean }) {
  if (event.isExpanded) {
    const index = expanded.value.findIndex((i) => i === item);
    expanded.value.splice(index, 1);
  } else {
    expanded.value.push(item);
  }
}
function toggleRowDetail(item: CotizacionListado, detail: RowDetail) {
  const next = toggledRowDetail({ rows: expanded.value, detail: rowDetail.value }, item, detail);
  expanded.value = next.rows;
  rowDetail.value = next.detail;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function to_direct({ url }: { url: string }) {
  window.open(url, "_blank");
}
function abrirCaperta(item: CotizacionListado) {
  console.log("item:", item);
  masterEditar.value = { ...item } as RegistroConUrlCarpeta;
  url_folderonedrive.value = "";
  dialogUrl.value = true;
  // window.open(url, "_blank");
}
async function cerrarDialog() {
  console.log("llegó");
  dialogUrl.value = false;
  appStore.spiner = true;
  await pricingStore.getListQuote();
  appStore.spiner = false;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function excelListadoQuote() {
  loading3.value = true;
  await pricingStore.exportarExcelListadoQuote().catch((e) => {
    console.error(e);
  });
  loading3.value = false;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function imprimirListMercadeo() {
  loading.value = true;
  await pricingStore.imprimirMercadeo().catch((e) => {
    console.error(e);
  });
  loading.value = false;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function abrirModal(selected: CotizacionListado) {
  quote.value = selected;
  id_master_recibidocotizacion.value = selected.id_master_recibidocotizacion!;
  id_master_enviadocliente.value = selected.id_master_enviadocliente!;
  fecha_enviocliente.value = selected.fecha_enviocliente!;
  dialog.value = true;
}
async function updateQuoteRecibidoEnviado() {
  if ((await frmEstado.value!.validate()).valid) {
    appStore.spiner = true;
    const data = {
      id: quote.value!.id,
      id_master_recibidocotizacion: id_master_recibidocotizacion.value,
      id_master_enviadocliente: id_master_enviadocliente.value,
      fecha_enviocliente: fecha_enviocliente.value,
      id_status: id_status.value,
      comentario: comentario.value,
      id_pricing: sessionUser().id,
    };
    await pricingStore.actualizarQuoteRecibidoEnviado(data);
    await pricingStore.getListQuote();
    dialog.value = false;
    appStore.spiner = false;
    frmEstado.value!.reset();
  }
}
function registrarLlamada(item: CotizacionListado) {
  expanded.value = [item];
  rowDetail.value = "calls";
  fromData.value = {
    date: moment().format("YYYY-MM-DD"),
    descripcion: "",
    identities: sessionUserIdOrEmpty(),
  };
  pricingStore.id = item.id!;
  id_status.value = item.statusquote!;
  callQuoteApproved.value = isApprovedQuote(item);
  dialogRegistroNotaLlamada.value = true;
}
async function guardarNota() {
  if (savingCall.value || !(await detallenota.value!.validate()).valid) return;
  savingCall.value = true;
  const saved = await pricingStore.guardarNotaQuote({
    id_quote: pricingStore.id,
    id_operador: fromData.value.identities,
    comentario: fromData.value.descripcion,
    fecha: fromData.value.date,
    id_status: id_status.value,
  });
  savingCall.value = false;
  if (!saved) return;
  dialogRegistroNotaLlamada.value = false;
  appStore.spiner = true;
  await pricingStore.reloadQuoteList();
  appStore.spiner = false;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function abrirModalAprobar({ item: item }: { item: CotizacionListado }) {
  quote.value = item;
  nuevoexpediente.value = true;
  id_exp.value = "";
  Swal.fire({
    icon: "question",
    iconColor: "red",
    text: "¿Desea crear un nuevo expediente o seleccionar uno registrado?",
    showConfirmButton: true,
    confirmButtonText: "CREAR NUEVO EXPEDIENTE",
    showDenyButton: true,
    denyButtonText: "SELECCIONAR EXPEDIENTE",
    showCancelButton: true,
    cancelButtonText: "CERRAR",
    allowOutsideClick: false,
  }).then(async (res) => {
    if (res.isConfirmed) {
      Swal.fire({
        icon: "warning",
        title: "Fecha de Validez de la Cotización",
        html: '<input type="date" id="swal-input1" class="swal2-input">',
        allowOutsideClick: false,
        confirmButtonText: "ACEPTAR",
        showCancelButton: true,
        cancelButtonText: "CANCELAR",
        preConfirm: () => {
          const dateInput = (document.getElementById("swal-input1") as HTMLInputElement).value;
          if (!dateInput) {
            Swal.showValidationMessage("La fecha de validez es requerida");
          } else {
            const selectedDate = moment(dateInput, "YYYY-MM-DD"); // Parsea la fecha ingresada
            const currentDate = moment(); // Obtiene la fecha actual

            if (selectedDate.isSameOrBefore(currentDate)) {
              Swal.showValidationMessage(
                "La fecha debe ser mayor que la fecha actual",
              );
            } else {
              return dateInput;
            }
          }
        },
      }).then(async (res) => {
        fecha_validez = res.value;
        if (res.isConfirmed) {
          Swal.fire({
            icon: "info",
            title: "Aprobando Cotizacion",
            timerProgressBar: true,
            allowOutsideClick: false,
            timer: null as unknown as number,
            didOpen: () => {
              Swal.showLoading();
            },
          });
          await pricingStore.aprobarCotizacion({
            id_quote: quote.value!.id,
            nuevoexpediente: true,
            id_exp: id_exp.value,
            fecha_validez: fecha_validez,
          });
          appStore.spiner = true;
          await pricingStore.getListQuote();
          appStore.spiner = false;
        }
      });
    }
    if (res.isDenied) {
      nuevoexpediente.value = false;
      aprobarflag.value = true;
    }
  });
}

async function aprobar() {
  if ((await frmAprobar.value!.validate()).valid) {
    Swal.fire({
      icon: "info",
      title: "Aprobando Cotizacion",
      timerProgressBar: true,
      allowOutsideClick: false,
      timer: null as unknown as number,
      didOpen: () => {
        Swal.showLoading();
      },
    });
    await pricingStore.aprobarCotizacion({
      id_quote: quote.value!.id,
      nuevoexpediente: nuevoexpediente.value,
      id_exp: id_exp.value,
      fecha_validez: fecha_validez,
    });
    appStore.spiner = true;
    await pricingStore.getListQuote();
    aprobarflag.value = false;
    appStore.spiner = false;
  }
}

function ira(ruta: string, id: number | undefined) {
  router.push({
    name: ruta,
    params: {
      id: id,
    },
  });
  // setTimeout(() => {
  //   window.location.reload();
  // }, 100);
}

async function eliminar(id: number | undefined, codigo: string | undefined) {
  const result = await Swal.fire({
    title: "ADVERTENCIA",
    text: "DESEA ELIMINAR LA COTIZACIÓN CON CÓDIGO: " + codigo,
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "ACEPTAR",
    cancelButtonText: "CANCELAR",
    reverseButtons: false,
  });
  if (!result.isConfirmed) return;
  await pricingStore.eliminarRegistro(id!);
  appStore.spiner = true;
  await pricingStore.reloadQuoteList();
  appStore.spiner = false;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function abrirModalEnlazarHouse(selected: CotizacionListado) {
  quoteSeleccionada.value = selected;
  modalEnlazarHouse.value = true;
  loadingHouses.value = true;
  try {
    const id_branch = sessionBranchId();
    const response = await axios.get<ApiResponse<HouseListado[]>>(
      import.meta.env.VITE_URL_MAIN + "listado_houses",
      {
        params: {
          id_branch,
        },
        headers: {},
      },
    );
    console.log("✅ Houses disponibles:", response.data);
    const allHouses = response.data.data || [];
    const housesFiltrados = allHouses.filter(
      (house) =>
        !house.id_cot || house.id_cot === 0 || house.id_cot === "0",
    );

    // Mapear los campos del backend a los que espera el frontend
    housesDisponibles.value = housesFiltrados.map((house) => ({
      id: house.id,
      codigo: house.code_house || house.code_master || "N/A",
      master: house.nro_house || house.nro_hbl || "N/A",
      cliente: house.nameconsigner || "Sin cliente",
      origen: house.nameportbegin || "N/A",
      destino: house.nameportend || "N/A",
    }));
    sessionStorage.setItem("auth-token", response.data.token!);
  } catch (error) {
    console.error("❌ Error al cargar houses:", error);
    Swal.fire({
      icon: "error",
      title: "Error",
      text: "No se pudieron cargar los Houses disponibles",
    });
  } finally {
    loadingHouses.value = false;
  }
}
async function enlazarHouse(house: HouseDisponible) {
  const result = await Swal.fire({
    title: "¿Confirmar enlace?",
    text: `¿Desea enlazar el House ${house.codigo} a la cotización ${quoteSeleccionada.value!.codigo}?`,
    icon: "question",
    showCancelButton: true,
    confirmButtonText: "Sí, enlazar",
    cancelButtonText: "Cancelar",
  });

  if (!result.isConfirmed) return;

  try {
    const response = await axios.post<ApiResponse & { statusBol?: boolean }>(
      import.meta.env.VITE_URL_MAIN + "link_house_quote",
      {
        id_house: house.id,
        id_quote: quoteSeleccionada.value!.id,
      },
      {
        headers: {},
      },
    );

    sessionStorage.setItem("auth-token", response.data.token!);

    if (response.data.statusBol) {
      Swal.fire({
        icon: "success",
        title: "Éxito",
        text: "House enlazado exitosamente a la cotización",
      });
      modalEnlazarHouse.value = false;
      // Recargar la lista de houses disponibles si se quiere seguir enlazando
      // this.abrirModalEnlazarHouse(this.quoteSeleccionada);
    }
  } catch (error) {
    console.error("❌ Error al enlazar house:", error);
    Swal.fire({
      icon: "error",
      title: "Error",
      text: "No se pudo enlazar el House a la cotización",
    });
  }
}

onMounted(async () => {
  appStore.mainTitle = "LISTADO DE COTIZACIONES";
  // await this.getListQuote();

  // await this.cargarMaster({
  //   idsentido: "",
  //   idtipocarga: "",
  //   idincoterms: "",
  // });
});
</script>

<template>
  <v-container fluid>
    <v-row>
      <!-- <v-col cols="12" class="py-1">
        <span>Filtros Seleccionado:</span>
      </v-col> -->

      <v-col
        cols="12"
        class="mt-3 clsFiltro"
      >
        <div class="applied-filters-header d-flex flex-wrap align-center ga-16">
          <h2 class="text-headline-small ma-0">
            Filtros Aplicados
          </h2>
          <v-btn
            data-testid="clear-applied-filters"
            color="default"
            variant="outlined"
            size="small"
            prepend-icon="mdi-filter-remove"
            @click="limpiar()"
          >
            Limpiar Filtro
          </v-btn>
        </div>
        <v-divider class="applied-filters-divider" />
        <div
          data-testid="applied-filters-hint"
          class="applied-filters-hint"
        >
          <span class="applied-filters-hint__icon">
            <v-icon
              icon="mdi-information-variant"
              color="white"
              size="30"
            />
          </span>
          <div class="applied-filters-hint__text">
            Las fechas mostradas son solo de visualización.<br>
            Si deseas filtrar por estos u otros criterios, haz clic en el botón <b>Filtrar</b>.
          </div>
          <v-btn
            class="applied-filters-hint__btn"
            color="#1565c0"
            variant="elevated"
            size="large"
            rounded="lg"
            prepend-icon="mdi-filter"
            @click="pricingStore.filtrarQuoteFlag = true"
          >
            Filtrar / Reporte
          </v-btn>
        </div>
        <v-row>
          <v-col
            v-if="viewDates"
            cols="12"
            md="8"
            class="py-1"
          >
            <v-row>
              <v-col
                cols="12"
                sm="6"
                class="clsFechaPor"
              >
                <v-text-field
                  :model-value="viewDates"
                  label="Fecha Por"
                  readonly
                  hide-details
                  density="compact"
                  variant="outlined"
                  prepend-icon="mdi-calendar-month"
                />
              </v-col>
              <v-col
                cols="12"
                sm="3"
              >
                <v-text-field
                  prepend-inner-icon="mdi-calendar-month"
                  :model-value="formatearFecha(pricingStore.filtro.view_date_from) || 'Sin límite'"
                  density="compact"
                  readonly
                  hide-details
                  variant="outlined"
                  label="Desde"
                />
              </v-col>
              <v-col
                cols="12"
                sm="3"
              >
                <v-text-field
                  prepend-inner-icon="mdi-calendar-month"
                  :model-value="formatearFecha(pricingStore.filtro.view_date_to) || 'Sin límite'"
                  density="compact"
                  readonly
                  hide-details
                  variant="outlined"
                  label="Hasta"
                />
              </v-col>
            </v-row>
          </v-col>
          <v-col
            v-if="!viewDates || pricingStore.filtro.fechainicio || pricingStore.filtro.fechafin"
            cols="12"
            md="6"
            class="py-1"
          >
            <v-row>
              <v-col
                cols="12"
                sm="4"
                class="clsFechaPor"
              >
                <v-text-field
                  model-value="Fecha Creación"
                  label="Fecha Por"
                  readonly
                  hide-details
                  density="compact"
                  variant="outlined"
                  prepend-icon="mdi-calendar-month"
                />
              </v-col>

              <v-col
                cols="12"
                sm="4"
              >
                <v-text-field
                  prepend-inner-icon="mdi-calendar-month"
                  :model-value="
                    formatearFecha(pricingStore.filtro.fechainicio)
                  "
                  density="compact"
                  readonly
                  hide-details
                  variant="outlined"
                  label="Desde"
                  id="frmFechaDesde"
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-text-field
                  prepend-inner-icon="mdi-calendar-month"
                  :model-value="formatearFecha(pricingStore.filtro.fechafin)"
                  density="compact"
                  readonly
                  hide-details
                  variant="outlined"
                  label="Hasta"
                />
              </v-col>
            </v-row>
          </v-col>
          <v-col
            cols="12"
            md="6"
            class="py-1"
            v-if="
              pricingStore.filtro.fechaemisiondesde ||
                pricingStore.filtro.fechaemisionhasta
            "
          >
            <v-row>
              <v-col
                cols="12"
                sm="4"
                class="clsFechaPor"
              >
                <v-text-field
                  model-value="Fecha Envíado"
                  label="Fecha Por"
                  readonly
                  hide-details
                  variant="outlined"
                  density="compact"
                  prepend-icon="mdi-calendar-month"
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-text-field
                  prepend-inner-icon="mdi-calendar-month"
                  :model-value="
                    formatearFecha(
                      pricingStore.filtro.fechaemisiondesde,
                    )
                  "
                  density="compact"
                  readonly
                  hide-details
                  variant="outlined"
                  label="Desde"
                />
              </v-col>
              <v-col
                cols="12"
                sm="4"
              >
                <v-text-field
                  prepend-inner-icon="mdi-calendar-month"
                  :model-value="
                    formatearFecha(
                      pricingStore.filtro.fechaemisionhasta,
                    )
                  "
                  density="compact"
                  readonly
                  hide-details
                  variant="outlined"
                  label="Hasta"
                />
              </v-col>
            </v-row>
          </v-col>

          <v-col
            cols="12"
            md="2"
            class="py-1"
            v-if="pricingStore.filtro.id_marketing"
          >
            <v-autocomplete
              :items="pricingStore.listMarketing"
              label="Tipo de Marketing"
              density="compact"
              readonly
              hide-details
              variant="outlined"
              item-title="name"
              item-value="id"
              v-model="pricingStore.filtro.id_marketing"
            />
          </v-col>
          <v-col
            cols="12"
            md="2"
            class="py-1"
            v-if="pricingStore.filtro.id_status"
          >
            <v-autocomplete
              auto-select-first
              :items="pricingStore.listQuoteStatusFilter"
              label="Estado de la Cotización"
              density="compact"
              readonly
              hide-details
              variant="outlined"
              item-title="name"
              item-value="id"
              v-model="pricingStore.filtro.id_status"
            />
          </v-col>
          <v-col
            cols="12"
            md="2"
            class="py-1"
            v-if="pricingStore.filtro.id_pricing"
          >
            <v-autocomplete
              :items="pricingStore.listEjecutivo"
              label="Pricing."
              density="compact"
              readonly
              hide-details
              variant="outlined"
              item-title="nombrecompleto"
              item-value="id"
              v-model="pricingStore.filtro.id_pricing"
            >
              <template #selection="{ internalItem }">
                {{ chosenOptionTitle(internalItem) }}
              </template>
            </v-autocomplete>
          </v-col>
          <v-col
            cols="12"
            md="2"
            class="py-1"
            v-if="pricingStore.filtro.id_entities"
          >
            <v-autocomplete
              :items="pricingStore.listEjecutivo"
              label="Ejecutivo."
              density="compact"
              readonly
              hide-details
              variant="outlined"
              item-title="nombrecompleto"
              item-value="id"
              v-model="pricingStore.filtro.id_entities"
            >
              <template #selection="{ internalItem }">
                {{ chosenOptionTitle(internalItem) }}
              </template>
            </v-autocomplete>
          </v-col>
          <v-col
            cols="12"
            md="2"
            class="py-1"
            v-if="pricingStore.filtro.id_modality"
          >
            <v-autocomplete
              :items="pricingStore.listModality"
              label="Sentido"
              v-model="pricingStore.filtro.id_modality"
              density="compact"
              readonly
              hide-details
              variant="outlined"
              item-title="name"
              item-value="id"
            />
          </v-col>
          <v-col
            cols="12"
            md="2"
            class="py-1"
            v-if="pricingStore.filtro.id_shipment"
          >
            <v-autocomplete
              :items="pricingStore.listShipment"
              label="Tipo Embarque"
              density="compact"
              readonly
              hide-details
              variant="outlined"
              item-title="embarque"
              item-value="id"
              v-model="pricingStore.filtro.id_shipment"
            />
          </v-col>
          <v-col
            cols="12"
            md="2"
            class="py-1"
            v-if="pricingStore.filtro.id_shipment_subtype"
          >
            <v-autocomplete
              :items="shipmentSubtypeStore.subtypes"
              label="Sub tipo de embarque"
              density="compact"
              readonly
              hide-details
              variant="outlined"
              item-title="name"
              item-value="id"
              v-model="pricingStore.filtro.id_shipment_subtype"
            />
          </v-col>
          <v-col
            cols="12"
            md="2"
            class="py-1"
            v-if="pricingStore.filtro.id_incoterm"
          >
            <v-autocomplete
              :items="pricingStore.listIncoterms"
              label="Incoterm"
              density="compact"
              readonly
              hide-details
              variant="outlined"
              item-title="name"
              item-value="id"
              v-model="pricingStore.filtro.id_incoterm"
            />
          </v-col>
        </v-row>
      </v-col>

      <v-col
        cols="12"
        lg="4"
        xl="4"
      >
        <v-text-field
          placeholder="Buscar..."
          label="Buscar"
          v-model="search"
          append-inner-icon="mdi-magnify"
          density="compact"
          variant="outlined"
          messages=" "
          @update:model-value="buscar"
        >
          <template #message>
            <span v-if="search">
              <v-icon color="orange">mdi-file-alert</v-icon> Este filtro no se
              usará para el exportar en pdf
            </span>
          </template>
        </v-text-field>
      </v-col>
      <v-col
        cols="12"
        lg="8"
        xl="8"
      >
        <div class="text-right">
          <!-- <v-btn
            color="teal-darken-4"
            @click="excelListadoQuote()"
            class="mx-1 my-1"
            :loading="loading3"
            :disabled="loading3"
            size="small"
          >
            <v-icon>mdi-file-excel</v-icon> REPORTE
          </v-btn> -->
          <!-- <v-btn
            color="red"
            @click="imprimirListMercadeo()"
            class="mx-1 my-1"
            :loading="loading"
            :disabled="loading"
            size="small"
          >
            <v-icon>mdi-file-pdf-box</v-icon> MERCADEO
          </v-btn> -->
          <v-btn
            color="info"
            @click="
              pricingStore.filtrarQuoteFlag =
                !pricingStore.filtrarQuoteFlag
            "
            class="mx-1 my-1"
            size="small"
          >
            <v-icon>mdi-filter</v-icon>
            Filtrar /
            <v-icon>mdi-file-pdf-box</v-icon>
            Reporte
          </v-btn>

          <v-btn
            color="default"
            class="mx-1 my-1"
            size="small"
            @click="limpiar()"
          >
            <v-icon class="mx-1">
              mdi-filter-remove
            </v-icon>
            Limpiar
          </v-btn>
        </div>
      </v-col>
    </v-row>
    <!-- @vue-expect-error return-object makes the expanded model hold rows, the typing says string ids -->
    <v-data-table-server
      :search="pricingStore.search"
      :headers="headersCotizaciones"
      :items="pricingStore.listQuotes"
      :items-length="pricingStore.totalregistro"
      v-model:page="pricingStore.pagina"
      v-model:items-per-page="pricingStore.limit"
      :items-per-page-options="itemsPerPageOptions"
      :expand-strategy="singleExpand ? 'single' : 'multiple'"
      v-model:expanded="expanded"
      item-value="rowId"
      return-object
      show-expand
      hide-default-footer
      class="elevation-1 quote-tabla quote-table--threads"
      disable-sort
      :no-data-text="noDataText"
      @update:options="cambiarPagina"
    >
      <template #item="{ item, internalItem, isExpanded }">
        <tr
          :key="item.rowId"
          :class="[
            item.aprobadoflag || item.status_code == 4
              ? 't-green-approved'
              : item.status_code == 3 ||
                (item.status &&
                  item.status
                    .toString()
                    .toLowerCase()
                    .includes('COTIZANDO SEGURO'))
                ? 't-red'
                : item.status_code == 5
                  ? 't-green'
                  : 't-black',
            isExpanded(internalItem) ? (rowDetail === 'thread' ? 'row--thread-open' : 'filaActivda') : '',
          ]"
        >
          <!-- <td></td> -->
          <td class="quote-tabla__acciones">
            <v-chip
              v-if="item.statusmain == 0"
              color="error"
              size="small"
              variant="tonal"
            >
              Eliminada
            </v-chip>
            <v-btn-toggle>
              <!-- <v-tooltip top>
                <template v-slot:activator="{ on, attrs }">
                  <v-btn
                    icon
                    x-small
                    v-on="on"
                    v-bind="attrs"
                    @click="abrirModal(item)"
                  >
                    ssss
                  </v-btn>
                </template>
                <span>Ver</span>
              </v-tooltip> -->
              <v-tooltip location="top">
                <template #activator="{ props }">
                  <v-btn
                    variant="text"
                    icon
                    size="x-small"
                    v-bind="props"
                   
                    @click="ira('verQuote', item.id)"
                    aria-label="Ver cotización"
                    v-if="item.statusmain != 0"
                  >
                    <v-icon
                      color="#4A148C"
                      size="small"
                      readonly
                      hide-details
                    >
                      mdi-eye
                    </v-icon>
                  </v-btn>
                </template>
                <span>Ver</span>
              </v-tooltip>
              <!--  -->
              <v-tooltip location="top">
                <template #activator="{ props }">
                  <v-btn
                    variant="text"
                    size="x-small"
                    icon
                    v-bind="props"
                   
                    @click="ira('editQuote', item.id)"
                    aria-label="Editar cotización"
                    v-if="item.statusmain != 0 && (isApprovedQuote(item) || can('lstQuote', 'MODIFICAR'))"
                  >
                    <v-icon
                      color="#FB9514"
                      size="small"
                      readonly
                      hide-details
                    >
                      {{ isApprovedQuote(item) ? "mdi-pencil-lock" : "mdi-pencil" }}
                    </v-icon>
                  </v-btn>
                </template>
                <span>{{ isApprovedQuote(item) ? "Editar con autorización de un administrador" : "Editar" }}</span>
              </v-tooltip>

              <v-tooltip location="top">
                <template #activator="{ props }">
                  <v-btn
                    variant="text"
                    icon
                   
                    v-bind="props"
                    size="x-small"
                    @click="registrarLlamada(item)"
                    aria-label="Registrar llamada"
                    v-if="showsCallActions(pricingStore.pricingView) && item.statusmain != 0 && can('lstQuote', 'MODIFICAR')"
                  >
                    <v-icon
                      color="#1A237E"
                      size="small"
                      readonly
                      hide-details
                    >
                      mdi-phone-plus
                    </v-icon>
                  </v-btn>
                </template>
                <span>Actualizar Registro Llamada</span>
              </v-tooltip>
              <v-tooltip location="top">
                <template #activator="{ props }">
                  <v-btn
                    v-if="item.statusmain != 0 && item.id"
                    v-bind="props"
                    variant="text"
                    icon
                    size="x-small"
                    aria-label="Comunicación interna"
                    @click="toggleRowDetail(item, 'thread')"
                  >
                    <v-icon
                      color="#1A237E"
                      size="small"
                    >
                      mdi-message-text-outline
                    </v-icon>
                  </v-btn>
                </template>
                <span>Comunicación interna</span>
              </v-tooltip>
              <PricingRequestButton
                v-if="item.statusmain != 0 && can('lstQuote', 'MODIFICAR') && item.id"
                :quote-id="item.id"
                :blocked="item.pricing_request_blocked"
                :requested-at="item.last_pricing_request_at"
                @requested="onPricingRequested(item, $event)"
              />
              <v-tooltip location="top">
                <template #activator="{ props }">
                  <v-btn
                    v-if="showsReturnToSalesAction(pricingStore.pricingView) && item.statusmain != 0 && can('lstQuote', 'MODIFICAR') && item.id"
                    v-bind="props"
                    variant="text"
                    icon
                    size="x-small"
                    aria-label="No se puede procesar"
                    @click="returningQuoteId = item.id"
                  >
                    <v-icon
                      color="#1A237E"
                      size="small"
                    >
                      mdi-file-undo-outline
                    </v-icon>
                  </v-btn>
                </template>
                <span>No se puede procesar</span>
              </v-tooltip>
              <v-tooltip location="top">
                <template #activator="{ props }">
                  <v-btn
                    v-if="showsCancelRequestAction(pricingStore.pricingView) && item.statusmain != 0 && can('lstQuote', 'MODIFICAR') && item.id"
                    v-bind="props"
                    variant="text"
                    icon
                    size="x-small"
                    aria-label="Anular solicitud"
                    @click="cancellingQuoteId = item.id"
                  >
                    <v-icon
                      color="#1A237E"
                      size="small"
                    >
                      mdi-cancel
                    </v-icon>
                  </v-btn>
                </template>
                <span>Anular solicitud</span>
              </v-tooltip>
              <!--  -->
            </v-btn-toggle>
            <v-btn-toggle>
              <!--  -->
              <v-tooltip location="top">
                <template #activator="{ props }">
                  <v-btn
                    variant="text"
                    icon
                    size="x-small"
                   
                    v-bind="props"
                    @click="abrirCaperta(item)"
                    aria-label="Abrir carpeta de la cotización"
                    v-if="item.statusmain != 0"
                  >
                    <v-icon
                      color="#FFAB00"
                      size="small"
                      readonly
                      hide-details
                    >
                      mdi-folder
                    </v-icon>
                  </v-btn>
                </template>
                <span>Abrir Carpeta cotización</span>
              </v-tooltip>
              <!--  -->

              <v-tooltip location="top">
                <template #activator="{ props }">
                  <v-btn
                    variant="text"
                    icon
                    size="x-small"
                   
                    v-bind="props"
                    @click="toggleRowDetail(item, 'calls')"
                    v-if="showsCallActions(pricingStore.pricingView) && mostrarBoton(item)"
                  >
                    <v-icon
                      color="#263238"
                      size="small"
                      readonly
                      hide-details
                    >
                      mdi-phone
                    </v-icon>
                  </v-btn>
                </template>
                <span>Historial llamada</span>
              </v-tooltip>
              <v-tooltip location="top">
                <template #activator="{ props }">
                  <v-btn
                    variant="text"
                    icon
                    size="x-small"
                   
                    v-bind="props"
                    @click="eliminar(item.id, item.codigo)"
                    aria-label="Eliminar cotización"
                    v-if="mostrarBoton(item) && can('lstQuote', 'ELIMINAR')"
                  >
                    <v-icon
                      color="#A43542"
                      size="small"
                      readonly
                      hide-details
                    >
                      mdi-delete
                    </v-icon>
                  </v-btn>
                </template>
                <span>Eliminar</span>
              </v-tooltip>
            </v-btn-toggle>
          </td>
          <!-- <td @click="toggleExpand(internalItem)">{{ item.recibidocotizacion }}</td> -->
          <!-- <td @click="toggleExpand(internalItem)">{{ item.enviadocliente }}</td> -->
          <td
            v-if="visibleColumns.has('last_pricing_request_at')"
            class="text-center"
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Última solicitud"
          >
            {{ item.last_pricing_request_at }}
          </td>
          <td
            v-if="visibleColumns.has('sent_to_client_at')"
            class="text-center"
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Envío al cliente"
          >
            {{ item.sent_to_client_at }}
          </td>
          <td
            class="text-center"
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Prioridad"
          >
            <QuotePriorityChip
              :name="item.priority_name ?? null"
              :color="item.priority_color ?? null"
            />
          </td>
          <td
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Fecha creación"
          >
            {{ item.created }}
          </td>
          <td
            v-if="visibleColumns.has('last_sent_to_client_at')"
            class="text-center"
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Último envío al cliente"
          >
            {{ item.sent_to_client_at || "Sin envíos" }}
          </td>
          <td
            v-if="visibleColumns.has('returned_to_sales_at')"
            class="text-center"
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Retorno a Ventas"
          >
            {{ item.returned_to_sales_at }}
          </td>
          <td
            v-if="visibleColumns.has('status')"
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Estatus"
          >
            {{ item.status }}
          </td>
          <td
            @click="toggleRowDetail(item, cellDetail)"
            data-label="N° cotización"
          >
            {{ item.codigo }}
            <span
              v-if="item.id && consolidationPairs.pairOf(item.id)"
              class="d-block"
              @click.stop
            >
              <QuoteConsolidationChip
                side="pricing"
                :pair="consolidationPairs.pairOf(item.id)!"
                compact
              />
            </span>
          </td>
          <td
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Ejecutivo pricing"
          >
            {{ item.pricing }}
          </td>
          <td
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Ejecutivo ventas"
          >
            {{ item.ejecutivo_ventas }}
          </td>
          <td
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Cliente"
          >
            {{ item.nombres }}
          </td>
          <td
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Teléfono"
          >
            {{ item.telefono }}
          </td>
          <td
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Sentido"
          >
            {{ item.sentido }}
          </td>
          <td
            @click="toggleRowDetail(item, cellDetail)"
            data-label="T. C."
          >
            {{ item.tipo_de_carga }}
          </td>
          <td
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Sub tipo de embarque"
          >
            {{ item.subtipo_embarque || "—" }}
          </td>
          <td
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Incoterms"
          >
            {{ item.incoterms }}
          </td>
          <td
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Origen"
          >
            {{ item.origen }}
          </td>
          <td
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Destino"
          >
            {{ item.destino }}
          </td>
          <td
            v-if="visibleColumns.has('marketing')"
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Marketing"
          >
            {{ displayMarketing(item) }}
          </td>
          <td
            v-if="visibleColumns.has('fechaemisionpdf')"
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Fecha enviado a cliente"
          >
            {{ item.fechaemisionpdf }}

            <!-- <span
              v-for="(val, index) in item.details"
              :key="index"
              style="
                font-size: 1rem;
                font-style: italic;
                text-transform: capitalize;
              "
            >
              "{{ val.notes }}"
            </span> -->
          </td>
          <td
            v-if="visibleColumns.has('last_message_body')"
            @click="toggleRowDetail(item, cellDetail)"
            data-label="Último comentario"
          >
            <LastCommentPill
              :direction="item.last_message_direction"
              :body="item.last_message_body"
              :priority-color="item.priority_color"
            />
          </td>
        </tr>
      </template>

      <template #expanded-row="{ columns, item, internalItem, toggleExpand }">
        <tr v-if="item && rowDetail === 'thread' && item.id">
          <td
            :colspan="columns.length"
            class="thread-row__cell"
          >
            <div class="thread-row__content">
              <InternalCommunicationThread
                :quote-id="item.id"
                collapsible
                @sent="(message) => onThreadMessageSent(item, message)"
                @collapse="toggleExpand(internalItem)"
              />
            </div>
          </td>
        </tr>
        <tr v-else-if="item">
          <td :colspan="columns.length">
            <v-table>
              <thead class="headerDetails">
                <tr>
                  <th v-if="(item.details || []).length > 0">
                    Fecha
                  </th>
                  <th v-if="(item.details || []).length > 0">
                    Comentario
                  </th>
                  <th>Usuario</th>
                </tr>
              </thead>
              <tbody v-if="(item.details || []).length > 0">
                <tr
                  v-for="(i, index) in item.details || []"
                  :key="i.id || index"
                >
                  <td>{{ i.fecha }}</td>
                  <td>{{ i.notes }}</td>
                  <td>{{ i.namelong }}</td>
                </tr>
              </tbody>
            <!-- <tbody v-else>
              <tr>
                <td>{{ item.fecha_enviocliente }}</td>
              </tr>
            </tbody> -->
            </v-table>
          </td>
        </tr>
      </template>
    </v-data-table-server>
    <v-row
      class="mt-2 align-center justify-space-between"
      no-gutters
    >
      <v-col
        cols="12"
        sm="4"
        class="d-flex align-center justify-center justify-sm-start ga-2"
      >
        <span>Mostrar</span>
        <v-select
          v-model="pricingStore.limit"
          :items="itemsPerPageOptions"
          aria-label="Mostrar cotizaciones por página"
          density="compact"
          hide-details
          variant="outlined"
          class="quote-items-per-page"
          max-width="120"
          @update:model-value="cambiarItemsPorPagina"
        />
      </v-col>
      <v-col
        cols="12"
        sm="4"
        class="d-flex justify-center"
      >
        <v-pagination
          v-model="pricingStore.pagina"
          :length="pageCount"
          :total-visible="7"
          aria-label="Paginación de cotizaciones"
        />
      </v-col>
      <v-col
        cols="12"
        sm="4"
        class="text-center text-sm-right"
      >
        <span data-testid="quote-pagination-summary">{{ quoteRange }}</span>
      </v-col>
    </v-row>
    <v-dialog
      v-model="dialog"
      scrollable
      persistent
      :overlay="false"
      :max-width="smAndDown ? undefined : '30%'"
      :fullscreen="smAndDown"
      transition="dialog-transition"
    >
      <v-card>
        <v-card-title
          class="d-flex align-center flex-wrap"
          primary-title
        >
          Actualizar Recibido / Enviado
          <v-spacer />
          <v-btn
            variant="text"
            icon
            color="default"
            @click="dialog = !dialog"
          >
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-form ref="frmEstado">
            <v-select
              auto-select-first
              :items="
                pricingStore.listQuoteStatus.filter((v) => v.id != 1)
              "
              label="ESTADO DE LA COTIZACIÓN"
              v-model="id_status"
              :rules="[(v) => !!v || 'Dato Requerido']"
              item-title="name"
              item-value="id"
            />
            <v-select
              :items="pricingStore.listRecibidoCotizacion"
              item-value="id"
              item-title="descripcion"
              v-model="id_master_recibidocotizacion"
              label="RECIBIDO COTIZACION EN PRICING"
              :rules="[(v) => !!v || 'Dato Requerido']"
            />
            <v-select
              :items="pricingStore.listEnviadoCliente"
              item-value="id"
              item-title="descripcion"
              v-model="id_master_enviadocliente"
              label="ENVIADO AL CLIENTE"
              :rules="[(v) => !!v || 'Dato Requerido']"
            />
            <v-text-field
              type="date"
              label="FECHA DE ENVÍO AL CLIENTE"
              :rules="[(v) => !!v || 'Dato Requerido']"
              v-if="
                pricingStore.listEnviadoCliente.filter(
                  (v) => v.id == id_master_enviadocliente && v.codigo == 'SE',
                ).length > 0
              "
              v-model="fecha_enviocliente"
            />
            <v-text-field
              label="COMENTARIO"
              v-model="comentario"
              :rules="[(v) => !!v || 'Dato Requerido']"
            />
          </v-form>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            color="success"
            @click="updateQuoteRecibidoEnviado"
          >
            Guardar
          </v-btn>
          <v-btn
            color="red"
            @click="dialog = !dialog"
          >
            Cancelar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog
      v-model="dialogRegistroNotaLlamada"
      v-if="dialogRegistroNotaLlamada"
      :max-width="smAndDown ? undefined : '30%'"
      :fullscreen="smAndDown"
    >
      <v-card>
        <v-card-title>
          <span class="text-headline-medium">Detalle de Nota de llamada</span>
        </v-card-title>

        <v-card-text>
          <v-form ref="detallenota">
            <v-text-field
              v-model="fromData.date"
              readonly
              type="date"
            />
            <v-text-field
              v-model="fromData.descripcion"
              :rules="[(v) => !!v || 'El dato es requerido']"
              label="Descripcion"
            />
            <v-autocomplete
              :items="pricingStore.listEjecutivo"
              label="Ejecutivo."
              density="compact"
              readonly
              hide-details
              variant="outlined"
              item-title="nombrecompleto"
              item-value="id"
              v-model="fromData.identities"
            />

            <v-autocomplete
              v-if="!callQuoteApproved"
              variant="outlined"
              :items="pricingStore.listQuoteStatus"
              label="ESTADO DE LA COTIZACIÓN"
              v-model="id_status"
              :rules="[(v) => !!v || 'Dato Requerido']"
              item-title="name"
              item-value="id"
              density="compact"
              class="mt-5"
            />
          </v-form>
        </v-card-text>
        <v-card-actions>
          <div class="flex-grow-1 text-right">
            <v-btn
              variant="text"
              color="success"
              :loading="savingCall"
              @click="guardarNota"
            >
              Aceptar
            </v-btn>
            <v-btn
              variant="text"
              color="red"
              @click="dialogRegistroNotaLlamada = !dialogRegistroNotaLlamada"
            >
              Cancelar
            </v-btn>
          </div>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog
      v-model="aprobarflag"
      scrollable
      persistent
      :max-width="smAndDown ? undefined : '35%'"
      :fullscreen="smAndDown"
      transition="dialog-transition"
    >
      <v-card>
        <v-card-title
          class="d-flex align-center flex-wrap"
          primary-title
        >
          SELECCIONE EL EXPEDIENTE A ASOCIAR:
          <v-spacer />
          <v-btn
            variant="text"
            icon
            color="default"
            @click="aprobarflag = !aprobarflag"
          >
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-form ref="frmAprobar">
            <v-row>
              <v-autocomplete
                :items="appStore.itemsMasterList"
                v-model="id_exp"
                label="Expediente"
                item-title="code_master"
                item-value="id"
                :rules="[(v) => !!v || 'Dato Requerido']"
              />
            </v-row>
          </v-form>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            class="mx-1 my-1"
            size="small"
            @click="aprobar()"
            color="success"
          >
            Generar
          </v-btn>
          <v-btn
            class="mx-1 my-1"
            size="small"
            color="error"
            @click="aprobarflag = !aprobarflag"
          >
            Cancelar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Modal para enlazar Houses -->
    <v-dialog
      v-model="modalEnlazarHouse"
      max-width="900"
    >
      <v-card>
        <v-card-title class="d-flex align-center flex-wrap">
          Enlazar Houses a Cotización
          {{ quoteSeleccionada ? quoteSeleccionada.codigo : "" }}
          <v-spacer />
          <v-btn
            variant="text"
            icon
            @click="modalEnlazarHouse = false"
          >
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-data-table
            :headers="headersHouses"
            :items="housesDisponibles"
            :loading="loadingHouses"
            class="elevation-1"
          >
            <template #[`item.actions`]="{ item }">
              <v-btn
                size="small"
                color="primary"
                @click="enlazarHouse(item)"
              >
                Enlazar
              </v-btn>
            </template>
          </v-data-table>
        </v-card-text>
      </v-card>
    </v-dialog>
    <!-- Modal abrir y/o editar url -->

    <GuardarUrlPricing
      :dialog-url="dialogUrl"
      :master-editar="masterEditar"
      @cerrar="cerrarDialog"
    />
    <ReturnQuoteDialog
      :quote-id="returningQuoteId"
      @returned="onQuoteReturned"
      @close="returningQuoteId = null"
    />
    <CancelRequestDialog
      :quote-id="cancellingQuoteId"
      @cancelled="onRequestCancelled"
      @close="cancellingQuoteId = null"
    />
  </v-container>
</template>

<style scoped>
/* celular / tablet: cada cotización es una tarjeta "etiqueta: valor" (en la web sigue la tabla) */
@media (max-width: 959.98px) {
  .quote-tabla :deep(thead) {
    display: none;
  }
  .quote-tabla :deep(table),
  .quote-tabla :deep(tbody) {
    display: block;
    width: 100%;
  }
  .quote-tabla :deep(tbody > tr) {
    display: block;
    margin: 10px 8px;
    padding: 4px 12px;
    border: 1px solid #dbe5f5;
    border-radius: 12px;
  }
  .quote-tabla :deep(tbody > tr > td) {
    display: block;
    height: auto !important;
    min-height: 32px;
    padding: 6px 0 !important;
    border-bottom: 1px dashed #e3e8f2 !important;
    text-align: right;
    overflow-wrap: anywhere;
  }
  .quote-tabla :deep(tbody > tr > td:last-child) {
    border-bottom: 0 !important;
  }
  .quote-tabla :deep(tbody > tr > td[data-label])::before {
    content: attr(data-label);
    float: left;
    max-width: 48%;
    margin-right: 12px;
    color: #475467;
    font-weight: 600;
    text-align: left;
  }
  .quote-tabla :deep(tbody > tr > td)::after {
    content: "";
    display: block;
    clear: both;
  }
  /* acciones arriba de la tarjeta, centradas y sin desbordar */
  .quote-tabla :deep(.quote-tabla__acciones) {
    display: flex !important;
    flex-wrap: wrap;
    justify-content: center;
    gap: 4px;
  }
  .quote-tabla :deep(.quote-tabla__acciones .v-btn-group) {
    height: auto;
  }
  /* comentarios de llamadas (fila expandida): ocupa el ancho de la tarjeta */
  .quote-tabla :deep(tbody > tr > td[colspan]) {
    text-align: left;
  }
  .quote-tabla :deep(tbody > tr > td[colspan] .v-table) {
    overflow-x: auto;
  }
}
.headerDetails {
  color: #000 !important;
  background: #80deea !important;
}
.t-red {
  color: red;
}
.t-green {
  color: green;
}
.t-green-approved {
  background-color: #c8e6c9 !important;
  color: #2e7d32 !important;
  font-weight: 500;
}
.t-black {
  color: #000;
}
.filaActivda {
  background: #0097a7;
}
.row--thread-open {
  background: rgba(var(--v-theme-primary), 0.08);
}
.quote-table--threads :deep(.v-table__wrapper) {
  container-type: inline-size;
}
.thread-row__cell {
  padding: 0 !important;
}
/* Keeps the thread inside the visible part of a table that scrolls sideways. */
.thread-row__content {
  position: sticky;
  left: 0;
  box-sizing: border-box;
  width: 100cqi;
  padding: 8px 16px 16px;
}
@media (max-width: 959.98px) {
  .thread-row__cell {
    text-align: left;
  }
  .thread-row__content {
    position: static;
    width: auto;
    padding: 0;
  }
}
/* #create .v-speed-dial {
  position: absolute;
}

#create .v-btn--floating {
  position: relative;
} */
</style>

<style>
.clsFiltro {
  padding: 12px 25px 30px 25px;
  margin: 0 20px;
  max-width: 94vw;
  background: #f4f8fc !important;
  border-radius: 16px;
}
.applied-filters-header {
  margin-bottom: 0;
}
.applied-filters-divider {
  margin: 16px 0 24px;
}
.applied-filters-hint {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 20px;
  margin-bottom: 28px;
  padding: 16px 28px;
  background: #eaf3fd;
  border: 1.5px solid #1e88e5;
  border-radius: 16px;
}
.applied-filters-hint__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: #1565c0;
}
.applied-filters-hint__text {
  flex: 1 1 320px;
  color: #1f2937;
  font-size: 1.05rem;
  line-height: 1.6;
}
.applied-filters-hint__btn {
  text-transform: none;
  font-weight: 700;
  letter-spacing: 0;
}
.clsFechaPor {
  padding: 15px 25px 10px 25px;
  background: #f0effe;
  border-radius: 30px;
}
.v-input__control {
  background: #fff !important;
}
</style>
