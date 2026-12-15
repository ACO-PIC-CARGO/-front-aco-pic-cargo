<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, ref, shallowRef, useTemplateRef } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAppStore } from "@/stores/app";
import Swal from "sweetalert2";
import moment from "moment";
import axios from "@/api/http";
import FileSequenceInstructivo from "../../comun/FileSequenceInstructivo.vue";
import MasterSelectDialog from "@/components/comun/MasterSelectDialog.vue";
import AprobarDestinoDialog from "@/components/comun/AprobarDestinoDialog.vue";
import QuoteInTrafficNotice from "@/components/folderTraffic/QuoteInTrafficNotice.vue";
import TelefonoVista from "@/components/comun/TelefonoVista.vue";
import ResumenFinancieroInstructivo from "./Instructivo/ResumenFinancieroInstructivo.vue";
import PagoProveedoresDialog from "./Instructivo/PagoProveedoresDialog.vue";
import NuevoPagoProveedorDialog from "./Instructivo/NuevoPagoProveedorDialog.vue";
import { abrirArchivo } from "@/composables/useVisorArchivo";
import { cargoMeasuresOf, metConditionsText } from "@/components/folderPricing/specialRateNotice";
import { useSpecialRateNotice } from "@/components/folderPricing/useSpecialRateNotice";
import { sessionUser } from "@/utils/sesion";
import { askExpedienteKind, askMasterAvailabilityDate } from "@/utils/expedienteChoice";
import { generateIdempotencyKey } from "@/utils/idempotencia";
import { validarReemplazoAprobacion } from "@/utils/validarReemplazoAprobacion";
import { reversarCotizacion } from "@/utils/reversarCotizacion";
import { useConfigEmpresaStore } from "@/stores/configEmpresa";
import { usePricingStore } from "@/stores/pricing";
import { usePermissions } from "@/composables/usePermissions";
import { useQuoteTrafficSend, type ApprovalAmounts } from "@/composables/useQuoteTrafficSend";
import { CONCEPTO_IMPUESTO_ADUANA, useImpuestosInstructivo } from "@/composables/useImpuestosInstructivo";
import type { SendTarget } from "@/utils/trafficSend";
import { useSecuritysStore } from "@/stores/securitys";
import type { AprobacionCotizacion, ArchivoDrive, ExpedienteMaster, HouseAsociadoMaster, OpcionCosto } from "@/types/cotizacion";
import type { ProveedorPricing } from "@/types/entidades";

const ConfigCotizacion = defineAsyncComponent(() =>
  import("@/components/folderPricing/ConfigExpediente.vue"));

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const pricingStore = usePricingStore();
const configEmpresaStore = useConfigEmpresaStore();
const securitysStore = useSecuritysStore();
const { can } = usePermissions();
const quoteTraffic = useQuoteTrafficSend({
  quoteKind: "PRICING",
  quoteId: () => route.params.id as string,
  approved: () => pricingStore.aprobadoflag,
});
const { target: sendTarget, targets: sendTargets, pendingFile: pendingTrafficFile } = quoteTraffic;
// opciones elegidas en la cotización que el cliente puede haber aprobado
const opcionesAprobables = computed(() =>
  pricingStore.opcionCostos
    .filter((v): v is typeof v & { nro_propuesta: number } => !!v.selected && v.nro_propuesta != null)
    .map((opcion) => ({ value: opcion.nro_propuesta, titulo: `Opción ${opcion.nro_propuesta}`, detalle: getProveedor(opcion) })),
);
const sendingInstructivo = shallowRef(false);
const instructivoDestino = computed<SendTarget>(() => {
  if (sendingInstructivo.value && sendTarget.value) return sendTarget.value;
  return pendingTrafficFile.value ? "TRAFFIC" : "OPERATIONS";
});
const approvalState = computed(() => {
  if (pendingTrafficFile.value) return `EN TRÁFICO ${pendingTrafficFile.value.code_traffic}`;
  return pricingStore.aprobadoflag ? "APROBADO" : "POR APROBAR";
});

const notaForm = useTemplateRef("nota");
const frmSeleccionQuote = useTemplateRef("frmSeleccionQuote");

const dialogCorrelativos = ref(false);
const correlativos = ref<{ code: string }[]>([]);
const IdempotencyKey = ref("");
const verPrevisualizacion = ref(true);
const verDatosPreview = ref(true);
const proveedorInstructivo = ref<unknown>({});
const dialogSequenceInstructivo = ref(false);
const dialogFiles = ref(false);
const nuevoexpediente = ref<string | boolean>("");
const aprobarflag = ref(false);
const id_exp = ref<number | string>("");
const fecha_validez = ref<string | undefined>("");
const descripcionNota = ref("");
const dialog = ref(false);
const seleccionQuoteAprobar = ref(false);
const page = ref(1);
const nro_propuesta = ref<number | string>("");
const dialogConfig = ref(false);
const dialogCostos = ref(false);
const dialogReplaceCosts = ref(false);
const textValidacionPago = ref("");
const activarBtnContinuar = ref(true);
const loading = ref(false);
const lstHouse = ref<HouseAsociadoMaster[]>([]);
const dialogHouse = ref(false);
const id_house = ref<number | string>("");
const optionCostos = [
  { id: "0", text: "No hacer ninguna acción" },
  { id: "1", text: "Reemplazar los costos, ya existente de proveedores" },
  {
    id: "2",
    text: "Sumar los nuevos costos, a los costos ya existentes de proveedores",
  },
];
const optionHouse = [
  // { id: "0", text: "Crear un nuevo house" },
  {
    id: "1",
    text: "Reemplazar los nuevos montos, ya existente del house",
  },
  {
    id: "2",
    text: "Sumar los nuevos montos, a los costos ya existentes del house",
  },
];
const id_opcion = ref<number | string>("0");
const id_opcion_house = ref<number | string>("0");
const headersFiles = [
  { title: "Archivo", key: "name" },
  { title: "", key: "action" },
];
const url_folderonedrive = ref<string | undefined>("");
let stepAprobado: number | undefined;

const activarBotonAsociarMaster = computed(() => {
  if (id_opcion.value == 1) {
    const exp = appStore.itemsMasterList.find(
      (v: ExpedienteMaster) => v.id == id_exp.value,
    );
    const clienteVarios = "CLIENTE VARIOS";

    if (exp && exp.Expediente) {
      const esMultiple = exp.Expediente.includes(clienteVarios);

      if (esMultiple) {
        return false;
      }
    }
  }
  return true;
});
const mostrarMensajeClienteVariosExp = computed(() => {
  if (id_opcion.value == 1) {
    const exp = appStore.itemsMasterList.find(
      (v: ExpedienteMaster) => v.id == id_exp.value,
    );
    const clienteVarios = "CLIENTE VARIOS";
    if (exp && exp.code_master) {
      const esMultiple = exp.code_master.includes(clienteVarios);

      if (esMultiple) {
        return true;
      }
    }
  }
  return false;
});



const nroPropuestaActual = computed(() => {
  const lista = pricingStore.listIngresosInstructivo;
  const index = page.value - 1;
  if (!lista || !lista.length || index < 0 || index >= lista.length) {
    return "";
  }
  const item = lista[index];
  return item && item.nro_propuesta ? item.nro_propuesta : "";
});
// ===== Instructivo de embarque (vista) =====
const paisCliente = computed(
  () => (pricingStore.dataCliente as { id_pais?: number | null }).id_pais ?? sessionUser().id_pais ?? null,
);
const numeroBonito = (valor: unknown, decimales = 2) =>
  Number(valor || 0).toLocaleString("en-US", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
const datosEmbarque = computed(() => {
  const ins = pricingStore.listInstructivo[0];
  const dp = pricingStore.datosPrincipales;
  const contenedores = (dp.containers ?? []).filter((c) => Number(c.cantidad) > 0);
  const datos = [
    { label: "Tipo de Embarque", icono: "mdi-ferry", valor: [ins?.sentido, ins?.carga, ins?.incoterms].filter(Boolean).join(" - ") || "—" },
    { label: "Origen – Destino", icono: "mdi-map-marker-path", valor: `${ins?.origen || "—"} – ${ins?.destino || "—"}` },
  ];
  if (contenedores.length) {
    datos.push({
      label: "Contenedores",
      icono: "mdi-truck-cargo-container",
      valor: contenedores.map((c) => `${c.cantidad} x ${c.description ?? c.code ?? ""}`).join(", "),
    });
  } else {
    datos.push(
      { label: "Bultos", icono: "mdi-package-variant", valor: numeroBonito(dp.numerobultos, 0) },
      { label: "Peso", icono: "mdi-weight-kilogram", valor: `${numeroBonito(dp.peso)} kg` },
      { label: "Volumen", icono: "mdi-cube-outline", valor: `${numeroBonito(dp.volumen)} m³` },
    );
  }
  return datos;
});
const ICONOS_SERVICIO: [RegExp, string][] = [
  [/flete|mar[ií]tim|a[eé]re/i, "mdi-ferry"],
  [/seguro/i, "mdi-shield-check-outline"],
  [/coloader|consolid/i, "mdi-package-variant-closed"],
  [/almac/i, "mdi-warehouse"],
  [/transporte|traslado|recojo/i, "mdi-truck-outline"],
  [/impuesto/i, "mdi-cash-multiple"],
  [/aduan/i, "mdi-file-document-check-outline"],
  [/gasto/i, "mdi-receipt-text-outline"],
];
const serviciosVista = computed(() =>
  (pricingStore.listServiciosInstructivo ?? []).map((servicio) => ({
    nombre: servicio.name ?? "",
    si: String(servicio.status ?? "").toUpperCase() === "SI",
    icono: ICONOS_SERVICIO.find(([patron]) => patron.test(servicio.name ?? ""))?.[1] ?? "mdi-check-decagram-outline",
  })),
);
// Solo lo que aplica: permisos especiales (si la carga activa el aviso por peso / volumen), carga IMO y, si se
// respondió en Pricing, el certificado de origen (con partida y captura si exonera)
const { notice: avisoPermisos } = useSpecialRateNotice();
const detallesImportantes = computed(() => {
  const dp = pricingStore.datosPrincipales;
  const lista: { label: string; icono: string; valor: string; clase: string; alerta?: boolean; archivo?: { ruta: string; name: string } }[] = [];
  const condicionesPermisos = metConditionsText(avisoPermisos.value, cargoMeasuresOf(dp));
  if (condicionesPermisos.length) {
    lista.push({
      label: "Permisos especiales",
      icono: "mdi-file-document-check-outline",
      valor: `Sí · ${condicionesPermisos.join("; ")}`,
      clase: "ie-pill--si",
      alerta: true,
    });
  }
  if (typeof dp.dangerous_goods === "boolean") {
    lista.push({
      label: "Carga IMO (peligrosa)",
      icono: "mdi-alert-outline",
      valor: dp.dangerous_goods ? "Sí" : "No",
      clase: dp.dangerous_goods ? "ie-pill--si" : "ie-pill--no",
      alerta: dp.dangerous_goods,
    });
  }
  const adValorem = dp.advalorem;
  if (adValorem && typeof adValorem.exonera === "boolean") {
    lista.push({
      label: "Certificado de Origen (exonera Ad Valorem)",
      icono: "mdi-file-certificate-outline",
      valor: adValorem.exonera ? "Sí" : "No",
      clase: adValorem.exonera ? "ie-pill--si" : "ie-pill--no",
    });
    if (adValorem.exonera) {
      lista.push({ label: "Partida Arancelaria", icono: "mdi-barcode", valor: adValorem.partida || "—", clase: "ie-pill--dato" });
      lista.push({
        label: "Captura de Aduana (SUNAT)",
        icono: "mdi-image-outline",
        valor: adValorem.captura ? "" : "Sin archivo",
        clase: "ie-pill--no",
        ...(adValorem.captura?.ruta ? { archivo: { ruta: adValorem.captura.ruta, name: adValorem.captura.name } } : {}),
      });
    }
  }
  return lista;
});
// "Ver Instructivo" (aprobada): solo la previsualización, con Enviar Correo / Imprimir / Cancelar
const modoVista = ref(false);
// "Pago a Proveedores": ver los pagos hechos o ingresar uno nuevo
const dialogPagoProveedores = ref(false);
const pagoProveedoresRef = ref<{ cargar: () => Promise<void> } | null>(null);

const correlativoPrincipal = computed(() => {
  return (correlativos.value.length ? correlativos.value[0]! : "") as unknown as { code?: string };
});
const correlativosSecundarios = computed(() => {
  return correlativos.value.slice(1);
});

onMounted(async () => {
  IdempotencyKey.value = generateIdempotencyKey();
  const traficoListo = Promise.resolve(quoteTraffic.load()).catch(() => undefined);
  if (!appStore.itemsPais?.length) void appStore._getPais();
  stepAprobado = route.params.step
    ? parseInt(route.params.step as string)
    : 1;
  nextTick(async () => {
    setTimeout(async () => {
      await pricingStore.generaInstructivoparaguardata();
      await traficoListo;
      // paso 5: el instructivo para ver (aprobada, o enviada a Tráfico desde el aviso "Nuevo Embarque de Tráfico")
      if ((pricingStore.aprobadoflag || pendingTrafficFile.value) && stepAprobado == 5) {
        modoVista.value = true;
        verDatosPreview.value = true;
        sendingInstructivo.value = false;
        dialogSequenceInstructivo.value = true;
      }
    }, 4000);
  });
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function tienePagosAsociados() {
  if (id_exp.value) {
    const val = appStore.itemsMasterList.find(
      (v: ExpedienteMaster) => v.id == id_exp.value,
    )!;
    if (val.tienepagos) {
      return true;
    }
  }
  return false;
}
function abrirCarpeta(url?: string | null) {
  if (!url) {
    Swal.fire({
      icon: "warning",
      title: "Error",
      text: "No existe carpeta asociada.",
    });
    return;
  }

  window.open(url, "_blank");
}
function irAControlDeGastos() {
  console.log();
  Swal.fire({
    icon: "question",
    title: "Ir a Control de Gastos",
    text: "¿Desea Ir al control de Gastos Asociado a esta Cotización?",
    allowEnterKey: false,
    allowEscapeKey: false,
    allowOutsideClick: false,
    confirmButtonText: "Si, ir al control de Gastos",
    denyButtonText: "Cancelar",
    showCloseButton: true,
  }).then((res) => {
    if (res.isConfirmed) {
      router.push({
        name: "editControlGasto",
        params: {
          id: pricingStore.id_master,
          id_branch: JSON.parse(sessionStorage.getItem("dataUser") as string)[0]
            .id_branch,
        },
      });
    }
  });
}
function cerrarDialogoSequenceInstructivo() {
  if (modoVista.value) {
    dialogSequenceInstructivo.value = false;
    modoVista.value = false;
    return;
  }
  Swal.fire({
    icon: "warning",
    title: "Advertencia",
    text: "Si cierra esta pestaña no se guardará ningún cambio. Está seguro de cerrar esta pestaña.",
    allowEnterKey: false,
    allowEscapeKey: false,
    allowOutsideClick: false,
    confirmButtonText: "Si, cerrar.",
    cancelButtonText: "Cancelar",
    cancelButtonColor: "red",
    showCancelButton: true,
  }).then((res) => {
    if (res.isConfirmed) {
      dialogSequenceInstructivo.value = false;
      sendingInstructivo.value = false;
    }
  });
  // dialogSequenceInstructivo
}
function abrirInstructivoAprobado() {
  modoVista.value = true;
  verDatosPreview.value = true;
  sendingInstructivo.value = false;
  dialogSequenceInstructivo.value = true;
}
// "Ingresar Nuevo Pago" (diálogo de 3 pasos): se carga en el mismo expediente (ingresos, costos y sus solicitudes)
// en el siguiente correlativo del house.
const dialogNuevoPago = ref(false);
const registrandoNuevoPago = ref(false);
let llaveNuevoPago = "";
const nuevoPagoRef = ref<{ registrado: () => void } | null>(null);
function abrirNuevoPago() {
  llaveNuevoPago = generateIdempotencyKey();
  dialogNuevoPago.value = true;
}
async function registrarNuevoPago(datos: Record<string, unknown>) {
  if (registrandoNuevoPago.value) return;
  const { isConfirmed } = await Swal.fire({
    icon: "question",
    title: "¿Enviar el nuevo pago a Administración?",
    html: "Se cargará en el mismo expediente, en el <b>siguiente correlativo</b>: ingresos, costos y sus solicitudes.",
    showCancelButton: true,
    confirmButtonText: "Sí, enviar",
    cancelButtonText: "Revisar",
    confirmButtonColor: "#1e5bd8",
    reverseButtons: true,
  });
  if (!isConfirmed) return;
  registrandoNuevoPago.value = true;
  void Swal.fire({ title: "Registrando el nuevo pago…", allowOutsideClick: false, didOpen: () => Swal.showLoading() });
  try {
    const { data } = await axios
      .post(
        import.meta.env.VITE_URL_MAIN + "quote_pago_adicional",
        { id_quote: route.params.id, datos },
        { headers: { "idempotency-key": llaveNuevoPago } },
      )
      .catch((error) => ({ data: error?.response?.data }));
    const fila = data?.data?.[0];
    if (!data?.estadoflag || !fila?.estadoflag) {
      void Swal.fire({ icon: "warning", text: fila?.mensaje || data?.mensaje || "No se pudo registrar el nuevo pago." });
      llaveNuevoPago = generateIdempotencyKey();
      return;
    }
    nuevoPagoRef.value?.registrado();
    dialogNuevoPago.value = false;
    void Swal.fire({ icon: "success", title: `Pago N° ${fila.numero} registrado`, text: fila.mensaje });
    void pagoProveedoresRef.value?.cargar();
    await pricingStore.getInstructivoId({ id: route.params.id as string });
  } catch (error) {
    console.error(error);
    llaveNuevoPago = generateIdempotencyKey();
    void Swal.fire({ icon: "error", text: "No se pudo registrar el nuevo pago. Inténtalo nuevamente." });
  } finally {
    registrandoNuevoPago.value = false;
  }
}
const impuestosInstructivo = useImpuestosInstructivo();
type AprobacionInstructivo = (typeof pricingStore.listIngresosInstructivoAprobar)[number];
// Subtipo Grupal: el total de impuestos de aduana (el del resumen financiero) va como un concepto más en ingresos y en
// costos, con el proveedor SUNAT de la empresa. La BD solo lo registra si la cotización es Grupal; con Aduanas unificada
// los impuestos ya vienen en su bloque.
function listasAprobacion(aprobacion: AprobacionInstructivo) {
  const total = pricingStore.aduanaBlock ? 0 : impuestosInstructivo.totalImpuestos(nro_propuesta.value);
  if (!(total > 0)) return { listCostosInstructivo: aprobacion.dataCostos, listVentasInstructivo: aprobacion.dataVentas };
  const concepto = { service: CONCEPTO_IMPUESTO_ADUANA, descripcion: CONCEPTO_IMPUESTO_ADUANA, valor: total, igv: 0, total, sistema: "IMPUESTO_ADUANA" };
  return {
    listCostosInstructivo: [...aprobacion.dataCostos, { ...concepto, id: null }],
    listVentasInstructivo: [...aprobacion.dataVentas, concepto],
  };
}
function approvalAmounts(): ApprovalAmounts {
  const approval = pricingStore.listIngresosInstructivoAprobar.find((v) => v.nro_propuesta == nro_propuesta.value)!;
  const total = approval.dataIngresos.find((v) => v.descripcion === "TOTAL")!;
  return {
    totalIngreso: total.valor,
    igvIngreso: total.igv,
    valorIngreso: total.valor,
    id_opcion: id_opcion.value,
    ...listasAprobacion(approval),
  };
}
function getIconFile(item: ArchivoDrive) {
  if (item.folder) return "mdi-folder";

  const extension = item.extension ? item.extension.toLowerCase() : "";

  switch (extension) {
    case "pdf":
      return "mdi-file-pdf-box";
    case "xls":
    case "xlsx":
      return "mdi-file-excel";
    case "doc":
    case "docx":
      return "mdi-file-word";
    case "png":
    case "jpg":
    case "jpeg":
      return "mdi-file-image";
    case "zip":
    case "rar":
      return "mdi-zip-box";
    default:
      return "mdi-file";
  }
}

function getColorIcon(item: ArchivoDrive) {
  if (item.folder) return "amber";
  const extension = item.extension ? item.extension.toLowerCase() : "";

  const colors: Record<string, string> = {
    pdf: "red",
    xlsx: "green",
    xls: "green",
    docx: "blue",
    doc: "blue",
    png: "purple",
    jpg: "purple",
  };

  return colors[extension] || "grey";
}
async function guardarConfig() {
  await configEmpresaStore.GuardarConfiguracionEmpresa();
  await securitysStore.ObtenerDatosConfig();
  dialogConfig.value = false;
  abrirSeleccionDeQuoteAAprobar();
}
function onMasterSelected(master: ExpedienteMaster) {
  id_exp.value = master.id;
  url_folderonedrive.value = master.url_folderonedrive;
  continuarAprobar();
}
async function imprimir() {
  pricingStore.opcionCostos
    .filter((v) => !!v.selected)
    .forEach((opcion) => {
      pricingStore.imprimirInstructivoQuote({
        nro_propuesta: opcion.nro_propuesta,
        url_folderonedrive: pricingStore.datosPrincipales.url_folderonedrive,
      } as { nro_propuesta?: number });
    });
}
async function reversar() {
  const reversada = await reversarCotizacion(
    route.params.id as string,
    pricingStore.listInstructivo[0]?.expediente,
    undefined,
    pricingStore.quotePair?.aduana_code,
  );
  if (reversada) window.location.reload();
}
async function approveQuote(details: AprobacionCotizacion) {
  Swal.fire({
    icon: "info",
    title: "Aprobando cotización",
    allowOutsideClick: false,
    didOpen: () => Swal.showLoading(),
  });
  const approved = await pricingStore.aprobarCotizacion({ ...details, IdempotencyKey: IdempotencyKey.value });
  if (!approved) IdempotencyKey.value = generateIdempotencyKey();
}
async function guardarNota() {
  if ((await notaForm.value!.validate()).valid) {
    appStore.spiner = true;
    const data = {
      name: descripcionNota.value,
      id_quote: route.params.id,
    };
    await pricingStore.setNoteQuote(data);
    notaForm.value!.reset();
    await pricingStore.getInstructivoId({ id: route.params.id as string });
    dialog.value = false;
    appStore.spiner = false;
  }
}
// Los masters del cliente se cargan en segundo plano al abrir "Aprobar" (el diálogo abre al instante);
// solo se esperan cuando hay que elegir expediente.
let mastersListos: Promise<unknown> = Promise.resolve();
const PAIR_NOT_READ =
  "No pudimos comprobar si esta cotización está unificada con una de Aduanas. Revisa tu conexión e inténtalo de nuevo.";
/** A consolidated quote waits for its Aduanas quote; the server says what is missing. */
async function consolidationStopsSend(): Promise<boolean> {
  const pairRead = await pricingStore.loadQuotePair();
  const stop = pairRead ? pricingStore.quotePair?.send_stop : PAIR_NOT_READ;
  if (stop) await Swal.fire({ icon: "warning", title: "Advertencia", text: stop });
  return Boolean(stop);
}
/** The lists to send follow the pair as it is now, not as it was when the send was opened. */
async function sendListsAreCurrent(): Promise<boolean> {
  if (await consolidationStopsSend()) return false;
  await pricingStore.generaInstructivoparaguardata();
  return true;
}
async function abrirSeleccionDeQuoteAAprobar() {
  if (await consolidationStopsSend()) return;
  const opcionCostos = pricingStore.opcionCostos.filter(
    (v) => !!v.selected,
  );
  if (opcionCostos.length != 1) {
    Swal.fire({
      icon: "warning",
      title: "Costos",
      text: "Es necesario seleccionar opción para cotizar",
    });
    return;
  }
  const costosFlete = opcionCostos[0]!.listCostos.filter(
    (v) => v.esfleteflag == 1 && v.status == 1 && v.esopcionflag == 1,
  );

  const proveedoresUnicos = [
    ...new Set(costosFlete.map((v) => v.id_proveedor)),
  ];
  if (proveedoresUnicos.length > 1) {
    Swal.fire({
      icon: "warning",
      title: "Costos",
      text: "Para aprobar, en la sección Flete y gastos de origen, debe tener un solo proveedor",
    });
    return;
  }
  proveedorInstructivo.value = appStore.provedores.find(
    (v: ProveedorPricing) => v.id == proveedoresUnicos[0],
  );

  const val = JSON.parse(sessionStorage.getItem("ConfigEmpresa") as string);
  dialogConfig.value = !val.existemaster;
  if (dialogConfig.value) {
    return false;
  }

  mastersListos = appStore
    .cargarMaster(pricingStore.datosPrincipales as unknown as Parameters<typeof appStore.cargarMaster>[0])
    .catch((error) => console.error(error));

  seleccionQuoteAprobar.value = true;
}
function mostrarBtnAprobar() {
  return sendTargets.value.length > 0;
}
function abrirModalListadoArchivos() {
  dialogFiles.value = true;
}
function abrirSeleccionCorreo() {
  const hasDraft = !!pricingStore.datosPrincipales.datosinstructivomanual;
  Swal.fire({
    icon: "question",
    title: hasDraft ? "¿Continuar el instructivo?" : "¿Empezar Instructivo?",
    text: hasDraft ? "Tienes un borrador guardado. Seguirás desde donde lo dejaste." : undefined,
    showConfirmButton: true,
    confirmButtonText: hasDraft ? "Continuar" : "Empezar",
    cancelButtonText: "Cancelar",
    allowEnterKey: false,
    allowEscapeKey: false,
    allowOutsideClick: false,
  }).then((confirmacion) => {
    if (confirmacion.isConfirmed) {
      dialogFiles.value = false;
      modoVista.value = false;
      sendingInstructivo.value = true;
      dialogSequenceInstructivo.value = true;
    }
  });
}
async function abrirModalAprobar() {
  dialogFiles.value = false;
  dialogSequenceInstructivo.value = false;
  if (!(await sendListsAreCurrent())) return false;
  await nextTick();
  const formulario = frmSeleccionQuote.value;
  if (!formulario) {
    return false;
  }
  if ((await formulario.validate()).valid) {
    const fechaValidezOpcion = pricingStore.opcionCostos.filter(
      (v) => v.nro_propuesta == nro_propuesta.value,
    )[0]!.date_end;
    let esValida = moment(fechaValidezOpcion).isSameOrAfter(moment(), "day");
    if (!esValida) {
      return Swal.fire({
        icon: "warning",
        title: "Advertencia",
        text: "No se puede aprobar ya que la validez ya expiró.",
      }).then(() => false);
    }
    if (quoteTraffic.goesToTraffic.value) {
      seleccionQuoteAprobar.value = false;
      return quoteTraffic.sendQuote(approvalAmounts());
    }
    esValida = moment(fechaValidezOpcion, "YYYY-MM-DD").isSameOrAfter(
      moment().add(15, "days").startOf("day"),
    );
    const hoy = moment();
    const newFechaValize = moment(fechaValidezOpcion);
    const cantFecha = newFechaValize.diff(hoy, "days");

    if (!esValida) {
      const answer = await Swal.fire({
        icon: "question",
        title: "Advertencia",
        text: `Quedan ${
          cantFecha + 1
        } días de validez. ¿Desea continuar.? `,
        allowEnterKey: false,
        allowOutsideClick: false,
        allowEscapeKey: false,
        showCancelButton: true,
        confirmButtonText: "Enviar a Operaciones.",
        cancelButtonText: "No aprobar.",
      });
      if (answer.isDismissed) {
        return false;
      }
    }
    return chooseExpediente();
  }
}
async function chooseExpediente() {
  nuevoexpediente.value = true;
  id_exp.value = "";
  await mastersListos;
  const kind = await askExpedienteKind(appStore.itemsMasterList.length > 0);
  if (kind === "existing") {
    nuevoexpediente.value = false;
    aprobarflag.value = true;
    return;
  }
  if (kind !== "new") return;
  const fecha = await askMasterAvailabilityDate();
  if (!fecha) return;
  fecha_validez.value = fecha;
  if (!(await sendListsAreCurrent())) return;
  const opcion = pricingStore.listIngresosInstructivoAprobar.filter(
    (v) => v.nro_propuesta == nro_propuesta.value,
  )[0]!;
  const total = opcion.dataIngresos.filter((v) => v.descripcion === "TOTAL")[0]!;
  await approveQuote({
    id_quote: route.params.id,
    nuevoexpediente: true,
    id_exp: id_exp.value,
    fecha_validez: fecha_validez.value,
    totalIngreso: total.valor,
    igvIngreso: total.igv,
    valorIngreso: total.valor,
    ...listasAprobacion(opcion),
    id_house: id_house.value,
    id_opcion: id_opcion.value,
    url_folderonedrive: url_folderonedrive.value,
  });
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
    const config = {
      method: "get",
      url: import.meta.env.VITE_URL_MAIN + "validar_existe_pago_master",
      headers: {
        "Content-Type": "application/json",
      },
      params: {
        id: id_exp.value,
      },
    };
    const res = await axios(config).then((res) => {
      return res.data;
    });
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

  const config = {
    method: "get",
    url: import.meta.env.VITE_URL_MAIN + "validar_existe_pago_house",
    headers: {
      "Content-Type": "application/json",
    },
    params: {
      id: id_house.value,
    },
  };
  const res = await axios(config).then((res) => {
    return res.data;
  });
  activarBtnContinuar.value = res.estadoflag;
  textValidacionPago.value = res.mensaje;
  return;
}
async function buscarHouseAsociadosAMaster() {
  lstHouse.value = [];
  const config = {
    method: "get",
    url: import.meta.env.VITE_URL_MAIN + "cargar_house_asociado_master",
    headers: {
      "Content-Type": "application/json",
    },
    params: {
      id_master: id_exp.value,
    },
  };
  loading.value = true;
  const res = await axios(config).then((res) => {
    return res.data;
  });
  loading.value = false;

  if (!!res.estadoflag) {
    lstHouse.value = res.data;
  }
  lstHouse.value.unshift({
    id: 0,
    code_house: "CREAR UN NUEVO HOUSE",
  });
  activarBtnContinuar.value = true;
  textValidacionPago.value = "";
  aprobarflag.value = false;
  dialogHouse.value = true;
}
function continuarAprobar() {
  id_opcion.value = "";
  aprobarflag.value = false;
  dialogCostos.value = true;
}
async function aprobar() {
  if (id_opcion_house.value == 1) {
    const house = lstHouse.value.find((v) => v.id == id_house.value)!;

    correlativos.value = house.correlativos
      ? house.correlativos.split(",").map((item) => ({
          code: item.trim(),
        }))
      : [];
    dialogCorrelativos.value = true;
  } else {
    continuarAprobarHouses();
  }
}
async function continuarAprobarHouses() {
  dialogCorrelativos.value = false;
  if (!(await sendListsAreCurrent())) return;

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const sum = pricingStore.listIngresosInstructivoAprobar.filter(
    (v) => v.nro_propuesta == nro_propuesta.value,
  );
  const igv = pricingStore.listIngresosInstructivoAprobar
    .filter((v) => v.nro_propuesta == nro_propuesta.value)[0]!
    .dataIngresos.filter((v) => v.descripcion === "TOTAL")[0]!.igv;
  const valor = pricingStore.listIngresosInstructivoAprobar
    .filter((v) => v.nro_propuesta == nro_propuesta.value)[0]!
    .dataIngresos.filter((v) => v.descripcion === "TOTAL")[0]!.valor;
  const { listCostosInstructivo, listVentasInstructivo } = listasAprobacion(
    pricingStore.listIngresosInstructivoAprobar.filter((v) => v.nro_propuesta == nro_propuesta.value)[0]!,
  );
  if (id_exp.value) {
    await approveQuote({
      id_quote: route.params.id,
      nuevoexpediente: false,
      id_exp: id_exp.value,
      fecha_validez: fecha_validez.value,
      totalIngreso: valor,
      igvIngreso: igv,
      valorIngreso: valor,
      listCostosInstructivo: listCostosInstructivo,
      listVentasInstructivo: listVentasInstructivo,
      id_house: id_house.value,
      id_opcion: id_opcion.value,
      id_opcion_house: id_opcion_house.value,
      url_folderonedrive: url_folderonedrive.value,
    });
    aprobarflag.value = false;
  }
}

function getProveedor(element: OpcionCosto) {
  const id_proveedor = element.listCostos.some(
    (v) => v.code_cost == 4 && v.esopcionflag == 1,
  )
    ? element.listCostos.filter(
        (v) => v.code_cost == 4 && v.esopcionflag == 1,
      )[0]!.id_proveedor
    : "";
  const nameProveedor = id_proveedor
    ? appStore.provedores.find((v: ProveedorPricing) => v.id == id_proveedor)
    : "";
  return nameProveedor ? nameProveedor.namelong : " Sin Proveedor";
}
</script>

<template>
  <v-container v-if="(pricingStore.listInstructivo || []).length">
    <MasterSelectDialog
      v-model="aprobarflag"
      :masters="appStore.itemsMasterList"
      :quote="pricingStore.datosPrincipales"
      :loading="loading"
      @select="onMasterSelected"
    />
    <AprobarDestinoDialog
      ref="frmSeleccionQuote"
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
          :class="pricingStore.aprobadoflag ? 'ie-estado--ok' : 'ie-estado--pend'"
        >{{ approvalState }}</span>
      </header>
      <div class="ie-sub">
        <span class="ie-sub__exp">{{ pricingStore.listInstructivo[0]!.expediente }}<template v-if="nroPropuestaActual"> · Opción N° {{ nroPropuestaActual }}</template></span>
        <v-btn
          v-if="pricingStore.listInstructivo[0]!.code_master"
          variant="tonal"
          color="info"
          size="small"
          append-icon="mdi-cash-fast"
          class="ie-sub__exp-btn"
          @click="irAControlDeGastos"
        >
          Exp. Master: {{ pricingStore.listInstructivo[0]!.code_master || "--" }}
          · Exp. House: {{ pricingStore.listInstructivo[0]!.code_house || "--" }}
        </v-btn>
      </div>

      <div class="ie-acciones">
        <v-btn
          v-if="mostrarBtnAprobar() && can('lstQuote', 'MODIFICAR')"
          class="ie-btn ie-btn--primario"
          prepend-icon="mdi-send-outline"
          @click="abrirSeleccionDeQuoteAAprobar()"
        >
          Enviar a Operaciones / Tráfico
        </v-btn>
        <v-btn
          v-if="pricingStore.aprobadoflag && can('lstQuote', 'MODIFICAR')"
          class="ie-btn ie-btn--primario"
          prepend-icon="mdi-eye-outline"
          @click="abrirInstructivoAprobado()"
        >
          Ver Instructivo
        </v-btn>
        <v-btn
          v-if="pricingStore.aprobadoflag"
          class="ie-btn ie-btn--borde"
          prepend-icon="mdi-credit-card-outline"
          @click="dialogPagoProveedores = true"
        >
          Pago a Proveedores
        </v-btn>
        <v-btn
          v-if="pricingStore.aprobadoflag && pricingStore.listInstructivo[0]!.code_house && can('lstQuote', 'MODIFICAR')"
          class="ie-btn ie-btn--peligro"
          prepend-icon="mdi-undo-variant"
          @click="reversar()"
        >
          Reversar Aprobación
        </v-btn>
        <v-btn
          v-if="can('lstQuote', 'EXPORTAR')"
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
      <div
        v-if="(pricingStore.opcionCostos || []).filter((v) => !!v.selected).length > 1"
        class="ie-paginas"
      >
        <span>Opciones aprobables:</span>
        <v-pagination
          v-model="page"
          :length="(pricingStore.opcionCostos || []).filter((v) => !!v.selected).length"
          density="comfortable"
          rounded
        />
      </div>

      <!-- 01 DATOS DEL EMBARQUE -->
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
                {{ pricingStore.datosPrincipales.nombre }}
              </div>
              <div
                v-if="pricingStore.datosPrincipales.telefono"
                class="ie-dato__tel"
              >
                <v-icon size="16">
                  mdi-phone-outline
                </v-icon>
                <TelefonoVista
                  :telefono="String(pricingStore.datosPrincipales.telefono)"
                  :pais-entidad="paisCliente"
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
          <span v-if="pricingStore.vendedor"><b>Vendedor:</b> {{ pricingStore.vendedor }}</span>
          <span v-if="pricingStore.listInstructivo[0]!.proveedor"><b>Proveedor:</b> {{ pricingStore.listInstructivo[0]!.proveedor }}</span>
          <span v-if="pricingStore.listInstructivo[0]!.fiscal"><b>Nombre fiscal:</b> {{ pricingStore.listInstructivo[0]!.fiscal }}</span>
          <span v-if="pricingStore.listInstructivo[0]!.ruc"><b>RUC:</b> {{ pricingStore.listInstructivo[0]!.ruc }}</span>
          <span v-if="pricingStore.listInstructivo[0]!.direccion"><b>Dirección:</b> {{ pricingStore.listInstructivo[0]!.direccion }}</span>
          <span v-if="pricingStore.listInstructivo[0]!.icotems == 'SXWORK' && pricingStore.listInstructivo[0]!.direccionorigen"><b>Dirección origen:</b> {{ pricingStore.listInstructivo[0]!.direccionorigen }}</span>
        </div>
      </section>

      <div class="ie-dos">
        <!-- 02 SERVICIOS -->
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

        <!-- 03 DETALLES IMPORTANTES -->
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
          <div class="ie-aviso">
            <v-icon size="18">
              mdi-information-outline
            </v-icon>
            Partida arancelaria y captura de Aduana solo aparecen cuando exonera el Ad Valorem.
          </div>
        </section>
      </div>

      <!-- 04 RESUMEN FINANCIERO -->
      <section class="ie-sec">
        <div class="ie-sec__head">
          <span class="ie-sec__num">04.</span> Resumen Financiero
        </div>
        <div class="ie-sec__body">
          <ResumenFinancieroInstructivo :nro-propuesta="nroPropuestaActual" />
        </div>
      </section>

      <!-- 05 NOTAS ESPECIALES -->
      <section class="ie-sec ie-sec--gris">
        <div class="ie-sec__head">
          <span class="ie-sec__num">05.</span> Notas Especiales
          <v-spacer />
          <v-btn
            v-if="can('lstQuote', 'MODIFICAR')"
            variant="flat"
            prepend-icon="mdi-plus-circle-outline"
            class="ie-btn-mini ie-btn-nota"
            @click="dialog = !dialog"
          >
            Agregar nota
          </v-btn>
        </div>
        <div class="ie-lista">
          <div
            v-for="(nota, i) in (pricingStore.listInstructivo[0]!.notas as { description?: string }[] | undefined) ?? []"
            :key="i"
            class="ie-lista__fila"
          >
            <v-icon
              size="20"
              color="#5b6577"
            >
              mdi-note-text-outline
            </v-icon>
            <span class="ie-lista__nombre">{{ nota.description }}</span>
          </div>
          <div
            v-if="!((pricingStore.listInstructivo[0]!.notas as unknown[] | undefined) ?? []).length"
            class="ie-lista__vacio"
          >
            Sin notas especiales.
          </div>
        </div>
      </section>
    </div>
    <v-dialog
      v-model="dialog"
      max-width="600px"
      transition="dialog-transition"
    >
      <v-card>
        <v-card-title primary-title>
          NUEVA NOTA:
        </v-card-title>
        <v-card-text>
          <v-form ref="nota">
            <v-text-field
              label="DESCRIPCIÓN"
              v-model="descripcionNota"
            />
          </v-form>
        </v-card-text>
        <v-card-actions>
          <v-btn
            color="success"
            variant="text"
            @click="guardarNota"
          >
            Añadir
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog
      v-model="dialogConfig"
      persistent
      max-width="30%"
      transition="dialog-transition"
    >
      <v-card>
        <ConfigCotizacion />
        <v-card-actions>
          <v-spacer />
          <v-btn
            class="mx-1"
            color="success"
            @click="guardarConfig()"
          >
            Guardar
          </v-btn>
          <!-- <v-btn class="mx-1" color="error">Cancelar</v-btn> -->
        </v-card-actions>
      </v-card>
    </v-dialog>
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
      v-model="dialogFiles"
      max-width="40%"
    >
      <v-card>
        <v-card-title> Archivos a Copiar </v-card-title>
        <v-card-text>
          <v-data-table
            :headers="headersFiles"
            :items="pricingStore.listadoFilesDrive"
            show-select
            v-model="pricingStore.selectedFile"
            item-value="id"
            return-object
          >
            <template #[`item.action`]="{ item }">
              <v-btn
                variant="text"
                icon
                size="small"
                :color="getColorIcon(item)"
                :href="item.webUrl"
                target="_blank"
              >
                <v-icon>{{ getIconFile(item) }}</v-icon>
              </v-btn>
            </template>
          </v-data-table>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            size="small"
            color="success"
            @click="abrirSeleccionCorreo"
          >
            Continuar
          </v-btn>
          <v-btn
            size="small"
            color="error"
            @click="dialogFiles = false"
          >
            Cancelar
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
              {{ modoVista ? "Instructivo de Embarque" : `Instructivo de Pricing a ${instructivoDestino === "TRAFFIC" ? "Tráfico" : "Operaciones"}` }}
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
    <PagoProveedoresDialog
      ref="pagoProveedoresRef"
      v-model="dialogPagoProveedores"
      :quote-id="route.params.id as string"
      :id-master="pricingStore.id_master"
      :puede-editar="can('lstQuote', 'MODIFICAR')"
      :puede-ingresar="can('lstQuote', 'MODIFICAR')"
      @nuevo-pago="abrirNuevoPago"
    />
    <NuevoPagoProveedorDialog
      ref="nuevoPagoRef"
      v-model="dialogNuevoPago"
      :quote-id="route.params.id as string"
      :guardando="registrandoNuevoPago"
      @registrar="registrarNuevoPago"
    />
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
