<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, useTemplateRef } from "vue";
import { useDisplay } from "vuetify";
import { useAppStore } from "@/stores/app";
import { usePermissions } from "@/composables/usePermissions";
import Swal from "sweetalert2";
import axios from "@/api/http";
import "@/styles/accounts-report-headers.css";
import moment from "moment";
import { useGastosStore } from "@/stores/gastos";
import { useBalancesStore } from "@/stores/balances";
import { useEnterprisesStore } from "@/stores/enterprises";
import { usePricingStore } from "@/stores/pricing";
import { useProgramacionesStore } from "@/stores/programaciones";
import { sessionBranchId } from "@/utils/sesion";
import { hasFailed, request } from "@/utils/request";
import { showRejectedResponse } from "@/utils/rejectedResponse";
import { downloadExcel, downloadPdf } from "@/utils/pdfDownload";
import { payableQuery, unscheduledLines } from "@/utils/accountsReports";
import SolicitudReporteDialog from "./SolicitudReporteDialog.vue";
import { useSolicitudReporteAcciones } from "@/composables/useSolicitudReporteAcciones";
import SolicitudAmarradaChip from "./SolicitudAmarradaChip.vue";
import type { EntidadSolicitudReporte, ExpedienteSolicitudReporte } from "@/types/solicitudReporte";
import type {
  ComentarioCxp,
  ContextoComentarioCxp,
  CuentaPagarAdmin,
  CuentaPagarProveedor,
  DetalleCxp,
  DetalleCxpAdmin,
  ProgramacionPago,
  RegistroComentario,
  TotalAdministrativo,
  TotalOperativo,
} from "@/types/requests";

const appStore = useAppStore();
// celular / tablet: la tabla operativa en tarjetas (escritorio sin cambios)
const { smAndDown } = useDisplay();
const { can } = usePermissions();
const programacionesStore = useProgramacionesStore();
const pricingStore = usePricingStore();
const enterprisesStore = useEnterprisesStore();
const balancesStore = useBalancesStore();
const gastosStore = useGastosStore();
const provedores = computed(() => appStore.provedores);
const frmComentario = useTemplateRef("frmComentario");

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const newProgrammedPayment = defineAsyncComponent(() =>
  import("../ProgrammedPayment/NewProgrammedPaymentComponent.vue"));

const moneda = ref("");
const gasto = ref<number[]>([]);
const subgasto = ref<number[]>([]);
const nuevaFechaFlag = ref(false);
const nameProveedor = ref("");
const proveedorOp = ref<number[]>([]);
const llegadaOp = ref("");
const fechaOp = ref("");
const nro_expediente = ref("");
const dialogNuevoPago = ref(false);
const overlay = ref(false);
const itemsCpp = ref<CuentaPagarProveedor[]>([]);
const itemsCppa = ref<CuentaPagarAdmin[]>([]);
const search = ref("");
const cabTotalOperativo = [
  {
    title: "Operativo",
    key: "moneda",
  },
  {
    title: "Llegados",
    key: "llegada",
  },
  {
    title: "No Llegado",
    key: "no_llegada",
  },
  {
    title: "Total",
    key: "total",
  },
];
const totalOperativo = ref<TotalOperativo[]>([]);
const cabTotalAdministrativo = ref([
  {
    title: "Administrativo",
    key: "moneda",
  },
  {
    title: "Monto",
    key: "monto",
  },
  {
    title: "IGV",
    key: "igv",
  },
  {
    title: "Total",
    key: "total",
  },
]);
const offcanvas = ref(false);
const totalAdministrativo = ref<TotalAdministrativo[]>([]);
const expanded = ref([]);
const expandeda = ref<CuentaPagarAdmin[]>([]);
const date = ref(["", ""]);
const radio = ref<number | string>(1);
const radiopdf = ref<number | string>("");
const dialogPdf = ref(false);
const exportando = ref(false);
const exportandopdf = ref(false);
const dataList = ref(false);
const details = ref<(DetalleCxp | DetalleCxpAdmin)[]>([]);
const fechaNuevaProgramacion = ref(moment(new Date()).format("YYYY-MM-DD"));
const headersdbp = [
  {
    title: "PROVEEDOR OPERATIVO",
    align: "start" as const,
    sortable: true,
    key: "nameproveedor",
    headerProps: { class: "hProveedor" },
  },

  {
    title: "LLEGADAS",
    key: "restante_llegada",
    headerProps: { class: "hLlegada" },
    sortable: false,
  },

  {
    title: "NO LLEGADAS",
    key: "restante_no_llegada",
    headerProps: { class: "hNoLlegada" },
    sortable: false,
  },

  {
    title: "GENERAL",
    key: "restante_pagar",
    headerProps: { class: "hGeneral" },
    sortable: false,
  },
  { title: "", key: "data-table-expand" },
];
const headersdbpa = [
  {
    title: "Proveedor",
    align: "start" as const,
    sortable: false,
    key: "nameconsigner",
  },

  {
    title: "Pendiente por Pagar",
    key: "pendiente_pago",
  },

  { title: "", key: "data-table-expand" },
];
const headerProgramacion = ref([
  { title: "Expediente", key: "nro_master" },
  { title: "Consignatario", key: "nameconsigner" },
  { title: "Fecha Disponibilidad", key: "fecha_disponibilidad" },
  { title: "Moneda", key: "symbol" },
  { title: "Monto Pagar", key: "total_pagar" },
]);
const tipo = ref<number | string | null>("");
const selected = ref<(DetalleCxp | DetalleCxpAdmin)[]>([]);
const programend_id = ref<number | null | undefined>(null);
const loadingBotonGuardarComentario = ref(false);
const loadingDataTableComentarios = ref(false);
const dialogComentarios = ref(false);
const dialogNuevoComentario = ref(false);
const headersLstComentarios = [
  { title: "Fecha", key: "fecha", width: "15%" },
  { title: "Ejecutivo", key: "ejecutivo", width: "30%" },
  { title: "Comentario", key: "comentario", width: "55%" },
];
const comentario = ref<ComentarioCxp>({
  fecha: moment().format("YYYY-MM-DD"),
  id_ejecutivo: JSON.parse(sessionStorage.getItem("dataUser") as string)
    ? JSON.parse(sessionStorage.getItem("dataUser") as string)[0].id
    : "",
  ejecutivo: JSON.parse(sessionStorage.getItem("dataUser") as string)
    ? JSON.parse(sessionStorage.getItem("dataUser") as string)[0].nombrecompleto
    : "",
  texto: "",
  esoperativo: false,
  esadministrativo: false,
});
const dataCXP = ref<ContextoComentarioCxp>({});
const lstComentarios = ref<RegistroComentario[]>([]);
// "Solicitar Pago": una solicitud con varios expedientes del proveedor
const dialogSolicitud = ref(false);
const entidadSolicitud = ref<EntidadSolicitudReporte | null>(null);
const amarrados = ref<ExpedienteSolicitudReporte[]>([]);

// Reporte de Cuentas por Pagar Administrativas: "Solicitar Pago" con los documentos administrativos del proveedor
const dialogSolicitudAdmin = ref(false);
const entidadSolicitudAdmin = ref<EntidadSolicitudReporte | null>(null);
function abrirSolicitudPagoAdmin(item: CuentaPagarAdmin) {
  if (!item.id_proveedor) return;
  entidadSolicitudAdmin.value = { id: item.id_proveedor, nombre: item.nameconsigner };
  dialogSolicitudAdmin.value = true;
}
function abrirSolicitudPago(item: CuentaPagarProveedor) {
  if (!item.id) return;
  entidadSolicitud.value = { id: item.id, nombre: item.nameproveedor };
  dialogSolicitud.value = true;
}
// expedientes del reporte que ya están en una solicitud de pago (se pintan en el detalle)
// ver / editar / eliminar la solicitud del reporte (editar y eliminar con clave de administrador)
const accionesSolicitud = useSolicitudReporteAcciones("pago", () => cargarAmarrados());

async function cargarAmarrados() {
  const answer = await request<ExpedienteSolicitudReporte>({
    method: "get",
    url: import.meta.env.VITE_URL_MAIN + "solicitud_pago_reporte_expedientes",
  });
  amarrados.value = answer.estadoflag ? answer.data : [];
}
function amarradoPago(detalle: DetalleCxp) {
  if (!detalle.controlgastoegreso || !detalle.id_master) return [];
  return amarrados.value.filter(
    (a) =>
      Number(a.id_proveedor) === Number(detalle.id_proveedor)
      && Number(a.id_master) === Number(detalle.id_master)
      && Number(a.id_correlativo ?? 0) === Number(detalle.id_correlativo ?? 0),
  );
}

const dateRange = computed(() => {
  return date.value.join(" ~ ");
});

function nuevaFecha({ item = null, tipo = null }: { item?: CuentaPagarProveedor | CuentaPagarAdmin | null; tipo?: number | null }) {
  Swal.fire({
    icon: "question",
    title:
      "¿Deseas agregar el pago a una programación que ya existe o crear una nueva?",
    confirmButtonText: "Agregar a una programación que ya existe",
    denyButtonText: `Crear una Programación Nueva`,
    showDenyButton: true,
    showCancelButton: true,
  }).then((result) => {
    if (result.isConfirmed) {
      programar({ item, tipo });
      nuevaFechaFlag.value = false;
    }
    if (result.isDenied) {
      programend_id.value = 0;
      nuevaFechaFlag.value = true;
      programar({ item, tipo });
    }
  });
  // enviarProgramacion
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function viewPDF() {
  dialogPdf.value = true;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function _cleanFilter() {
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  (date.value = ["", ""]), (radio.value = "");
}
function editControl(control: DetalleCxp) {
  window.open(
    `/home/folderBilling/editControlGastos/view/${control.id}/${control.id_branch}`,
    "Instructivo",
    "width=1593,height=1293",
    // @ts-expect-error window.open takes three arguments
    "menubar=no",
    "location=no",
    "resizable=no",
  );
}
function sumField(key: string) {
  return itemsCpp.value.reduce((a, b) => a + parseFloat(String(b[key as keyof CuentaPagarProveedor] || 0)), 0);
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function sumFieldA(key: string) {
  return itemsCppa.value.reduce((a, b) => a + parseFloat(String(b[key as keyof CuentaPagarAdmin] || 0)), 0);
}
function clickRowa(item: CuentaPagarAdmin, event: Event & { isExpandeda?: boolean }) {
  if (event.isExpandeda) {
    const index = expandeda.value.findIndex((i) => i === item);
    expandeda.value.splice(index, 1);
  } else {
    expandeda.value.push(item);
  }
}
async function _exportPdf() {
  Swal.fire({
    icon: "info",
    title: "Generando PDF",
    text: "Espere... ",
  });

  let statusLetra: string | undefined;
  if (radio.value == "") {
    statusLetra = "Todos";
  } else if (radio.value == 1) {
    statusLetra = "Vencidas";
  } else if (radio.value == 0) {
    statusLetra = "No Vencidas";
  }

  const data = {
    itemsCpp: itemsCpp.value,
    total_pagar: Intl.NumberFormat().format(
      sumField("total_pagar").toFixed(2) as unknown as number,
    ),
    total_pagado: Intl.NumberFormat().format(
      sumField("total_pagado").toFixed(2) as unknown as number,
    ),
    total_restante: Intl.NumberFormat().format(
      sumField("restante_pagar").toFixed(2) as unknown as number,
    ),
    total_pagar_llegada: Intl.NumberFormat().format(
      sumField("total_pagar_llegada").toFixed(2) as unknown as number,
    ),
    total_pagado_llegada: Intl.NumberFormat().format(
      sumField("total_pagado_llegada").toFixed(2) as unknown as number,
    ),
    total_restante_llegada: Intl.NumberFormat().format(
      sumField("restante_llegada").toFixed(2) as unknown as number,
    ),
    total_pagar_no_llegada: Intl.NumberFormat().format(
      sumField("total_pagar_no_llegada").toFixed(2) as unknown as number,
    ),
    total_pagado_no_llegada: Intl.NumberFormat().format(
      sumField("total_pagado_no_llegado").toFixed(2) as unknown as number,
    ),
    total_restante_no_llegada: Intl.NumberFormat().format(
      sumField("restante_pagar_no_llegada").toFixed(2) as unknown as number,
    ),
    fecha: new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .substr(0, 10),
    dateRange: dateRange.value,
    status: statusLetra,
    totalOperativo: totalOperativo.value,
    totalAdministrativo: totalAdministrativo.value,
  };

  let urlLong: string | undefined;
  if (radiopdf.value == 1) {
    urlLong = "pdfcxp";
  } else if (radiopdf.value == 2) {
    urlLong = "pdfcxpD";
  }
  const config = {
    method: "post",
    url: import.meta.env.VITE_URL_MAIN + (urlLong as string),

    headers: {

      "Content-Type": "application/json",
    },
    data: data,
  };
  await axios(config)
    .then(function (response) {
      Swal.fire({
        icon: "success",
        title: "PDF Generado",
        text: "El PDF se descargará automaticamente",
      });

      dialogPdf.value = false;
      window.open(
        import.meta.env.VITE_URL_MAIN + response.data.path,
        "_blank",
      );
    })
    .catch(function (error) {
      console.error(error);
    });
}
function currentFilters() {
  return payableQuery({
    providers: proveedorOp.value,
    arrival: llegadaOp.value,
    to: fechaOp.value,
    file: nro_expediente.value,
    expenses: gasto.value,
    subExpenses: subgasto.value,
  });
}
async function _getDebsToPay() {
  overlay.value = true;
  itemsCpp.value = [];
  dataList.value = false;
  const answer = await request<CuentaPagarProveedor>({
    method: "get",
    url: import.meta.env.VITE_URL_MAIN + "getReporteCXP",
    params: currentFilters(),
  });
  if (hasFailed(answer)) showRejectedResponse(answer);
  itemsCpp.value = answer.data;
  dataList.value = true;
  calcularTotalOperativo({ data: answer.data });
  overlay.value = false;
}
async function _getDebsToPayAdmin() {
  overlay.value = true;
  const answer = await request<CuentaPagarAdmin>({
    method: "get",
    url: import.meta.env.VITE_URL_MAIN + "getDebsToPayAdmin",
    params: currentFilters(),
  });
  if (hasFailed(answer)) showRejectedResponse(answer);
  itemsCppa.value = answer.data;
  appStore.drawer = false;
  calcularTotalAdministrativo({ data: answer.data });
  overlay.value = false;
  offcanvas.value = false;
}
function calcularTotalOperativo({ data }: { data: CuentaPagarProveedor[] }) {
  totalOperativo.value = [];
  let totalNoLlegadaDolares = 0;
  let totalLlegadaDolares = 0;
  let totalDolares = 0;

  let totalLlegadaSoles = 0;
  let totalNoLlegadaSoles = 0;
  let totalSoles = 0;
  if (data) {
    data.forEach((element) => {
      element.details.forEach((element2) => {
        if (element2.symbol == "USD") {
          if (element2.llegada == 0) {
            totalNoLlegadaDolares += parseFloat(element2.total_pagar);
            totalDolares += parseFloat(element2.total_pagar);
          }
          if (element2.llegada == 1) {
            totalLlegadaDolares += parseFloat(element2.total_pagar);
            totalDolares += parseFloat(element2.total_pagar);
          }
        } else {
          if (element2.llegada == 0) {
            totalNoLlegadaSoles += parseFloat(element2.total_pagar);
            totalSoles += parseFloat(element2.total_pagar);
          }
          if (element2.llegada == 1) {
            totalLlegadaSoles += parseFloat(element2.total_pagar);
            totalSoles += parseFloat(element2.total_pagar);
          }
        }
      });
    });
  }
  totalOperativo.value.push(
    {
      moneda: "USD",
      llegada: parseFloat(String(totalLlegadaDolares)).toFixed(2),
      no_llegada: parseFloat(String(totalNoLlegadaDolares)).toFixed(2),
      total: parseFloat(String(totalDolares)).toFixed(2),
    },
    {
      moneda: moneda.value,
      llegada: parseFloat(String(totalLlegadaSoles)).toFixed(2),
      no_llegada: parseFloat(String(totalNoLlegadaSoles)).toFixed(2),
      total: parseFloat(String(totalSoles)).toFixed(2),
    },
  );
}
function calcularTotalAdministrativo({ data }: { data: CuentaPagarAdmin[] }) {
  totalAdministrativo.value = [];
  let totalMontoDolares = 0;
  let IgvDolares = 0;
  let totalDolares = 0;

  let totalMontoSoles = 0;
  let IgvSoles = 0;
  let totalSoles = 0;
  if (data) {
    data.forEach((element) => {
      element.details.forEach((element2) => {
        if (element2.symbol == "USD") {
          totalMontoDolares += parseFloat(element2.monto);
          IgvDolares += parseFloat(element2.igv);
          totalDolares += parseFloat(element2.total);
        } else {
          totalMontoSoles += parseFloat(element2.monto);
          IgvSoles += parseFloat(element2.igv);
          totalSoles += parseFloat(element2.total);
        }
      });
    });
  }
  totalAdministrativo.value.push(
    {
      moneda: "USD",
      monto: parseFloat(String(totalMontoDolares)).toFixed(2),
      igv: parseFloat(String(IgvDolares)).toFixed(2),
      total: parseFloat(String(totalDolares)).toFixed(2),
    },
    {
      moneda: moneda.value,
      monto: parseFloat(String(totalMontoSoles)).toFixed(2),
      igv: parseFloat(String(IgvSoles)).toFixed(2),
      total: parseFloat(String(totalSoles)).toFixed(2),
    },
  );
  appStore.spiner = false;
}
function programar({ item = null, tipo: tipoPago = 1 }: { item?: CuentaPagarProveedor | CuentaPagarAdmin | null; tipo?: number | null }) {
  selected.value = [];
  tipo.value = tipoPago;
  let index = 0;
  switch (tipoPago) {
    case 1:
      headerProgramacion.value = [
        { title: "Expediente", key: "nro_master" },
        { title: "Consignatario", key: "nameconsigner" },
        { title: "Fecha Disponibilidad", key: "fecha_disponibilidad" },
        { title: "Moneda", key: "symbol" },
        { title: "Monto Pagar", key: "total_pagar" },
      ];
      nameProveedor.value = (item as CuentaPagarProveedor).nameproveedor;
      details.value = unscheduledLines((item as CuentaPagarProveedor).details);

      details.value.forEach((element) => {
        element.index = index;
        index++;
      });
      break;
    case 2:
      headerProgramacion.value = [
        { title: "Consignatario", key: "nameconsigner" },
        { title: "Fecha Registro", key: "fecha" },
        { title: "Moneda", key: "symbol" },
        { title: "Monto Pagar", key: "monto" },
      ];
      nameProveedor.value = (item as CuentaPagarAdmin).nameconsigner;
      details.value = unscheduledLines((item as CuentaPagarAdmin).details);
      details.value.forEach((element) => {
        element.index = index;
        index++;
      });
      break;
    default:
      break;
  }
  dialogNuevoPago.value = true;
}
async function enviarProgramacion() {
  const answer = await request({
    method: "post",
    url: import.meta.env.VITE_URL_MAIN + "setProgrammedPayment",
    data: {
      id: programend_id.value,
      tipo: tipo.value,
      fecha: fechaNuevaProgramacion.value,
      details: selected.value,
      id_branch: sessionBranchId(),
    },
  });
  if (!answer.estadoflag) {
    showRejectedResponse(answer);
    return;
  }
  await Swal.fire({ icon: "success", text: answer.mensaje });
  dialogNuevoPago.value = false;
  await limpiar();
}
async function filtrar() {
  appStore.spiner = true;
  await _getDebsToPay();
  await _getDebsToPayAdmin();
  await cargarAmarrados();
  appStore.spiner = false;
  offcanvas.value = false;
}
async function limpiar() {
  appStore.spiner = true;
  proveedorOp.value = [];
  llegadaOp.value = "";
  fechaOp.value = "";
  nro_expediente.value = "";
  await _getDebsToPay();
  await _getDebsToPayAdmin();
  appStore.spiner = false;
  offcanvas.value = false;
}
async function exportar() {
  exportando.value = true;
  await downloadExcel(
    {
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + "reportcxpexcel",
      params: { ...currentFilters(), nombre_impuesto: enterprisesStore.impuesto.nombre_impuesto, moneda: moneda.value },
    },
    `Reporte CxP - ${Date.now()}.xlsx`,
  );
  exportando.value = false;
}
async function exportarPDF() {
  const res = await Swal.fire({
    icon: "question",
    title: "¿Cómo deseas generar el PDF del reporte?",
    text: "Elige cómo deseas generar el PDF del reporte de cuentas por pagar:",
    showConfirmButton: true,
    confirmButtonText: "Generar",
    showDenyButton: true,
    denyButtonText: "Cancelar",
    allowOutsideClick: false,
    input: "radio",
    inputOptions: {
      1: "Generar PDF por Fecha de Vencimiento",
      2: "Generar PDF por Proveedor",
    },
    inputValidator: (value) => {
      if (!value) {
        return "Elige una opción para generar el PDF.";
      }
    },
  });
  if (!res.isConfirmed) return;
  exportandopdf.value = true;
  await downloadPdf(
    {
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + "exportarPDFCXP",
      params: { ...currentFilters(), tipo_reporte: res.value, nombre_impuesto: enterprisesStore.impuesto.nombre_impuesto, moneda: moneda.value },
    },
    `Reporte CxP - ${Date.now()}.pdf`,
  );
  exportandopdf.value = false;
}
async function mostrarComentariosOp(data: Partial<CuentaPagarProveedor> = {}) {
  dataCXP.value = {
    ...data,
    proveedor: data.nameproveedor ? data.nameproveedor : "",
    esoperativo: true,
    esadministrativo: false,
  };
  dialogComentarios.value = !dialogComentarios.value;

  await getComentarios();
}
function agregarComentarioOp() {
  comentario.value = {
    ...comentario.value,
    id_proveedor: dataCXP.value.id ? dataCXP.value.id : null,
    esoperativo: true,
    esadministrativo: false,
  };

  dialogNuevoComentario.value = !dialogNuevoComentario.value;
}
async function mostrarComentariosAdmin(data: Partial<CuentaPagarAdmin> = {}) {
  dataCXP.value = {
    ...data,
    id: data.id_proveedor ? data.id_proveedor : null,
    proveedor: data.nameconsigner ? data.nameconsigner : "",
    esoperativo: false,
    esadministrativo: true,
  };
  dialogComentarios.value = !dialogComentarios.value;

  await getComentarios();
}
function agregarComentarioAdmin() {
  comentario.value = {
    ...comentario.value,
    id_proveedor: dataCXP.value.id ? dataCXP.value.id : null,
    esoperativo: false,
    esadministrativo: true,
  };

  dialogNuevoComentario.value = !dialogNuevoComentario.value;
}
async function getComentarios() {
  lstComentarios.value = [];
  loadingDataTableComentarios.value = true;
  const answer = await request<RegistroComentario>({
    method: "get",
    url: import.meta.env.VITE_URL_MAIN + "listarComentariosCXP",
    params: { id_proveedor: dataCXP.value.id },
  });
  if (hasFailed(answer)) showRejectedResponse(answer);
  lstComentarios.value = answer.data.filter((v) => (dataCXP.value.esoperativo ? !!v.esoperativo : !!v.esadministrativo));
  loadingDataTableComentarios.value = false;
}
async function guardarComentario() {
  if (!(await frmComentario.value!.validate()).valid) return;
  loadingBotonGuardarComentario.value = true;
  const answer = await request({
    method: "post",
    url: import.meta.env.VITE_URL_MAIN + "insertarComentarioCXP",
    data: {
      id_proveedor: comentario.value.id_proveedor,
      texto: comentario.value.texto,
      esoperativo: comentario.value.esoperativo,
      esadministrativo: comentario.value.esadministrativo,
    },
  });
  loadingBotonGuardarComentario.value = false;
  if (!answer.estadoflag) {
    showRejectedResponse(answer);
    return;
  }
  Swal.fire({ icon: "success", text: answer.mensaje });
  dialogNuevoComentario.value = false;
  comentario.value.texto = "";
  await getComentarios();
}
// async limpiar() {
//   this.$store.state.spiner = true;
//   this.tipo == 1
//     ? await this._getDebsToPay()
//     : await this._getDebsToPayAdmin();
//   this.$store.state.spiner = false;
// },

onMounted(async () => {
  moneda.value = JSON.parse(
    sessionStorage.getItem("dataBranch") as string,
  )[0].moneda[0].acronym;
  offcanvas.value = false;
  appStore.spiner = true;
  cabTotalAdministrativo.value[2]!.title =
    enterprisesStore.impuesto.nombre_impuesto as string;
  await Promise.all([
    _getDebsToPay(),
    _getDebsToPayAdmin(),
    cargarAmarrados(),
    pricingStore.getModulesEntities(),
    appStore.cargarProveedores(),
    gastosStore.cargarGasto(),
    enterprisesStore.obtenerImpuestoXEmpresa(),
    balancesStore.getCargarTipoSubGastos(),
  ]);

  appStore.spiner = false;
  programend_id.value = (
    (programacionesStore.listProgramacion as ProgramacionPago[]).filter(
      (v) => v.programend_select == true,
    )[0] || ({} as ProgramacionPago)
  ).programend_id;
});
</script>

<template>
  <v-container fluid>
    <v-card elevation="0">
      <v-card-title class="d-flex align-center flex-wrap cuentas-titulo">
        <h3>REPORTE DE CUENTAS POR PAGAR</h3>
        <v-spacer />
        <v-btn
          class="ml-5"
          color="primary"
          elevation="0"
          size="small"
          variant="plain"
          @click="offcanvas = !offcanvas"
        >
          <v-icon>mdi-filter-multiple</v-icon> FILTRAR
        </v-btn>

        <v-btn
          color="#1D6F42"
          class="mx-1"
          v-if="can('debstopay', 'EXPORTAR')"
          @click="exportar"
          :loading="exportando"
          size="small"
          variant="plain"
        >
          <v-icon>mdi-file-excel</v-icon> EXCEL
        </v-btn>
        <v-btn
          class="ml-5"
          color="red"
          :loading="exportandopdf"
          v-if="can('debstopay', 'EXPORTAR')"
          @click="exportarPDF()"
          elevation="0"
          size="small"
          variant="plain"
        >
          <v-icon>mdi-file-pdf-box</v-icon> PDF
        </v-btn>
      </v-card-title>
      <v-card-text>
        <v-row>
          <v-col
            cols="12"
            md="6"
            class="px-2 px-md-10"
          >
            <h5>TOTAL OPERATIVO</h5>
            <v-data-table
              :headers="cabTotalOperativo"
              :items="totalOperativo"
              hide-default-footer
              no-data-text="Aún no hay totales operativos."
            />
          </v-col>
          <v-col
            cols="12"
            md="6"
            class="px-2 px-md-10"
          >
            <h5>TOTAL ADMINISTRATIVO</h5>
            <v-data-table
              :headers="cabTotalAdministrativo"
              :items="totalAdministrativo"
              hide-default-footer
              no-data-text="Aún no hay totales administrativos."
            />
          </v-col>
        </v-row>

        <v-data-table
          v-if="dataList"
          :headers="headersdbp"
          :mobile="smAndDown"
          :items="itemsCpp"
          :search="search"
          no-data-text="No hay cuentas por pagar operativas con estos filtros. Cambia o limpia los filtros."
          v-model:expanded="expanded"
          item-value="nameproveedor"
          show-expand
          expand-on-click
        >
          <template #[`item.nameproveedor`]="{ item }">
            <div class="d-flex align-center flex-wrap ga-2 cuentas-celda">
              <div class="cuentas-nombre">
                {{ item.nameproveedor }}
              </div>
              <div class="ml-auto d-flex align-center flex-wrap ga-2 cuentas-acciones">
                <!-- Solicitar Pago: mismo botón que "Solicitar" de Control de Gastos > Costos -->
                <v-btn
                  v-if="can('debstopay', 'NUEVO') && item.id"
                  size="small"
                  variant="flat"
                  color="primary"
                  prepend-icon="mdi-send-outline"
                  class="solreq__btn"
                  @click.stop="abrirSolicitudPago(item)"
                >
                  Solicitar Pago
                </v-btn>
                <v-btn
                  size="small"
                  color="primary"
                  @click.stop="mostrarComentariosOp(item)"
                >
                  <v-icon
                    size="small"
                    class="mr-1"
                  >
                    mdi-comment
                  </v-icon> Comentarios
                </v-btn>
              </div>
            </div>
          </template>

          <template #expanded-row="{ item }">
            <tr>
              <td colspan="11">
                <div class="cuentas-detalle">
                  <v-table
                    class="cuentas-tabla"
                    style="width: 100%"
                  >
                    <thead>
                      <tr style="background: #fff1cf">
                        <th>Expediente</th>
                        <th>Correlativo Factura</th>
                        <th>Correlativo Programación</th>
                        <th>Cliente</th>
                        <th>Facturas</th>
                        <th>Fecha Disponibilidad</th>
                        <th>Total a Pagar</th>
                        <th>Status</th>
                        <!-- <th>Pagado Cliente</th> -->
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        style="background: #fff1cf"
                        v-for="(child, index) of item.details"
                        :key="index"
                      >
                        <td data-label="Expediente">
                          {{ child.nro_master }}
                          <v-icon
                            v-if="child.controlgastoegreso == 1"
                            @click="editControl(child)"
                          >
                            mdi-eye
                          </v-icon>

                          <v-icon
                            v-if="child.programado == 0 && can('debstopay', 'NUEVO')"
                            @click="
                              nuevaFecha({
                                item: item,
                                tipo: 1,
                              })
                            "
                          >
                            mdi-clock-outline
                          </v-icon>
                          <!-- expediente amarrado a una solicitud de pago -->
                          <SolicitudAmarradaChip
                            v-for="sol in amarradoPago(child)"
                            :key="sol.id_solicitud!"
                            :solicitud="sol"
                            tipo="pago"
                            :eliminando="accionesSolicitud.eliminando.value === sol.id_solicitud"
                            @ver="accionesSolicitud.ver(sol, { id: Number(sol.id_proveedor ?? item.id), nombre: item.nameproveedor })"
                            @editar="accionesSolicitud.editar(sol, { id: Number(sol.id_proveedor ?? item.id), nombre: item.nameproveedor })"
                            @eliminar="accionesSolicitud.eliminar(sol)"
                          />
                        </td>
                        <td data-label="Correlativo Factura">
                          {{ child.code_correlativo }}
                        </td>
                        <td data-label="Correlativo Programación">
                          {{ child.programado_correlativo }}
                        </td>
                        <td data-label="Cliente">
                          {{ child.nameconsigner }}
                        </td>
                        <td data-label="Facturas">
                          {{ child.expedientes }}
                        </td>
                        <td data-label="Fecha Disponibilidad">
                          {{ child.fecha_disponibilidad }}
                        </td>
                        <td data-label="Total a Pagar">
                          {{ child.symbol }}
                          {{ parseFloat(child.total_pagar).toFixed(2) }}
                        </td>
                        <td data-label="Status">
                          {{ child.llegada == 1 ? "LLEGADA" : "NO LLEGADA" }}
                        </td>
                        <!-- <td>
                          {{ child.pagado == 1 ? "SI" : "NO" }}
                        </td> -->
                      </tr>
                    </tbody>
                  </v-table>
                </div>
              </td>
            </tr>
          </template>
        </v-data-table>

        <v-card-title primary-title>
          REPORTE DE CUENTAS POR PAGAR ADMINISTRATIVAS
        </v-card-title>

        <!-- @vue-expect-error expanded is typed by the item key but holds the items -->
        <v-data-table
          :search="search"
          :headers="headersdbpa"
          :items="itemsCppa"
          :mobile="smAndDown"
          no-data-text="No hay cuentas por pagar administrativas con estos filtros. Cambia o limpia los filtros."
          v-model:expanded="expandeda"
          item-value="nameconsigner"
          return-object
          show-expand
          @click:row="(event: Event, { item }: { item: CuentaPagarAdmin }) => clickRowa(item, event)"
        >
          <template #[`item.nameconsigner`]="{ item }">
            <div class="d-flex align-center flex-wrap ga-2 cuentas-celda">
              <div class="cuentas-nombre">
                {{ item.nameconsigner }}
              </div>
              <!-- Solicitar Pago de los documentos administrativos (mismo botón que la parte operativa) -->
              <v-btn
                v-if="can('debstopay', 'NUEVO') && item.id_proveedor"
                size="small"
                variant="flat"
                color="primary"
                prepend-icon="mdi-send-outline"
                class="solreq__btn ml-auto"
                @click.stop="abrirSolicitudPagoAdmin(item)"
              >
                Solicitar Pago
              </v-btn>
              <v-btn
                size="small"
                color="primary"
                :class="{ 'ml-auto': !(can('debstopay', 'NUEVO') && item.id_proveedor) }"
                @click.stop="mostrarComentariosAdmin(item)"
              >
                <v-icon
                  size="small"
                  class="mr-1"
                >
                  mdi-comment
                </v-icon> Comentarios
              </v-btn>
            </div>
          </template>

          <template #expanded-row="{ item }">
            <tr>
              <td colspan="11">
                <div class="cuentas-detalle">
                  <v-table
                    class="cuentas-tabla"
                    style="width: 100%"
                  >
                    <thead>
                      <tr style="background: #fff1cf">
                        <th>Acción</th>
                        <th>Factura</th>
                        <th>Fecha Registro</th>
                        <th>Monto</th>
                        <th>
                          {{ enterprisesStore.impuesto.nombre_impuesto }}
                        </th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        style="background: #fff1cf"
                        v-for="child of item.details"
                        :key="child.id"
                      >
                        <td data-label="Acción">
                          <v-icon
                            v-if="child.programado == 0 && can('debstopay', 'NUEVO')"
                            @click="nuevaFecha({ item: item, tipo: 2 })"
                          >
                            mdi-clock-outline
                          </v-icon>
                        </td>
                        <td data-label="Factura">
                          {{ child.nro_factura }}
                        </td>
                        <td data-label="Fecha Registro">
                          {{ child.fecha }}
                        </td>
                        <td data-label="Monto">
                          {{ child.symbol }} {{ child.monto }}
                        </td>
                        <td :data-label="enterprisesStore.impuesto.nombre_impuesto">
                          {{ child.symbol }} {{ child.igv }}
                        </td>
                        <td data-label="Total">
                          {{ child.symbol }} {{ child.total }}
                        </td>
                      </tr>
                    </tbody>
                  </v-table>
                </div>
              </td>
            </tr>
          </template>
        </v-data-table>
      </v-card-text>
    </v-card>

    <!--COMENTARIOS-->
    <v-dialog
      v-model="dialogComentarios"
      persistent
      :width="smAndDown ? undefined : '70%'"
      :fullscreen="smAndDown"
    >
      <v-card>
        <v-card-title class="d-flex align-center flex-wrap cuentas-titulo">
          Estados/Comentarios de la CxP - {{ dataCXP.proveedor }}
          <v-spacer />
          <template v-if="dataCXP.esoperativo && can('debstopay', 'NUEVO')">
            <v-btn
              rounded
              size="small"
              color="primary"
              @click="agregarComentarioOp"
            >
              Nuevo Comentario
            </v-btn>
          </template>
          <template v-else-if="dataCXP.esadministrativo && can('debstopay', 'NUEVO')">
            <v-btn
              rounded
              size="small"
              color="primary"
              @click="agregarComentarioAdmin"
            >
              Nuevo Comentario
            </v-btn>
          </template>
        </v-card-title>
        <v-card-text>
          <v-data-table
            :headers="headersLstComentarios"
            :items="lstComentarios"
            :mobile="smAndDown"
            class="elevation-1"
            no-data-text="Este proveedor aún no tiene comentarios. Agrega el primero con Nuevo Comentario."
            :loading="loadingDataTableComentarios"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            size="small"
            color="error"
            @click="dialogComentarios = !dialogComentarios"
          >
            Cerrar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <!--NUEVO COMENTARIO-->
    <v-dialog
      v-model="dialogNuevoComentario"
      persistent
      :width="smAndDown ? undefined : '50%'"
      :fullscreen="smAndDown"
    >
      <v-card>
        <v-card-title class="d-flex align-center flex-wrap cuentas-titulo">
          Registro de Estado/Comentario de la CxP - {{ dataCXP.proveedor }}
          <v-spacer />
          <v-btn
            variant="text"
            icon
            color="default"
            @click="dialogNuevoComentario = !dialogNuevoComentario"
          >
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-form ref="frmComentario">
            <v-text-field
              density="compact"
              label="Fecha"
              v-model="comentario.fecha"
              type="date"
              readonly
            />
            <v-autocomplete
              density="compact"
              label="Ejecutivo"
              :items="pricingStore.listEjecutivo"
              item-title="name"
              item-value="id_entitie"
              v-model="comentario.id_ejecutivo"
              :rules="[(v) => !!v || 'Dato requerido']"
              readonly
            />
            <v-textarea
              density="compact"
              label="Estado/Comentario"
              v-model="comentario.texto"
              rows="4"
              auto-grow
              :rules="[(v) => !!v || 'Dato requerido']"
            />
          </v-form>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            size="small"
            color="success"
            @click="guardarComentario"
            :loading="loadingBotonGuardarComentario"
          >
            Guardar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog
      max-width="400"
      v-model="dialogPdf"
    >
      <v-card>
        <v-card-title> Opción de PDF </v-card-title>
        <v-card-text>
          <v-radio-group v-model="radiopdf">
            <v-radio
              value="1"
              label="Reporte Simple"
            />
            <v-radio
              value="2"
              label="Reporte Detallado"
            />
          </v-radio-group>
        </v-card-text>
        <v-card-actions>
          <v-btn
            v-if="radiopdf != ''"
            color="primary"
            @click="_exportPdf()"
            variant="outlined"
          >
            EXPORTAR
          </v-btn>
          <v-spacer />
          <v-btn
            color="red"
            @click="dialogPdf = false"
            variant="outlined"
          >
            Cerrar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog
      v-model="dialogNuevoPago"
      scrollable
      persistent
      :max-width="smAndDown ? undefined : '70%'"
      :fullscreen="smAndDown"
    >
      <v-card>
        <v-card-title
          class="d-flex align-center flex-wrap"
          primary-title
        >
          Programación de Pago del Proveedor {{ nameProveedor }}
          <v-spacer />
          <v-btn
            variant="text"
            icon
            color="default"
            @click="dialogNuevoPago = !dialogNuevoPago"
          >
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-row>
            <v-col
              cols="3"
              v-if="!nuevaFechaFlag"
            >
              <v-autocomplete
                :items="
                  (programacionesStore.listProgramacion as ProgramacionPago[]).filter(
                    (v) => v.programend_id != 0,
                  )
                "
                item-title="programend_fecha"
                item-value="programend_id"
                v-model="programend_id"
              />
            </v-col>

            <v-col
              cols="3"
              v-if="nuevaFechaFlag"
            >
              <v-text-field
                type="date"
                v-model="fechaNuevaProgramacion"
              />
            </v-col>
            <v-col cols="3">
              <v-spacer />
              <v-btn
                color="success"
                @click="enviarProgramacion()"
                :disabled="selected.length == 0"
              >
                Programar
              </v-btn>
            </v-col>
            <v-col cols="12">
              <v-data-table
                v-model="selected"
                :headers="headerProgramacion"
                :items="details"
                :mobile="smAndDown"
                no-data-text="Todas las cuentas de este proveedor ya están programadas."
                item-value="index"
                return-object
                show-select
                class="elevation-0"
              />
            </v-col>
          </v-row>
        </v-card-text>
      </v-card>
    </v-dialog>
    <SolicitudReporteDialog
      v-model="dialogSolicitud"
      tipo="pago"
      :entidad="entidadSolicitud"
      @guardado="cargarAmarrados"
    />
    <!-- Reporte de CxP Administrativas: la solicitud con los documentos administrativos -->
    <SolicitudReporteDialog
      v-model="dialogSolicitudAdmin"
      tipo="pago"
      administrativa
      :entidad="entidadSolicitudAdmin"
    />
    <!-- ver / editar una solicitud registrada desde el reporte -->
    <SolicitudReporteDialog
      v-model="accionesSolicitud.abierto.value"
      tipo="pago"
      :entidad="accionesSolicitud.entidad.value"
      :solicitud="accionesSolicitud.solicitud.value"
      :modo="accionesSolicitud.modo.value"
      :autorizacion="accionesSolicitud.autorizacion.value"
      @guardado="cargarAmarrados"
    />

    <v-navigation-drawer
      v-model="offcanvas"
      v-if="offcanvas"
      absolute
      location="right"

      width="20%"
    >
      <v-card>
        <v-card-title primary-title>
          FILTRO PAGOS
        </v-card-title>
        <v-card-text>
          <v-row>
            <v-col
              cols="12"
              class="py-0 my-0"
            >
              <v-autocomplete
                clearable
                v-model="proveedorOp"
                label="Proveedores"
                :items="provedores"
                item-title="namelong"
                item-value="id"
                multiple
                chips
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col
              cols="12"
              class="py-0 my-0"
            >
              <v-text-field
                name="name"
                label="Nro Expediente"
                v-model="nro_expediente"
                clearable
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col
              cols="12"
              class="py-0 my-0"
            >
              <v-autocomplete
                clearable
                v-model="gasto"
                label="Gasto"
                :items="gastosStore.list"
                item-title="description"
                item-value="id"
                multiple
                chips
                density="compact"
                variant="outlined"
              />
            </v-col>
            <v-col
              cols="12"
              class="py-0 my-0"
            >
              <v-autocomplete
                clearable
                v-model="subgasto"
                label="Sub Gasto"
                :items="balancesStore.tiposubgastos.filter((v) => v.id != 0)"
                item-title="description"
                item-value="id"
                multiple
                chips
                density="compact"
                variant="outlined"
              />
            </v-col>
            <v-col
              cols="12"
              class="py-0 my-0"
            >
              <v-text-field
                label="Fecha Hasta"
                type="date"
                v-model="fechaOp"
                clearable
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col
              cols="12"
              class="py-0 my-0"
            >
              <p class="py-0 my-0">
                Estado:
              </p>
              <v-radio-group
                density="compact"
                v-model="llegadaOp"
                inline
                class="py-0 my-0"
              >
                <v-radio
                  label="Llegada"
                  value="1"
                />

                <v-radio
                  label="No llegada"
                  value="0"
                />
              </v-radio-group>
            </v-col>
          </v-row>
        </v-card-text>
      </v-card>

      <v-card>
        <v-card-actions>
          <v-btn
            color="success"
            @click="filtrar"
          >
            Aceptar
          </v-btn>
          <v-btn
            color="error"
            @click="limpiar"
          >
            Limpiar
          </v-btn>
          <v-btn
            color="info"
            @click="offcanvas = !offcanvas"
          >
            Cancelar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-navigation-drawer>
  </v-container>
</template>

<style lang="scss">
.v-data-table > .v-table__wrapper tbody tr.v-data-table__tr:has(> .v-data-table__td--expanded-row .mdi-chevron-up),
.v-data-table > .v-table__wrapper tbody tr.v-data-table__tr:has(> .v-data-table__td--expanded-row .mdi-chevron-up) + tr {
  background: #ffccab;
}
</style>

<style lang="scss" scoped>
/* "Solicitar Pago": mismo estilo que el botón "Solicitar" de Control de Gastos > Costos */
.cuentas-acciones :deep(.solreq__btn) {
  flex-shrink: 0;
  text-transform: none;
  letter-spacing: 0;
  font-weight: 600;
}
/* celular / tablet: cada fila del detalle expandido es una tarjeta "etiqueta: valor" (en la web sigue la tabla) */
@media (max-width: 959.98px) {
  .cuentas-detalle {
    width: 0;
    min-width: 100%;
  }
  .cuentas-tabla :deep(thead) {
    display: none;
  }
  .cuentas-tabla :deep(table),
  .cuentas-tabla :deep(tbody) {
    display: block;
    width: 100%;
  }
  .cuentas-tabla :deep(tbody tr) {
    display: block;
    margin: 8px 0;
    padding: 4px 12px;
    border: 1px solid #f1d59b;
    border-radius: 10px;
    background: #fff7e3 !important;
  }
  .cuentas-tabla :deep(tbody td) {
    display: block;
    height: auto !important;
    min-height: 34px;
    padding: 7px 0 !important;
    border-bottom: 1px dashed #efd9a8 !important;
    text-align: right;
    overflow-wrap: anywhere;
  }
  .cuentas-tabla :deep(tbody td:last-child) {
    border-bottom: 0 !important;
  }
  .cuentas-tabla :deep(tbody td[data-label])::before {
    content: attr(data-label);
    float: left;
    max-width: 48%;
    margin-right: 12px;
    color: #6b5a33;
    font-weight: 600;
    text-align: left;
  }
  .cuentas-tabla :deep(tbody td)::after {
    content: "";
    display: block;
    clear: both;
  }
}
/* títulos largos (reporte y comentarios): bajan de línea en vez de cortarse */
.cuentas-titulo {
  row-gap: 4px;
  white-space: normal;
  overflow-wrap: anywhere;
}
@media (max-width: 599.98px) {
  .cuentas-titulo h3 {
    flex: 1 1 100%;
    font-size: 1.05rem;
  }
  .cuentas-titulo :deep(.v-btn.ml-5) {
    margin-left: 0 !important;
  }
}
/* celular / tablet (tabla en tarjetas): el nombre y los botones bajan de línea sin salirse */
.cuentas-celda {
  min-width: 0;
  max-width: 100%;
}
:deep(.v-data-table__tr--mobile .v-data-table__td-value):has(.cuentas-celda) {
  min-width: 0;
  max-width: 65%;
}
:deep(.v-data-table__tr--mobile) .cuentas-celda {
  justify-content: flex-end;
  text-align: right;
}
:deep(.v-data-table__tr--mobile) .cuentas-nombre {
  flex: 1 1 100%;
  overflow-wrap: anywhere;
}
</style>
