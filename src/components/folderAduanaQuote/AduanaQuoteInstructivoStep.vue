<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { useRoute, useRouter } from "vue-router";
import Swal from "sweetalert2";
import moment from "moment";
import axios from "@/api/http";
import FechasMasterCotizacion from "@/components/comun/FechasMasterCotizacion.vue";
import FileSequenceInstructivo from "@/components/comun/FileSequenceInstructivo.vue";
import MasterSelectDialog from "@/components/comun/MasterSelectDialog.vue";
import AprobarDestinoDialog from "@/components/comun/AprobarDestinoDialog.vue";
import TelefonoVista from "@/components/comun/TelefonoVista.vue";
import QuoteInTrafficNotice from "@/components/folderTraffic/QuoteInTrafficNotice.vue";
import { useQuoteTrafficSend } from "@/composables/useQuoteTrafficSend";
import { usePermissions } from "@/composables/usePermissions";
import { abrirArchivo } from "@/composables/useVisorArchivo";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { useAppStore } from "@/stores/app";
import { usePricingStore } from "@/stores/pricing";
import type { AduanaInstructivoData } from "@/types/aduanaQuote";
import type { ExpedienteMaster, HouseAsociadoMaster } from "@/types/cotizacion";
import { accent, aduanaNotice, pill } from "@/utils/aduanaNotice";
import { askExpedienteKind, askMasterAvailabilityDate } from "@/utils/expedienteChoice";
import { generateIdempotencyKey } from "@/utils/idempotencia";
import { validarReemplazoAprobacion } from "@/utils/validarReemplazoAprobacion";
import { reversarCotizacion } from "@/utils/reversarCotizacion";
import { rowsOf } from "@/utils/request";
import { sessionBranchId, sessionSucursal, sessionUser } from "@/utils/sesion";
import type { SendTarget } from "@/utils/trafficSend";
import { applyToPricingStore, pricingStateFromAduanaQuote } from "./aduanaQuoteInstructivoAdapter";
import { approvalBlocker, instructivoPrintPayload, usedOptions, validityDaysLeftWhenShort } from "./aduanaQuoteApproval";
import { approveAduanaQuote, getAduanaInstructivoData, printAduanaInstructivo, type AduanaApproval } from "./aduanaQuoteInstructivoApi";
import { dollars } from "./aduanaQuoteFormat";

/** Step 5 of a saved Aduanas quote: Pricing's "Instructivo de embarque" step, sending the quote to Operaciones. */

const aduanaStore = useAduanaQuoteStore();
const pricingStore = usePricingStore();
const appStore = useAppStore();
const route = useRoute();
const router = useRouter();
const { can } = usePermissions();
const canModify = can("aduanaQuoteList", "MODIFICAR");

const quote = computed(() => aduanaStore.saved!);
const quoteId = computed(() => String(quote.value.id));
const data = ref<AduanaInstructivoData | null>(null);
const approved = computed(() => Boolean(quote.value.approved_at));
const today = () => moment().format("YYYY-MM-DD");

const optionCostos = [
  { id: "1", text: "Reemplazar los nuevos costos, ya existentes de proveedores" },
  { id: "2", text: "Sumar los nuevos costos, a los costos ya existentes de proveedores" },
];
const optionHouse = [
  { id: "1", text: "Reemplazar los nuevos montos, ya existente del house" },
  { id: "2", text: "Sumar los nuevos montos, a los costos ya existentes del house" },
];

const quoteTraffic = useQuoteTrafficSend({
  quoteKind: "ADUANA_QUOTE",
  quoteId: () => quoteId.value,
  approved: () => approved.value,
  reloadQuote: () => Promise.all([aduanaStore.refreshSaved(), cargarInstructivo()]),
});
const pendingTrafficFile = quoteTraffic.pendingFile;
const seleccionQuoteAprobar = ref(false);
const sendTarget = quoteTraffic.target;
const nro_propuesta = ref<number | string>("");
const sendTargets = computed<SendTarget[]>(() => (canModify ? quoteTraffic.targets.value : []));
const opcionesAprobables = computed(() =>
  usedOptions(quote.value).map((option) => ({
    value: option.number,
    titulo: `Opción ${option.number}`,
    detalle: `Válida hasta ${moment(option.valid_until).format("DD/MM/YYYY")}`,
  })),
);

const dialogSequenceInstructivo = ref(false);
const modoVista = ref(false);
const sendingInstructivo = shallowRef(false);
const verPrevisualizacion = ref(true);
const verDatosPreview = ref(true);
const instructivoDestino = computed<SendTarget>(() => {
  if (sendingInstructivo.value && sendTarget.value) return sendTarget.value;
  return pendingTrafficFile.value ? "TRAFFIC" : "OPERATIONS";
});

const aprobarflag = ref(false);
const loading = ref(false);
const dialogCostos = ref(false);
const dialogReplaceCosts = ref(false);
const dialogHouse = ref(false);
const dialogCorrelativos = ref(false);
const correlativos = ref<{ code: string }[]>([]);
const correlativoPrincipal = computed(() => correlativos.value[0] ?? { code: "" });
const correlativosSecundarios = computed(() => correlativos.value.slice(1));
const lstHouse = ref<HouseAsociadoMaster[]>([]);
const id_exp = ref<number | string>("");
const id_house = ref<number | string>(0);
const id_opcion = ref<number | string>("0");
const id_opcion_house = ref<number | string>("0");
const url_folderonedrive = ref<string | undefined>("");
const textValidacionPago = ref("");
const activarBtnContinuar = ref(false);
let idempotencyKey = generateIdempotencyKey();
let mastersListos: Promise<unknown> = Promise.resolve();

const isGroupedMaster = computed(() => {
  if (id_opcion.value != 1) return false;
  const master = appStore.itemsMasterList.find((v: ExpedienteMaster) => v.id == id_exp.value);
  return Boolean(master?.code_master?.includes("CLIENTE VARIOS"));
});
const activarBotonAsociarMaster = computed(() => !isGroupedMaster.value);
const mostrarMensajeClienteVariosExp = isGroupedMaster;

const approvalState = computed(() => {
  if (pendingTrafficFile.value) return `EN TRÁFICO ${pendingTrafficFile.value.code_traffic}`;
  return approved.value ? "APROBADO" : "POR APROBAR";
});
const nroPropuestaActual = computed(() => usedOptions(quote.value)[0]?.number ?? "");
const usedOption = computed(() => usedOptions(quote.value)[0]);
const numero = (valor: unknown, decimales = 2) =>
  Number(valor ?? 0).toLocaleString("en-US", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

const datosEmbarque = computed(() => {
  const q = quote.value;
  const datos = [
    { label: "Tipo de Embarque", icono: "mdi-ferry", valor: [q.modality, q.shipment, q.incoterm].filter(Boolean).join(" - ") || "—" },
    { label: "Origen – Destino", icono: "mdi-map-marker-path", valor: `${q.port_origin || "—"} – ${q.port_destination || "—"}` },
  ];
  if (q.containers.length) {
    datos.push({
      label: "Contenedores",
      icono: "mdi-truck-cargo-container",
      valor: q.containers.map((c) => `${c.quantity} x ${c.name}`).join(", "),
    });
  } else {
    datos.push(
      { label: "Bultos", icono: "mdi-package-variant", valor: numero(q.packages, 0) },
      { label: "Peso", icono: "mdi-weight-kilogram", valor: `${numero(q.weight_kg)} kg` },
      { label: "Volumen", icono: "mdi-cube-outline", valor: `${numero(q.volume_m3)} m³` },
    );
  }
  return datos;
});
const serviciosVista = computed(() =>
  [...new Set(quote.value.options.flatMap((option) => option.lines.map((line) => line.section_name)))].map((nombre) => ({
    nombre,
    si: true,
    icono: /almac/i.test(nombre) ? "mdi-warehouse" : "mdi-file-document-check-outline",
  })),
);
const detallesImportantes = computed(() => {
  const lista: { label: string; icono: string; valor: string; clase: string; alerta?: boolean; archivo?: { ruta: string; name: string } }[] = [];
  const { dangerous_goods: peligrosa, exonera_advalorem: exonera, partida_arancelaria: partida, captura_advalorem: captura } = quote.value;
  if (typeof peligrosa === "boolean") {
    lista.push({
      label: "Carga IMO (peligrosa)",
      icono: "mdi-alert-outline",
      valor: peligrosa ? "Sí" : "No",
      clase: peligrosa ? "ie-pill--si" : "ie-pill--no",
      alerta: peligrosa,
    });
  }
  if (typeof exonera === "boolean") {
    lista.push({
      label: "Certificado de Origen (exonera Ad Valorem)",
      icono: "mdi-file-certificate-outline",
      valor: exonera ? "Sí" : "No",
      clase: exonera ? "ie-pill--si" : "ie-pill--no",
    });
  }
  if (exonera) {
    lista.push(
      { label: "Partida Arancelaria", icono: "mdi-barcode", valor: partida || "—", clase: "ie-pill--dato" },
      {
        label: "Captura de Aduana (SUNAT)",
        icono: "mdi-image-outline",
        valor: "Sin archivo",
        clase: "ie-pill--no",
        archivo: captura?.ruta ? captura : undefined,
      },
    );
  }
  return lista;
});
const resumen = computed(() => {
  const lines = usedOption.value?.lines ?? [];
  const ventas = lines.reduce((total, line) => total + line.sale_total, 0);
  const costos = lines.reduce((total, line) => total + line.cost_total, 0);
  const impuestos = (usedOption.value?.goods_taxes ?? []).filter((tax) => tax.applied).reduce((total, tax) => total + tax.amount, 0);
  return [
    { label: "Venta de servicios", valor: dollars(ventas) },
    { label: "Costo de servicios", valor: dollars(costos) },
    { label: "Profit", valor: dollars(ventas - costos) },
    { label: "Impuestos aduaneros", valor: dollars(impuestos) },
    { label: "Total a pagar", valor: dollars(ventas + impuestos) },
  ];
});

async function cargarInstructivo() {
  const answer = await getAduanaInstructivoData(quoteId.value);
  data.value = rowsOf(answer)[0] ?? null;
  if (!data.value) {
    aduanaNotice("failure", { title: "No pudimos cargar el instructivo", text: answer.mensaje || "Recarga la página e intenta de nuevo." });
    return;
  }
  applyToPricingStore(pricingStore, pricingStateFromAduanaQuote(quote.value, data.value));
}

function abrirCarpeta(url?: string | null) {
  if (!url) {
    aduanaNotice("notice", { title: "Esta cotización todavía no tiene carpeta", text: "Se crea con el expediente al enviarla a Operaciones." });
    return;
  }
  window.open(url, "_blank");
}

function irAControlDeGastos() {
  if (!data.value?.id_master) return;
  router.push({ name: "editControlGasto", params: { id: data.value.id_master, id_branch: sessionBranchId() } });
}

async function abrirSeleccionDeQuoteAAprobar() {
  const blocker = approvalBlocker(quote.value, today());
  if (blocker) {
    aduanaNotice("notice", { title: "No se puede aprobar la cotización", text: blocker });
    return;
  }
  const config = JSON.parse(sessionStorage.getItem("ConfigEmpresa") ?? "{}");
  if (!config.existemaster) {
    aduanaNotice("notice", { title: "Falta la numeración de expedientes", text: "Configúrala en tu empresa antes de enviar cotizaciones a Operaciones." });
    return;
  }
  mastersListos = appStore
    .cargarMaster(pricingStore.datosPrincipales as unknown as Parameters<typeof appStore.cargarMaster>[0])
    .catch((error) => console.error(error));
  nro_propuesta.value = usedOptions(quote.value)[0]!.number;
  seleccionQuoteAprobar.value = true;
}

// Aduanas quotes have no OneDrive folder, so Pricing's "Archivos a copiar" step is skipped.
function abrirModalListadoArchivos() {
  pricingStore.selectedFile = [];
  abrirSeleccionCorreo();
}

function abrirSeleccionCorreo() {
  const hasDraft = !!pricingStore.datosPrincipales.datosinstructivomanual;
  aduanaNotice("question", {
    title: hasDraft ? "¿Continuar el instructivo?" : "¿Empezar el instructivo?",
    text: hasDraft ? "Tienes un borrador guardado. Seguirás desde donde lo dejaste." : undefined,
    confirm: hasDraft ? "Continuar" : "Empezar",
    cancel: "Cancelar",
    allowEnterKey: false,
    allowEscapeKey: false,
  }).then((confirmacion) => {
    if (confirmacion.isConfirmed) {
      seleccionQuoteAprobar.value = false;
      modoVista.value = false;
      sendingInstructivo.value = true;
      dialogSequenceInstructivo.value = true;
    }
  });
}

function cerrarDialogoSequenceInstructivo() {
  if (modoVista.value) {
    dialogSequenceInstructivo.value = false;
    modoVista.value = false;
    return;
  }
  // El instructivo se guarda solo con cada dato y paso (y con "Guardar borrador"): al cerrar no se pierde nada.
  aduanaNotice("question", {
    title: "¿Cerrar el instructivo?",
    text: "Lo que llenaste queda guardado como borrador. Al abrirlo de nuevo seguirás desde el mismo paso.",
    confirm: "Sí, cerrar",
    cancel: "Cancelar",
    allowEnterKey: false,
    allowEscapeKey: false,
  }).then((res) => {
    if (res.isConfirmed) {
      dialogSequenceInstructivo.value = false;
      sendingInstructivo.value = false;
    }
  });
}

function abrirInstructivoAprobado() {
  modoVista.value = true;
  verDatosPreview.value = true;
  sendingInstructivo.value = false;
  dialogSequenceInstructivo.value = true;
}

async function abrirModalAprobar() {
  dialogSequenceInstructivo.value = false;
  const option = usedOptions(quote.value)[0];
  if (!option) return;
  if (option.valid_until < today()) {
    aduanaNotice("notice", {
      title: "La vigencia ya pasó",
      steps: [["Edita la ", accent("cotización"), "."], [`En la opción ${option.number}, cambia la `, pill("Vigencia.")]],
    });
    return;
  }
  seleccionQuoteAprobar.value = false;
  if (quoteTraffic.goesToTraffic.value) {
    // The database computes the sales and costs from the used option, so Pricing's amounts go empty.
    await quoteTraffic.sendQuote({ totalIngreso: 0, igvIngreso: 0, valorIngreso: 0, id_opcion: null, listCostosInstructivo: [], listVentasInstructivo: [] });
    return;
  }
  const daysLeft = validityDaysLeftWhenShort(option.valid_until, today());
  if (daysLeft !== null) {
    const answer = await aduanaNotice("question", {
      title: ["La vigencia termina en ", accent(daysLeft === 1 ? "1 día" : `${daysLeft} días`)],
      text: "¿Quieres enviar la cotización a Operaciones de todos modos?",
      confirm: "Sí, enviar",
      cancel: "No aprobar",
      allowEnterKey: false,
      allowEscapeKey: false,
    });
    if (answer.isDismissed) return;
  }
  await chooseExpediente();
}

async function chooseExpediente() {
  id_exp.value = "";
  await mastersListos;
  const kind = await askExpedienteKind(appStore.itemsMasterList.length > 0);
  if (kind === "existing") {
    aprobarflag.value = true;
    return;
  }
  if (kind !== "new") return;
  const fecha = await askMasterAvailabilityDate();
  if (!fecha) return;
  await approve({ nuevoexpediente: true, id_exp: null, fecha_validez: fecha, id_house: 0, id_opcion: null, id_opcion_house: null });
}

function onMasterSelected(master: ExpedienteMaster) {
  id_exp.value = master.id;
  url_folderonedrive.value = master.url_folderonedrive ?? undefined;
  id_opcion.value = "";
  aprobarflag.value = false;
  dialogCostos.value = true;
}

function continueFromCostOption() {
  dialogCostos.value = false;
  if (id_opcion.value == "1") {
    dialogReplaceCosts.value = true;
    return;
  }
  buscarHouseAsociadosAMaster();
}

function backToCostOptions() {
  dialogCostos.value = true;
  dialogReplaceCosts.value = false;
}

function regresarSeleccionoMaster() {
  dialogCostos.value = !dialogCostos.value;
  aprobarflag.value = true;
}

// «Reemplazar» no puede dar de baja proformas/facturas ni montos en Operaciones: aviso aparte del de pagos
// (no oculta el combo, así se puede cambiar a «Sumar»).
const avisoReemplazo = ref("");
const validandoReemplazo = ref(false);
let revisionReemplazo = 0;
async function revisarReemplazo() {
  const revision = ++revisionReemplazo;
  avisoReemplazo.value = "";
  validandoReemplazo.value = true;
  try {
    const aviso = await validarReemplazoAprobacion({
      id_master: id_exp.value,
      id_house: id_house.value,
      id_opcion: id_opcion.value,
      id_opcion_house: id_opcion_house.value,
    });
    if (revision === revisionReemplazo) avisoReemplazo.value = aviso;
  } catch {
    if (revision === revisionReemplazo) avisoReemplazo.value = "No pudimos revisar si el expediente ya tiene proformas o montos en Operaciones. Intenta de nuevo.";
  } finally {
    if (revision === revisionReemplazo) validandoReemplazo.value = false;
  }
}
async function validarExistePagosMaster() {
  void revisarReemplazo();
  activarBtnContinuar.value = true;
  textValidacionPago.value = "";
  if (id_opcion.value == "1") {
    loading.value = true;
    const { data: res } = await axios.get(import.meta.env.VITE_URL_MAIN + "validar_existe_pago_master", { params: { id: id_exp.value } });
    activarBtnContinuar.value = res.estadoflag;
    textValidacionPago.value = res.mensaje;
    loading.value = false;
    return;
  }
  activarBtnContinuar.value = false;
}

async function validarExistePagosHouse() {
  void revisarReemplazo();
  activarBtnContinuar.value = true;
  textValidacionPago.value = "";
  if (!Number(id_house.value)) {
    activarBtnContinuar.value = false;
    return;
  }
  const { data: res } = await axios.get(import.meta.env.VITE_URL_MAIN + "validar_existe_pago_house", { params: { id: id_house.value } });
  activarBtnContinuar.value = res.estadoflag;
  textValidacionPago.value = res.mensaje;
}

async function buscarHouseAsociadosAMaster() {
  dialogReplaceCosts.value = false;
  lstHouse.value = [];
  loading.value = true;
  const { data: res } = await axios.get(import.meta.env.VITE_URL_MAIN + "cargar_house_asociado_master", { params: { id_master: id_exp.value } });
  loading.value = false;
  if (res.estadoflag) lstHouse.value = res.data;
  lstHouse.value.unshift({ id: 0, code_house: "CREAR UN NUEVO HOUSE" } as HouseAsociadoMaster);
  id_house.value = 0;
  activarBtnContinuar.value = false;
  textValidacionPago.value = "";
  dialogHouse.value = true;
}

function aprobar() {
  if (id_opcion_house.value == 1) {
    const house = lstHouse.value.find((v) => v.id == id_house.value);
    correlativos.value = house?.correlativos ? house.correlativos.split(",").map((item) => ({ code: item.trim() })) : [];
    dialogCorrelativos.value = true;
    return;
  }
  continuarAprobarHouses();
}

async function continuarAprobarHouses() {
  dialogCorrelativos.value = false;
  await approve({
    nuevoexpediente: false,
    id_exp: id_exp.value,
    fecha_validez: null,
    id_house: id_house.value,
    id_opcion: id_opcion.value,
    id_opcion_house: id_opcion_house.value,
  });
}

async function approve(details: AduanaApproval) {
  aduanaNotice("notice", { title: "Aprobando la cotización", allowOutsideClick: false, showCloseButton: false, didOpen: () => Swal.showLoading() });
  const answer = await approveAduanaQuote(quoteId.value, details, idempotencyKey);
  const approvedRow = rowsOf(answer)[0];
  if (!answer.estadoflag || !approvedRow?.id_master) {
    idempotencyKey = generateIdempotencyKey();
    aduanaNotice("failure", { title: "No pudimos aprobar la cotización", text: answer.mensaje || "Revisa tu conexión e intenta de nuevo." });
    return;
  }
  dialogHouse.value = false;
  pricingStore.finishApprovalOnMaster({
    id_master: approvedRow.id_master,
    code_master: approvedRow.code_master ?? "",
    mensaje: answer.mensaje,
    nuevoexpediente: details.nuevoexpediente,
    url_folderonedrive: url_folderonedrive.value,
    quoteId: quoteId.value,
    returnRoute: { name: "aduanaQuoteView", params: { quoteId: quoteId.value }, query: { step: "5" } },
  });
}

async function reversar() {
  const reversada = await reversarCotizacion(quoteId.value, `${quote.value.number}-A`, `aduana_quote_reverse/${quoteId.value}`);
  if (reversada) window.location.reload();
}

async function imprimir() {
  if (!data.value) return;
  appStore.spiner = true;
  try {
    const answer = await printAduanaInstructivo(quoteId.value, {
      ...instructivoPrintPayload(quote.value, data.value),
      sucursal: sessionSucursal().trade_name,
      url_logo: sessionUser().path,
    } as ReturnType<typeof instructivoPrintPayload>);
    if (answer.path) window.open(`${import.meta.env.VITE_URL_MAIN}${answer.path}`, "_blank");
    else aduanaNotice("failure", { title: "No pudimos generar el PDF", text: answer.mensaje || "Intenta de nuevo." });
  } catch {
    aduanaNotice("failure", { title: "No pudimos generar el PDF", text: "Revisa tu conexión e intenta de nuevo." });
  } finally {
    appStore.spiner = false;
  }
}

// Control de Gastos also saves instructivo documents through the Pricing store, so it must not keep the Aduanas kind.
onBeforeUnmount(() => {
  pricingStore.quoteKind = "PRICING";
});

onMounted(async () => {
  await Promise.all([
    cargarInstructivo(),
    quoteTraffic.load(),
    pricingStore.getShipment(),
    pricingStore.getModality(),
    pricingStore.getIncoterms(),
    pricingStore.getPersonalPricing(),
    appStore.cargarProveedores(),
  ]);
  if (approved.value && route.query.step === "5") abrirInstructivoAprobado();
});
</script>

<template>
  <v-container v-if="data">
    <MasterSelectDialog
      v-model="aprobarflag"
      :masters="appStore.itemsMasterList"
      :quote="pricingStore.datosPrincipales"
      :loading="loading"
      @select="onMasterSelected"
    />
    <AprobarDestinoDialog
      v-model="seleccionQuoteAprobar"
      v-model:target="sendTarget"
      v-model:opcion="nro_propuesta"
      :targets="sendTargets"
      :opciones="opcionesAprobables"
      @continuar="abrirModalListadoArchivos()"
    />
    <div class="ie">
      <header class="ie-head">
        <v-icon
          size="34"
          color="#12306b"
        >
          mdi-package-variant-closed
        </v-icon>
        <span class="ie-head__sep" />
        <h2 class="ie-head__title">
          INSTRUCTIVO DE EMBARQUE
        </h2>
        <span
          class="ie-estado"
          :class="approved ? 'ie-estado--ok' : 'ie-estado--pend'"
        >{{ approvalState }}</span>
      </header>
      <div class="ie-sub">
        <span class="ie-sub__exp">COTIZACIÓN {{ quote.number }}-A<template v-if="nroPropuestaActual"> · Opción N° {{ nroPropuestaActual }}</template></span>
        <v-btn
          v-if="data.code_master"
          variant="tonal"
          color="info"
          size="small"
          append-icon="mdi-cash-fast"
          class="ie-sub__exp-btn"
          @click="irAControlDeGastos"
        >
          Exp. Master: {{ data.code_master || "--" }}
          · Exp. House: {{ data.code_house || "--" }}
        </v-btn>
      </div>
      <FechasMasterCotizacion
        v-if="approved && data.code_master"
        :key="data.code_master"
        tipo="aduana"
        :quote-id="quoteId"
        :editable="canModify"
      />

      <div class="ie-acciones">
        <v-btn
          v-if="sendTargets.length"
          class="ie-btn ie-btn--primario"
          prepend-icon="mdi-send-outline"
          @click="abrirSeleccionDeQuoteAAprobar()"
        >
          Enviar a Operaciones / Tráfico
        </v-btn>
        <v-btn
          v-if="approved && canModify"
          class="ie-btn ie-btn--primario"
          prepend-icon="mdi-eye-outline"
          @click="abrirInstructivoAprobado()"
        >
          Ver Instructivo
        </v-btn>
        <v-btn
          v-if="approved && data.code_house && canModify"
          class="ie-btn ie-btn--peligro"
          prepend-icon="mdi-undo-variant"
          @click="reversar()"
        >
          Reversar Aprobación
        </v-btn>
        <v-btn
          class="ie-btn ie-btn--suave"
          prepend-icon="mdi-printer-outline"
          @click="imprimir()"
        >
          Imprimir
        </v-btn>
      </div>

      <QuoteInTrafficNotice
        v-if="pendingTrafficFile"
        :file="pendingTrafficFile"
      />
      <section class="ie-sec">
        <div class="ie-sec__head">
          <span class="ie-sec__num">01.</span> Datos del Embarque
        </div>
        <div class="ie-datos">
          <div class="ie-dato ie-dato--cliente">
            <span class="ie-avatar"><v-icon size="30">mdi-account-outline</v-icon></span>
            <div>
              <div class="ie-dato__label">
                Cliente:
              </div>
              <div class="ie-dato__cliente">
                {{ quote.client }}
              </div>
              <div
                v-if="quote.client_phone"
                class="ie-dato__tel"
              >
                <v-icon size="16">
                  mdi-phone-outline
                </v-icon>
                <TelefonoVista
                  :telefono="quote.client_phone"
                  :pais-entidad="sessionUser().id_pais ?? null"
                />
              </div>
            </div>
          </div>
          <div
            v-for="dato in datosEmbarque"
            :key="dato.label"
            class="ie-dato"
          >
            <v-icon
              size="30"
              color="#1f4f99"
            >
              {{ dato.icono }}
            </v-icon>
            <div>
              <div class="ie-dato__label">
                {{ dato.label }}:
              </div>
              <div class="ie-dato__valor">
                {{ dato.valor }}
              </div>
            </div>
          </div>
        </div>
        <div class="ie-extra">
          <span v-if="quote.seller"><b>Vendedor:</b> {{ quote.seller }}</span>
          <span v-if="quote.supplier_name"><b>Proveedor:</b> {{ quote.supplier_name }}</span>
          <span v-if="data.client_document"><b>RUC:</b> {{ data.client_document }}</span>
          <span v-if="data.client_address"><b>Dirección:</b> {{ data.client_address }}</span>
        </div>
      </section>

      <div class="ie-dos">
        <section class="ie-sec ie-sec--celeste">
          <div class="ie-sec__head">
            <span class="ie-sec__num">02.</span> Servicios a Realizar
          </div>
          <div class="ie-lista">
            <div
              v-for="(servicio, i) in serviciosVista"
              :key="i"
              class="ie-lista__fila"
            >
              <v-icon
                size="22"
                color="#1f4f99"
              >
                {{ servicio.icono }}
              </v-icon>
              <span class="ie-lista__nombre">{{ servicio.nombre }}</span>
              <span
                class="ie-pill"
                :class="servicio.si ? 'ie-pill--si' : 'ie-pill--no'"
              >{{ servicio.si ? "Sí" : "No" }}</span>
            </div>
          </div>
        </section>

        <section class="ie-sec ie-sec--ambar">
          <div class="ie-sec__head">
            <span class="ie-sec__num">03.</span> Detalles Importantes
          </div>
          <div class="ie-lista">
            <div
              v-for="detalle in detallesImportantes"
              :key="detalle.label"
              class="ie-lista__fila"
            >
              <v-icon
                size="22"
                :color="detalle.alerta ? '#d97706' : '#1f4f99'"
              >
                {{ detalle.icono }}
              </v-icon>
              <span class="ie-lista__nombre">{{ detalle.label }}:</span>
              <v-btn
                v-if="detalle.archivo"
                size="small"
                variant="tonal"
                color="primary"
                prepend-icon="mdi-eye-outline"
                class="ie-btn-mini"
                @click="abrirArchivo(detalle.archivo.ruta, detalle.archivo.name)"
              >
                Ver archivo
              </v-btn>
              <span
                v-else
                class="ie-pill"
                :class="detalle.clase"
              >{{ detalle.valor }}</span>
            </div>
            <div
              v-if="!detallesImportantes.length"
              class="ie-lista__vacio"
            >
              Sin detalles especiales en esta cotización.
            </div>
          </div>
        </section>
      </div>

      <section class="ie-sec">
        <div class="ie-sec__head">
          <span class="ie-sec__num">04.</span> Resumen Financiero
        </div>
        <div class="ie-datos">
          <div
            v-for="fila in resumen"
            :key="fila.label"
            class="ie-dato"
          >
            <v-icon
              size="30"
              color="#1f4f99"
            >
              mdi-cash-multiple
            </v-icon>
            <div>
              <div class="ie-dato__label">
                {{ fila.label }}:
              </div>
              <div class="ie-dato__valor">
                {{ fila.valor }}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <v-dialog
      v-model="dialogHouse"
      scrollable
      persistent
      max-width="50%"
      transition="dialog-transition"
      class="classDialog"
    >
      <v-card cass="px-5 ">
        <v-card-title
          class="d-flex align-center flex-wrap"
          primary-title
        >
          CREAR NUEVO HOUSE O ASOCIAR A UNO
          <v-spacer />
          <v-btn
            variant="text"
            icon
            color="default"
            @click="dialogHouse = !dialogHouse"
          >
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-autocomplete
            :items="lstHouse"
            v-model="id_house"
            item-title="code_house"
            item-value="id"
            @update:model-value="validarExistePagosHouse"
          />
          <v-autocomplete
            item-title="text"
            v-if="id_house != 0 && !textValidacionPago"
            :items="optionHouse"
            v-model="id_opcion_house"
            item-value="id"
            @update:model-value="validarExistePagosMaster"
          />
          <p class="text-red mx-5 my-0">
            {{ textValidacionPago }}
          </p>
          <p
            v-if="validandoReemplazo"
            class="text-medium-emphasis mx-5 my-0"
          >
            Revisando si el expediente ya tiene proformas o montos en Operaciones…
          </p>
          <p
            v-if="avisoReemplazo"
            class="text-red mx-5 my-0"
          >
            {{ avisoReemplazo }}
          </p>
        </v-card-text>

        <v-card-actions>
          <v-spacer />
          <v-btn
            class="mx-1"
            size="small"
            color="success"
            @click="aprobar()"
            :disabled="activarBtnContinuar || !!avisoReemplazo || validandoReemplazo"
          >
            APROBAR
          </v-btn>
          <v-btn
            class="mx-1"
            size="small"
            color="error"
            @click="dialogHouse = !dialogHouse"
          >
            Cancelar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog
      v-model="dialogCostos"
      scrollable
      persistent
      max-width="50%"
      transition="dialog-transition"
      class="classDialog"
    >
      <v-card cass="px-5">
        <v-card-title
          class="d-flex align-center flex-wrap"
          primary-title
        >
          OPCIÓN SOBRE LOS COSTOS
          <v-spacer />
          <v-btn
            variant="text"
            icon
            color="default"
            @click="dialogCostos = !dialogCostos"
          >
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-autocomplete
            item-title="text"
            :items="optionCostos"
            v-model="id_opcion"
            item-value="id"
            @update:model-value="validarExistePagosMaster"
          />
        </v-card-text>
        <v-alert
          v-if="mostrarMensajeClienteVariosExp"
          border="start"
          border-color="warning"
          color="surface"
          elevation="2"
          class="mx-5"
        >
          <template #prepend>
            <v-icon
              color="warning"
              icon="$warning"
            />
          </template>
          No puede reemplazar los costos, porqué es un expediente grupal.
        </v-alert>
        
        <v-alert
          v-if="textValidacionPago"
          border="start"
          border-color="error"
          color="surface"
          elevation="2"
          class="mx-5"
        >
          <template #prepend>
            <v-icon
              color="error"
              icon="$error"
            />
          </template>
          {{ textValidacionPago }}
        </v-alert>
        <p
          v-if="validandoReemplazo"
          class="text-medium-emphasis mx-5 my-0"
        >
          Revisando si el expediente ya tiene proformas o montos en Operaciones…
        </p>
        <p
          v-if="avisoReemplazo"
          class="text-red mx-5 my-0"
        >
          {{ avisoReemplazo }}
        </p>
        
        <v-card-actions>
          <v-spacer />
          <!-- <v-btn class="mx-1" small color="success" @click="aprobar"> -->
          <v-btn
            class="mx-1"
            size="small"
            color="success"
            @click="continueFromCostOption"
            :disabled="(activarBtnContinuar && activarBotonAsociarMaster) || !!avisoReemplazo || validandoReemplazo"
          >
            CONITNUAR
          </v-btn>
          <v-btn
            class="mx-1"
            size="small"
            color="error"
            @click="dialogCostos = !dialogCostos"
          >
            Cancelar
          </v-btn>
          <v-btn
            class="mx-1"
            size="small"
            color="warning"
            @click="regresarSeleccionoMaster()"
          >
            Volver
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog
      v-model="dialogSequenceInstructivo"
      fullscreen
      persistent
      scrollable
      v-if="dialogSequenceInstructivo"
    >
      <v-card
        tile
        shadow="none"
      >
        <v-card-title class="pa-0">
          <v-toolbar
            flat
            color="white"
            class="ins-toolbar"
          >
            <v-icon
              class="ml-4 mr-2"
              color="#12306b"
            >
              mdi-file-document-outline
            </v-icon>
            <v-toolbar-title class="ins-toolbar__title ml-0">
              {{ modoVista ? "Instructivo de Embarque" : `Instructivo de Aduanas a ${instructivoDestino === "TRAFFIC" ? "Tráfico" : "Operaciones"}` }}
            </v-toolbar-title>
            <v-spacer />
            <v-btn
              variant="flat"
              class="mx-1 ins-toolbar__btn ins-toolbar__btn--abrir"
              @click="
                abrirCarpeta(
                  pricingStore.datosPrincipales.url_folderonedrive,
                )
              "
            >
              <v-icon
                class="mr-1"
                size="small"
              >
                mdi-folder-open-outline
              </v-icon>
              Abrir
            </v-btn>
            <v-btn
              variant="outlined"
              class="mx-1 ins-toolbar__btn"
              v-if="verPrevisualizacion && !modoVista"
              @click="verDatosPreview = !verDatosPreview"
            >
              <v-icon
                class="mx-1"
                size="small"
                v-if="verDatosPreview"
              >
                mdi-eye-off
              </v-icon>
              <v-icon
                class="mx-1"
                size="small"
                v-else
              >
                mdi-lead-pencil
              </v-icon>
              {{ verDatosPreview ? "Ocultar Datos" : "Editar Datos" }}
            </v-btn>
            <v-btn
              variant="outlined"
              class="mx-1 ins-toolbar__btn"
              v-if="verDatosPreview && !modoVista"
              @click="verPrevisualizacion = !verPrevisualizacion"
            >
              <v-icon
                class="mx-1"
                size="small"
                v-if="verPrevisualizacion"
              >
                mdi-eye-off
              </v-icon>
              <v-icon
                class="mx-1"
                size="small"
                v-else
              >
                mdi-eye
              </v-icon>
              {{
                verPrevisualizacion
                  ? "Ocultar Previsualización"
                  : "Ver Previsualización"
              }}
            </v-btn>
            <v-btn
              variant="text"
              icon
              class="mr-2"
              color="#1f2a44"
              @click="cerrarDialogoSequenceInstructivo"
            >
              <v-icon>mdi-close</v-icon>
            </v-btn>
          </v-toolbar>
        </v-card-title>

        <v-card-text class="pa-0">
          <v-container
            fluid
            class="pa-0"
          >
            <v-row no-gutters>
              <v-col cols="12">
                <FileSequenceInstructivo
                  :quote-id="quoteId"
                  @continuar="abrirModalAprobar"
                  :aprobadoflag="pricingStore.aprobadoflag && !sendingInstructivo"
                  :destino="instructivoDestino"
                  :ver-previsualizacion="modoVista || verPrevisualizacion"
                  :ver-datos-preview="verDatosPreview"
                  :solo-vista="modoVista"
                  @cerrar-dialogo="cerrarDialogoSequenceInstructivo"
                />
              </v-col>
            </v-row>
          </v-container>
        </v-card-text>
      </v-card>
    </v-dialog>
    <v-dialog
      v-model="dialogCorrelativos"
      max-width="900px"
      persistent
    >
      <v-card class="correlativos-dialog">
        <!-- BOTÓN CERRAR -->
        <v-btn
          variant="text"
          icon
          class="close-dialog"
          @click="dialogCorrelativos = false"
        >
          <v-icon size="38">
            mdi-close
          </v-icon>
        </v-btn>

        <v-card-text class="pa-0">
          <div class="dialog-content">
            <!-- COLUMNA DEL ICONO -->
            <div class="warning-section">
              <div class="warning-circle">
                <v-icon
                  color="#ff9800"
                  size="100"
                >
                  mdi-alert
                </v-icon>
              </div>
            </div>

            <!-- CONTENIDO -->
            <div class="main-section">
              <div class="dialog-title">
                Correlativos asociados a este House
              </div>

              <div class="dialog-description">
                Se ha detectado que este House tiene varios correlativos
                asociados:
              </div>

              <!-- CORRELATIVOS -->
              <div class="correlativos-list">
                <div
                  v-for="(item, index) in correlativos"
                  :key="index"
                  class="correlativo-item"
                >
                  {{ item.code }}
                </div>
              </div>
            </div>
          </div>

          <!-- INFORMACIÓN -->
          <div class="info-container">
            <div class="info-icon">
              <v-icon
                color="white"
                size="32"
              >
                mdi-information
              </v-icon>
            </div>

            <div class="info-text">
              <div>
                Solo se sustituirán todos los costos del
                <strong>correlativo {{ correlativoPrincipal.code }}</strong>.
              </div>

              <div class="info-secondary">
                Los correlativos
                <strong
                  v-for="(item, index) in correlativosSecundarios"
                  :key="index"
                >
                  {{ item.code
                  }}<span v-if="index < correlativosSecundarios.length - 1">
                    y
                  </span>
                </strong>
                no serán modificados.
              </div>
            </div>
          </div>

          <!-- PREGUNTA -->
          <div class="question-text">
            ¿Deseas continuar?
          </div>
        </v-card-text>

        <!-- FOOTER -->
        <v-card-actions class="dialog-footer">
          <v-btn
            variant="outlined"
            class="btn-cancelar"
            @click="dialogCorrelativos = false"
          >
            Cancelar
          </v-btn>

          <v-btn
            variant="flat"
            class="btn-confirmar"
            @click="continuarAprobarHouses"
          >
            Confirmar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog
      v-model="dialogReplaceCosts"
      max-width="628"
      persistent
      content-class="dialog-reemplazar-costos"
    >
      <v-card class="confirmacion-card">
        <v-btn
          icon
          variant="text"
          density="compact"
          class="btn-cerrar-dialog"
          aria-label="Cerrar"
          @click="dialogReplaceCosts = false"
        >
          <v-icon size="21">
            mdi-close
          </v-icon>
        </v-btn>

        <v-card-text class="confirmacion-contenido">
          <div class="confirmacion-icono">
            <v-icon
              size="32"
              color="#D97706"
            >
              mdi-alert-outline
            </v-icon>
          </div>

          <div class="confirmacion-textos">
            <h2 class="confirmacion-titulo">
              REEMPLAZAR TODOS LOS COSTOS
            </h2>

            <p class="confirmacion-descripcion">
              Se borrarán los costos anteriores.
            </p>

            <p class="confirmacion-pregunta">
              ¿Deseas continuar?
            </p>
          </div>
        </v-card-text>
        <v-divider />
        <v-card-actions class="confirmacion-acciones">
          <v-btn
            variant="flat"
            class="btn-volver"
            @click="backToCostOptions"
          >
            VOLVER
          </v-btn>

          <v-btn
            variant="outlined"
            class="btn-cancelar-dialog"
            @click="dialogReplaceCosts = false"
          >
            CANCELAR
          </v-btn>

          <v-btn
            variant="flat"
            class="btn-reemplazar"
            @click="buscarHouseAsociadosAMaster"
          >
            SÍ, REEMPLAZAR
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<style scoped>
.header {
  background: #3949ab;
  color: white !important;
  align-content: center !important;
  /* text-align: center !important; */
}
.align-left {
  text-align: left !important;
}
.align-center {
  text-align: center !important;
}
.align-right {
  text-align: right !important;
}

.totalClass {
  font-weight: bold;
  /* background: #1a237e !important; */
  background: #42a5f5 !important;
  color: black !important;
}
.subTotalClass {
  font-weight: bold;
  background: #bbdefb !important;
  color: black !important;
}

.flotante {
  position: fixed !important;
  z-index: 99;
  /* bottom: 40px;
	right: 40px; */
}
#create .v-speed-dial {
  position: absolute;
}

#create .v-btn--floating {
  position: relative;
}
.header align-right[data-v-44bc4a93] {
  background: #3949ab;
  color: white !important;
  align-content: center !important;
  text-align: center !important;
}
.align-right {
  text-align: right !important;
}

.totalClass {
  font-weight: bold;
  /* background: #1a237e !important; */
  background: #42a5f5 !important;
  color: black !important;
}
.subTotalClass {
  font-weight: bold;
  background: #bbdefb !important;
  color: black !important;
}

.flotante {
  position: fixed !important;
  z-index: 99;
  /* bottom: 40px;
	right: 40px; */
}
#create .v-speed-dial {
  position: absolute;
}

#create .v-btn--floating {
  position: relative;
}
/* .tableClass:hover[data-v-44bc4a93] { */
/* .v-data-table >>> tr:hover {
  background: unset !important;
} */
.classDialog {
  min-height: 900px !important;
}
.ins-toolbar {
  border-bottom: 1px solid #e3e8f0;
}
.ins-toolbar__title {
  font-size: 20px;
  font-weight: 800;
  color: #12306b;
}
.ins-toolbar__btn {
  height: 36px !important;
  font-size: 13px !important;
  font-weight: 600 !important;
  letter-spacing: 0 !important;
  text-transform: none !important;
  color: #1f2a44 !important;
  border-color: #dfe5ee !important;
  border-radius: 8px !important;
}
.ins-toolbar__btn--abrir {
  background: #ffe27a !important;
  color: #1f2a44 !important;
}
</style>
<style scoped>
/* =========================
   DIALOG
========================= */

.correlativos-dialog {
  border-radius: 14px !important;
  overflow: hidden !important;
  background: #ffffff;
  position: relative;
}

/* =========================
   CERRAR
========================= */

.close-dialog {
  position: absolute !important;
  right: 18px;
  top: 16px;
  z-index: 10;
}

.close-dialog .v-icon {
  color: #8a929e;
  font-size: 32px !important;
}

/* =========================
   CONTENIDO PRINCIPAL
========================= */

.dialog-content {
  display: flex;
  padding: 40px 42px 28px 42px;
}

/* =========================
   WARNING
========================= */

.warning-section {
  width: 190px;
  min-width: 190px;

  display: flex;
  justify-content: center;
  align-items: flex-start;

  border-right: 2px solid #e4e8ed;
  padding-top: 5px;
}

.warning-circle {
  width: 125px;
  height: 125px;

  border-radius: 50%;

  background: #fff5dc;

  display: flex;
  align-items: center;
  justify-content: center;
}

.warning-circle .v-icon {
  font-size: 70px !important;
}

/* =========================
   CONTENIDO
========================= */

.main-section {
  padding-left: 38px;
  padding-right: 5px;
  flex: 1;
  min-width: 0;
}

.dialog-title {
  font-size: 30px;
  line-height: 1.2;
  font-weight: 700;
  color: #0d1b3d;
  margin-bottom: 10px;
  padding-right: 35px;
}

.dialog-description {
  font-size: 20px;
  line-height: 1.4;
  color: #667085;
  max-width: 650px;
}

/* =========================
   CORRELATIVOS
========================= */

.correlativos-list {
  display: flex;
  gap: 18px;
  margin-top: 18px;
  width: 100%;
  overflow: hidden;
}

.correlativo-item {
  flex: 1;
  min-width: 0;

  height: 70px;

  border-radius: 10px;

  background: #f0f5fd;

  display: flex;
  align-items: center;
  justify-content: center;

  font-size: 32px;
  font-weight: 700;

  color: #0d1b3d;
}

/* =========================
   INFORMACIÓN
========================= */

.info-container {
  margin: 0 42px 25px 42px;

  min-height: 95px;

  border-radius: 15px;

  background: #eaf5ff;

  display: flex;
  align-items: center;

  padding: 18px 25px;
}

.info-icon {
  width: 52px;
  height: 52px;

  min-width: 52px;

  border-radius: 50%;

  background: #168be5;

  display: flex;
  align-items: center;
  justify-content: center;
}

.info-icon .v-icon {
  font-size: 25px !important;
}

.info-text {
  padding-left: 25px;

  font-size: 19px;
  line-height: 1.45;

  color: #123d75;
}

.info-text strong {
  font-weight: 700;
}

.info-secondary {
  color: #667085;
  margin-top: 3px;
}

/* =========================
   PREGUNTA
========================= */

.question-text {
  padding: 0 42px 28px 42px;

  font-size: 23px;
  font-weight: 400;

  color: #0d1b3d;
}

/* =========================
   FOOTER
========================= */

.dialog-footer {
  border-top: 1px solid #e1e5ea;

  padding: 18px 30px;

  display: flex;
  justify-content: flex-end;

  gap: 15px;
}

.btn-cancelar,
.btn-confirmar {
  height: 52px !important;

  min-width: 170px;

  border-radius: 9px !important;

  font-size: 19px !important;

  font-weight: 700 !important;

  text-transform: none !important;
}

.btn-cancelar {
  border: 2px solid #d4d9e0 !important;
  color: #667085 !important;
  background: #ffffff !important;
}

.btn-confirmar {
  background: #1769e8 !important;
  color: white !important;
}

.confirmacion-card {
  position: relative;
  overflow: hidden;
  border-radius: 9px !important;
  background-color: #ffffff;
  box-shadow: 0 12px 35px rgba(0, 0, 0, 0.18) !important;
}

.confirmacion-contenido {
  display: flex;
  align-items: center;
  padding: 28px 30px 23px !important;
  gap: 25px;
}

.confirmacion-icono {
  width: 58px;
  height: 58px;
  min-width: 58px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #fff0dc;
}

.confirmacion-textos {
  min-width: 0;
  padding-right: 8px;
}

.confirmacion-titulo {
  margin: 0 0 8px;
  color: #253142;
  font-size: 21px;
  line-height: 1.3;
  font-weight: 750;
  letter-spacing: -0.45px;
}

.confirmacion-descripcion,
.confirmacion-pregunta {
  margin: 0;
  color: #4b5563;
  font-size: 15px;
  line-height: 1.55;
  font-weight: 400;
}

.confirmacion-pregunta {
  margin-top: 1px;
}

.btn-cerrar-dialog {
  position: absolute !important;
  z-index: 2;
  top: 10px;
  right: 10px;
  width: 30px !important;
  height: 30px !important;
  min-height: 30px !important;
  min-width: 30px !important;
  color: #737373 !important;
  background-color: transparent !important;
  box-shadow: none !important;
}

.confirmacion-acciones {
  min-height: 71px;
  padding: 15px 21px 17px 30px !important;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 10px;
}

.confirmacion-acciones .v-btn {
  height: 38px !important;
  min-height: 38px !important;
  min-width: 0 !important;
  padding: 0 16px;
  border-radius: 6px;
  font-size: 12px !important;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: uppercase;
}

.confirmacion-acciones .btn-volver {
  color: #4b5563 !important;
  background-color: #e5e7eb !important;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.12) !important;
}

.confirmacion-acciones .btn-cancelar-dialog {
  color: #4b5563 !important;
  border: 1px solid #dedede !important;
  background-color: #ffffff !important;
}

.confirmacion-acciones .btn-reemplazar {
  color: #ffffff !important;
  background-color: #e65359 !important;
  box-shadow: 0 2px 5px rgba(222, 82, 82, 0.2) !important;
}

.confirmacion-acciones .btn-volver:hover,
.confirmacion-acciones .btn-cancelar-dialog:hover,
.confirmacion-acciones .btn-reemplazar:hover {
  filter: brightness(0.97);
}

@media (max-width: 600px) {
  .confirmacion-contenido {
    align-items: flex-start;
    padding: 30px 20px 22px !important;
    gap: 15px;
  }

  .confirmacion-icono {
    width: 44px;
    height: 44px;
    min-width: 44px;
  }

  .confirmacion-titulo {
    font-size: 17px;
    padding-right: 8px;
  }

  .confirmacion-descripcion,
  .confirmacion-pregunta {
    font-size: 14px;
  }

  .confirmacion-acciones {
    flex-wrap: wrap;
    padding: 13px 15px !important;
    gap: 7px;
  }

  .confirmacion-acciones .v-btn {
    padding: 0 10px;
    font-size: 11px;
  }
}
.ie {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.ie-head {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 14px;
  padding: 14px 18px;
  background: #ffffff;
  border: 1px solid #e3e8f0;
  border-radius: 14px;
}
.ie-head__sep {
  width: 2px;
  height: 30px;
  background: #b9cbe8;
}
.ie-head__title {
  margin: 0;
  font-size: 26px;
  font-weight: 800;
  letter-spacing: 0.5px;
  color: #12306b;
}
.ie-estado {
  padding: 4px 12px;
  font-size: 13px;
  font-weight: 700;
  border-radius: 999px;
}
.ie-estado--ok {
  color: #1b5e20;
  background: #e3f4e4;
}
.ie-estado--pend {
  color: #9a5b00;
  background: #fff3df;
}
.ie-sub {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
  font-weight: 600;
  color: #3b4559;
}
.ie-sub__exp-btn,
.ie-btn,
.ie-btn-mini {
  text-transform: none !important;
  letter-spacing: 0 !important;
  font-weight: 600 !important;
}
/* sobre la cabecera gris: blanco sólido para que se note */
.ie-btn-nota {
  color: #12306b !important;
  background: #ffffff !important;
  box-shadow: 0 2px 8px rgba(18, 48, 107, 0.25) !important;
}
.ie-btn-nota:hover {
  background: #eaf2ff !important;
}
.ie-acciones {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 12px;
}
.ie-btn {
  height: 46px !important;
  font-size: 16px !important;
  border-radius: 10px !important;
}
.ie-btn--primario {
  color: #ffffff !important;
  background: linear-gradient(180deg, #3d8ef0, #1f63c8) !important;
}
.ie-btn--borde {
  color: #12306b !important;
  background: #ffffff !important;
  border: 1.5px solid #5b8fdc !important;
}
.ie-btn--peligro {
  color: #d32f2f !important;
  background: #fff5f5 !important;
  border: 1.5px solid #f2a7a7 !important;
}
.ie-btn--suave {
  color: #1f2a44 !important;
  background: #eef2f8 !important;
}
.ie-paginas {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  font-weight: 600;
  color: #3b4559;
}
.ie-sec {
  overflow: hidden;
  background: #ffffff;
  border: 1px solid #c9daf3;
  border-radius: 14px;
}
.ie-sec__head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 16px;
  font-size: 20px;
  font-weight: 700;
  color: #ffffff;
  background: linear-gradient(90deg, #4f7fcf, #7aa3e0);
}
.ie-sec--celeste .ie-sec__head {
  background: linear-gradient(90deg, #4f95c9, #86bde3);
}
.ie-sec--ambar {
  border-color: #f1d9a6;
}
.ie-sec--ambar .ie-sec__head {
  color: #6b4400;
  background: linear-gradient(90deg, #f7d58c, #fbe7bd);
}
.ie-sec--gris .ie-sec__head {
  background: linear-gradient(90deg, #6b7a93, #98a6bd);
}
.ie-sec__num {
  padding: 0 10px;
  font-size: 17px;
  color: #12306b;
  background: rgba(255, 255, 255, 0.85);
  border-radius: 999px;
}
.ie-sec__body {
  padding: 14px 16px;
}
.ie-datos {
  display: flex;
  flex-wrap: wrap;
  gap: 0;
  padding: 12px 8px;
}
.ie-dato {
  display: flex;
  align-items: center;
  flex: 1 1 150px;
  gap: 10px;
  padding: 6px 14px;
  border-right: 1px solid #e3e8f0;
}
.ie-dato:last-child {
  border-right: 0;
}
.ie-dato--cliente {
  flex: 1.6 1 240px;
}
.ie-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  flex: 0 0 52px;
  color: #1f4f99;
  background: #eaf2ff;
  border-radius: 50%;
}
.ie-dato__label {
  font-size: 12px;
  color: #5b6577;
}
.ie-dato__cliente {
  font-size: 20px;
  font-weight: 800;
  color: #12306b;
}
.ie-dato__tel {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
  font-size: 13px;
  color: #1f2a44;
}
.ie-dato__valor {
  display: inline-block;
  margin-top: 2px;
  padding: 4px 10px;
  font-weight: 700;
  color: #12306b;
  background: #eef2f8;
  border-radius: 8px;
}
.ie-extra {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 22px;
  padding: 8px 18px 12px;
  font-size: 13px;
  color: #3b4559;
  border-top: 1px dashed #e3e8f0;
}
.ie-dos {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 14px;
}
.ie-lista {
  display: flex;
  flex-direction: column;
  padding: 6px 16px 10px;
}
.ie-lista__fila {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 40px;
  border-bottom: 1px solid #eef1f6;
}
.ie-lista__fila:last-child {
  border-bottom: 0;
}
.ie-lista__nombre {
  flex: 1;
  font-weight: 600;
  color: #1f2a44;
}
.ie-lista__vacio {
  padding: 12px 0;
  color: #5b6577;
}
.ie-pill {
  min-width: 64px;
  padding: 3px 12px;
  font-weight: 700;
  text-align: center;
  border-radius: 8px;
}
.ie-pill--si {
  color: #1b5e20;
  background: #e3f4e4;
}
.ie-pill--no {
  color: #3b4559;
  background: #e8ecf2;
}
.ie-pill--dato {
  min-width: 120px;
  color: #12306b;
  background: #eef2f8;
}
.ie-aviso {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 12px 12px;
  padding: 8px 12px;
  font-size: 13px;
  color: #6b4400;
  background: #fff6e0;
  border-radius: 8px;
}
@media (max-width: 700px) {
  .ie-head__title {
    font-size: 20px;
  }
  .ie-dato {
    flex: 1 1 45%;
    border-right: 0;
    border-bottom: 1px solid #eef1f6;
  }
  .ie-dato--cliente {
    flex: 1 1 100%;
  }
}
</style>
