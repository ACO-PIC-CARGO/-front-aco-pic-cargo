<script setup lang="ts">
import { pedirDatosProveedor } from "@/composables/useDatosContacto";
import { computed, nextTick, ref, watch } from "vue";
import { useDisplay } from "vuetify";
import moment from "moment";
import Swal from "sweetalert2";
import axios from "@/api/http";
import { useAppStore } from "@/stores/app";
import { useBancosStore } from "@/stores/bancos";
import { useFilesStore } from "@/stores/files";
import { usePricingStore } from "@/stores/pricing";
import { abrirArchivo } from "@/composables/useVisorArchivo";
import { archivoDe } from "@/composables/usePagoProveedorInstructivo";
import {
  CODIGO_METODO_PAGO,
  CODIGOS_ALIBABA,
  CODIGOS_MADE_IN_CHINA,
  nombreMetodoPago,
  useMetodosPagoProveedor,
} from "@/composables/useMetodosPagoProveedor";
import ComprobantePagoCliente from "@/components/comun/ComprobantePagoCliente.vue";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import type { ArchivoComprobante } from "@/types/archivos";
import type { DocumentoInstructivo } from "@/types/cotizacion";
import { shortDate } from "@/utils/dates";

// "Ingresar Nuevo Pago" de una cotización aprobada, en 3 pasos: 1 Shipper, 2 Datos del pago (¿el cliente ya nos pagó?)
// y 3 Confirmación (monto a transferir, documentos y datos bancarios del proveedor).
// Todo viene del instructivo, menos el monto a transferir. El método de pago es el del instructivo (6.2): no se elige.
// Emite "registrar" con el mismo formato que usaba el instructivo (shippers, pagosProveedores y los datos de 6.1).
interface Shipper {
  id: number;
  namelong?: string;
}
type Datos = Record<string, unknown>;

const props = defineProps<{ modelValue: boolean; quoteId: number | string; guardando?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [valor: boolean]; registrar: [datos: Datos] }>();

const CAMPOS_CLIENTE = [
  "clientePago", "montoRecibido", "monedaRecibido", "fechaPagoCliente", "comprobantePagoCliente", "comprobantesPagoCliente",
  "cuentaPagoCliente", "cuentaPagoClienteTexto", "bancoPagoCliente", "bancoPagoClienteTexto", "nroOperacionPagoCliente",
];
const CAMPOS_PAGO = [
  "metodoPagoCodigo", "metodoPagoNombre", "metodoPagoOtro", "monto", "monedaPago", "nroFactura",
  "linkDePagoAlibaba", "contratoAlibaba", "numeroContratoAlibaba", "nombreBeneficiario", "direccionBeneficiario",
  "bancoBenbeficiario", "direccionBancoBeneficiario", "codigoSwift", "numeroCuentaBeneficiario",
  "capturaDatosBancarios", "qrPagoProveedor", "montoCNY", "montoUSD", "facturaPagoDoc", "comprobantePagoDoc",
  "tipoDocumentoPago",
];
// tipo del documento a pagar: siempre Factura Comercial del Proveedor (tipo 1 en Control de Gastos)
const TIPO_DOCUMENTO_FIJO = "1";
const TIPOS_DOCUMENTO = [{ value: TIPO_DOCUMENTO_FIJO, title: "Factura Comercial del Proveedor" }];
const CAMPOS_BANCO = [
  { key: "numeroCuentaBeneficiario", label: "Número de cuenta del beneficiario", icon: "mdi-credit-card-outline" },
  { key: "codigoSwift", label: "Código SWIFT", icon: "mdi-web" },
  { key: "nombreBeneficiario", label: "Nombre del beneficiario", icon: "mdi-account-outline" },
  { key: "direccionBeneficiario", label: "Dirección del beneficiario", icon: "mdi-map-marker-outline" },
  { key: "bancoBenbeficiario", label: "Banco beneficiario", icon: "mdi-bank-outline" },
  { key: "direccionBancoBeneficiario", label: "Dirección del banco beneficiario", icon: "mdi-map-marker-outline" },
];
const MAX_MB = 10;

const { smAndDown } = useDisplay();
const appStore = useAppStore();
const bancosStore = useBancosStore();
const filesStore = useFilesStore();
const pricingStore = usePricingStore();
const abierto = computed({
  get: () => props.modelValue,
  set: (valor: boolean) => emit("update:modelValue", valor),
});

const cargando = ref(false);
const paso = ref(1);
const pasoMaximo = ref(1);
const shippers = ref<Shipper[]>([]);
const shipperId = ref<number | null>(null);
const cliente = ref<Datos>({});
const pago = ref<Datos>({});
const montoListo = ref(false);
const documentosListos = ref(false);
const confirmaBancos = ref(false);
const borradorFecha = ref<string | null>(null);
const subiendo = ref<string | null>(null);
const inputArchivo = ref<HTMLInputElement | null>(null);
let campoArchivo: string | null = null;

const claveBorrador = computed(() => `aco:nuevo-pago:${props.quoteId}`);
const instructivo = computed(() => (pricingStore.datosPrincipales.datosinstructivomanual ?? {}) as Datos);
const copia = <T,>(valor: T): T => (valor === undefined ? valor : JSON.parse(JSON.stringify(valor)));

// ---------- Prellenado desde el instructivo ----------
function documentoInstructivo(keys: string[]): DocumentoInstructivo | null {
  const lista = (Array.isArray(instructivo.value.listaDocumentos) ? instructivo.value.listaDocumentos : []) as DocumentoInstructivo[];
  const docs = keys.map((k) => lista.find((d) => d.key === k)).filter((d): d is DocumentoInstructivo => !!d);
  return docs.find((d) => d.flag && d.file) ?? null;
}
function pagoDelInstructivo(id: number): Datos {
  const previos = (Array.isArray(instructivo.value.pagosProveedores) ? instructivo.value.pagosProveedores : []) as {
    id: number;
    datos?: Datos;
  }[];
  if (previos.length) return copia(previos.find((p) => p.id === id)?.datos ?? previos[0]?.datos ?? {});
  // un solo proveedor: los datos están sueltos en el instructivo y los documentos en su lista
  const datos: Datos = copia(Object.fromEntries(CAMPOS_PAGO.map((c) => [c, instructivo.value[c]])));
  const factura = documentoInstructivo(["facturaCommercial", "proforma"]);
  const comprobante = documentoInstructivo(["soporteTransferenciaInternacional"]);
  if (!datos.facturaPagoDoc && factura) datos.facturaPagoDoc = { ...copia(factura), key: "facturaPago", label: "FACTURA COMERCIAL / PROFORMA" };
  if (!datos.comprobantePagoDoc && comprobante) {
    datos.comprobantePagoDoc = { ...copia(comprobante), key: "comprobantePago", label: "COMPROBANTE DE TRANSFERENCIA" };
  }
  return datos;
}
function prellenarPago(id: number) {
  const datos = pagoDelInstructivo(id);
  if (!datos.metodoPagoCodigo && codigoMetodoAntiguo()) {
    datos.metodoPagoCodigo = codigoMetodoAntiguo();
    datos.metodoPagoNombre = nombresMetodo[codigoMetodoAntiguo()] ?? "";
  }
  // lo único que no viene: el monto a transferir de este pago
  datos.monto = "";
  datos.montoCNY = "";
  datos.montoUSD = "";
  datos.tipoDocumentoPago = TIPO_DOCUMENTO_FIJO;
  if (!datos.monedaPago) datos.monedaPago = "USD";
  if (!datos.facturaPagoDoc) datos.facturaPagoDoc = { key: "facturaPago", label: "FACTURA COMERCIAL / PROFORMA", flag: false, file: null, editable: false };
  if (!datos.comprobantePagoDoc) {
    datos.comprobantePagoDoc = { key: "comprobantePago", label: "COMPROBANTE DE TRANSFERENCIA", flag: false, file: null, editable: false };
  }
  pago.value = datos;
  montoListo.value = false;
  documentosListos.value = false;
  confirmaBancos.value = false;
}

// Cotizaciones sin shippers guardados en el instructivo: el shipper es el de "Datos de la carga" (como en el instructivo).
async function shipperDeDatosCarga(): Promise<Shipper[]> {
  const id = Number(pricingStore.datosPrincipales.id_proveedor) || 0;
  if (!id) return [];
  if (!appStore.itemsProveedorRolShipper?.length) await appStore._getProveedorRolShipper();
  const opcion = (appStore.itemsProveedorRolShipper as unknown as Shipper[]).find((o) => Number(o.id) === id);
  return [{ id, namelong: opcion?.namelong || String(pricingStore.datosPrincipales.proveedor || "") || `Proveedor N° ${id}` }];
}
// Instructivos guardados antes del catálogo de métodos: 1 = Alibaba, 2 = Transferencia internacional, 3 = Otros.
const METODO_ANTIGUO: Record<string, string> = {
  1: CODIGO_METODO_PAGO.ALIBABA_TARJETA,
  2: CODIGO_METODO_PAGO.TRANSFERENCIA_INTERNACIONAL,
  3: CODIGO_METODO_PAGO.OTROS,
};
const codigoMetodoAntiguo = () => METODO_ANTIGUO[String(instructivo.value.metodoPagarProveedor ?? "")] ?? "";
// nombre del método para los instructivos antiguos (solo guardaban el número)
let nombresMetodo: Record<string, string> = {};
async function nombrarMetodoPago() {
  if (instructivo.value.metodoPagoCodigo || !codigoMetodoAntiguo() || Object.keys(nombresMetodo).length) return;
  const catalogo = useMetodosPagoProveedor();
  await catalogo.listar();
  nombresMetodo = Object.fromEntries(catalogo.metodos.value.map((m) => [m.codigo, nombreMetodoPago(m)]));
}

async function iniciar() {
  cargando.value = true;
  paso.value = 1;
  pasoMaximo.value = 1;
  borradorFecha.value = null;
  try {
    if (!appStore.itemsCoinsList?.length) void appStore._getCoinsList();
    void bancosStore.loadCatalogosSucursal();
    const { data } = await axios
      .get<{ estadoflag?: boolean; data?: Shipper[] }>(`${import.meta.env.VITE_URL_MAIN}listar_shippers_quote`, {
        params: { id_quote: props.quoteId },
      })
      .catch(() => ({ data: { estadoflag: false, data: [] as Shipper[] } }));
    shippers.value = data.estadoflag ? (data.data ?? []).filter((s) => s.id) : [];
    if (!shippers.value.length) shippers.value = await shipperDeDatosCarga();
    await nombrarMetodoPago();
    if (cargarBorrador()) return;
    cliente.value = copia(Object.fromEntries(CAMPOS_CLIENTE.map((c) => [c, instructivo.value[c] ?? null])));
    if (!cliente.value.monedaRecibido) cliente.value.monedaRecibido = "USD";
    // es un pago nuevo: la fecha en que nos pagó arranca en hoy (se puede cambiar, nunca a futuro)
    cliente.value.fechaPagoCliente = hoy();
    shipperId.value = shippers.value[0]?.id ?? null;
    if (shipperId.value) prellenarPago(shipperId.value);
  } finally {
    cargando.value = false;
  }
}
watch(abierto, (valor) => {
  if (valor) void iniciar();
}, { immediate: true });
watch(shipperId, (id, anterior) => {
  if (id && anterior && id !== anterior) prellenarPago(id);
});

// ---------- Borrador ("Guardar") ----------
function guardarBorrador() {
  try {
    localStorage.setItem(
      claveBorrador.value,
      JSON.stringify({ fecha: moment().format("YYYY-MM-DD HH:mm"), shipperId: shipperId.value, cliente: cliente.value, pago: pago.value }),
    );
    void Swal.fire({ icon: "success", title: "Borrador guardado", text: "Puedes cerrar y continuar luego en este equipo.", timer: 2500 });
  } catch {
    void Swal.fire({ icon: "warning", text: "No se pudo guardar el borrador en este navegador." });
  }
}
function cargarBorrador() {
  try {
    const crudo = localStorage.getItem(claveBorrador.value);
    if (!crudo) return false;
    const b = JSON.parse(crudo) as { fecha: string; shipperId: number; cliente: Datos; pago: Datos };
    if (!shippers.value.some((s) => s.id === b.shipperId)) return false;
    shipperId.value = b.shipperId;
    cliente.value = b.cliente ?? {};
    pago.value = b.pago ?? {};
    borradorFecha.value = b.fecha;
    return true;
  } catch {
    return false;
  }
}
function descartarBorrador() {
  localStorage.removeItem(claveBorrador.value);
  void iniciar();
}

// ---------- Paso 2: el cliente ----------
const clienteYaPago = computed<boolean | null>({
  get: () => (cliente.value.clientePago == null || cliente.value.clientePago === "" ? null : /^s[ií]/i.test(String(cliente.value.clientePago))),
  set: (valor) => {
    cliente.value.clientePago = valor ? "Si" : "No";
  },
});
const monedas = computed(() => [...new Set(["USD", ...(appStore.itemsCoinsList ?? []).map((m) => m.acronym).filter(Boolean)])]);
const comprobantes = computed<ArchivoComprobante[]>({
  get: () => {
    const d = cliente.value;
    if (Array.isArray(d.comprobantesPagoCliente)) return d.comprobantesPagoCliente as ArchivoComprobante[];
    return d.comprobantePagoCliente ? [d.comprobantePagoCliente as ArchivoComprobante] : [];
  },
  set: (lista) => {
    cliente.value.comprobantesPagoCliente = lista;
    cliente.value.comprobantePagoCliente = lista[0] ?? null;
  },
});
const monedaRecibido = computed<string>({
  get: () => String(cliente.value.monedaRecibido || "USD"),
  set: (valor) => {
    cliente.value.monedaRecibido = valor;
  },
});
const monedaPago = computed<string>({
  get: () => String(pago.value.monedaPago || "USD"),
  set: (valor) => {
    pago.value.monedaPago = valor;
  },
});
const idMonedaRecibido = computed(
  () => (appStore.itemsCoinsList ?? []).find((m) => m.acronym === cliente.value.monedaRecibido)?.id ?? null,
);
const cuentas = computed(() =>
  bancosStore.cuentasSucursal
    .filter((c) => (idMonedaRecibido.value ? Number(c.id_coins) === Number(idMonedaRecibido.value) : c.symbol === cliente.value.monedaRecibido))
    .sort((a, b) => Number(!!b.esprincipalflag) - Number(!!a.esprincipalflag))
    .map((c) => ({ id: c.id, titulo: [[c.banco, c.banco_nombre].filter(Boolean).join(" - "), c.cuenta?.trim()].filter(Boolean).join(" · ") })),
);
const bancos = computed(() => bancosStore.bancosSucursal.map((b) => ({ id: b.id, titulo: [b.acronym, b.name].filter(Boolean).join(" - ") })));
const fechaCliente = computed<string | null>({
  get: () => (cliente.value.fechaPagoCliente as string | undefined) || null,
  set: (valor) => {
    cliente.value.fechaPagoCliente = valor ?? "";
  },
});
function hoy() {
  return moment().format("YYYY-MM-DD");
}
watch(
  () => [cliente.value.cuentaPagoCliente, cliente.value.bancoPagoCliente, cuentas.value, bancos.value],
  () => {
    const d = cliente.value;
    const cuenta = cuentas.value.find((c) => c.id === d.cuentaPagoCliente);
    const banco = bancos.value.find((b) => b.id === d.bancoPagoCliente);
    if (cuenta || !d.cuentaPagoCliente) d.cuentaPagoClienteTexto = cuenta?.titulo ?? "";
    if (banco || !d.bancoPagoCliente) d.bancoPagoClienteTexto = banco?.titulo ?? "";
  },
);

// ---------- Paso 3: método del instructivo ----------
const codigoMetodo = computed(() => String(pago.value.metodoPagoCodigo ?? ""));
const esPlataforma = computed(() => [...CODIGOS_ALIBABA, ...CODIGOS_MADE_IN_CHINA].includes(codigoMetodo.value));
const nombrePlataforma = computed(() => (CODIGOS_MADE_IN_CHINA.includes(codigoMetodo.value) ? "Made in China" : "Alibaba"));
const esPlataformaTransferencia = computed(() =>
  [CODIGO_METODO_PAGO.ALIBABA_TRANSFERENCIA, CODIGO_METODO_PAGO.MADE_IN_CHINA_TRANSFERENCIA].includes(codigoMetodo.value as "02"));
const esTransferencia = computed(() => codigoMetodo.value === CODIGO_METODO_PAGO.TRANSFERENCIA_INTERNACIONAL);
const esAlipay = computed(() => codigoMetodo.value === CODIGO_METODO_PAGO.ALIPAY);
const esOtros = computed(() => codigoMetodo.value === CODIGO_METODO_PAGO.OTROS);
const pideNroFactura = computed(() => esPlataforma.value || esTransferencia.value || esAlipay.value || esOtros.value);
const nombreMetodo = computed(() => String(pago.value.metodoPagoNombre || "") || "Sin método en el instructivo");
const nombreShipper = computed(() => shippers.value.find((s) => s.id === shipperId.value)?.namelong || "");

interface FilaDocumento {
  campo: string;
  label: string;
  icon: string;
  esDocumento: boolean;
}
const documentos = computed<FilaDocumento[]>(() => [
  ...(esPlataforma.value || esTransferencia.value
    ? [{ campo: "facturaPagoDoc", label: "Factura Comercial / Proforma", icon: "mdi-file-pdf-box", esDocumento: true }]
    : []),
  ...(esOtros.value || esPlataformaTransferencia.value
    ? [{ campo: "comprobantePagoDoc", label: "Comprobante / Datos de Transferencia", icon: "mdi-file-document-outline", esDocumento: true }]
    : []),
  ...(esPlataforma.value ? [{ campo: "contratoAlibaba", label: `Contrato de ${nombrePlataforma.value}`, icon: "mdi-file-sign", esDocumento: false }] : []),
  ...(esTransferencia.value
    ? [{ campo: "capturaDatosBancarios", label: "Captura de Datos Bancarios", icon: "mdi-image-outline", esDocumento: false }]
    : []),
  ...(esAlipay.value ? [{ campo: "qrPagoProveedor", label: "QR de pago", icon: "mdi-qrcode", esDocumento: false }] : []),
]);
function archivoFila(fila: FilaDocumento) {
  const valor = pago.value[fila.campo];
  if (fila.esDocumento) {
    const doc = valor as DocumentoInstructivo | null | undefined;
    return doc?.flag ? archivoDe(doc.file) : null;
  }
  return archivoDe(valor);
}
function cambiarArchivo(fila: FilaDocumento) {
  if (subiendo.value) return;
  campoArchivo = fila.campo;
  inputArchivo.value?.click();
}
async function alElegirArchivo(event: Event) {
  const input = event.target as HTMLInputElement;
  const archivo = input.files?.[0];
  input.value = "";
  const campo = campoArchivo;
  campoArchivo = null;
  if (!archivo || !campo) return;
  if (!(archivo.type === "application/pdf" || archivo.type.startsWith("image/")) || archivo.size > MAX_MB * 1024 * 1024) {
    void Swal.fire({ icon: "warning", title: "Archivo no válido", text: `Sube un PDF o una imagen de hasta ${MAX_MB} MB.` });
    return;
  }
  subiendo.value = campo;
  try {
    const error = await filesStore._uploadFile(archivo);
    if (error || !filesStore.datosPath) {
      void Swal.fire({ icon: "error", text: error || "No pudimos subir el archivo. Intenta de nuevo." });
      return;
    }
    const subido = copia(filesStore.datosPath);
    const actual = pago.value[campo];
    if (campo === "facturaPagoDoc" || campo === "comprobantePagoDoc") {
      pago.value[campo] = { ...(actual as DocumentoInstructivo), file: subido, flag: true };
    } else {
      pago.value[campo] = subido;
    }
    documentosListos.value = false;
  } finally {
    subiendo.value = null;
  }
}

const bancoFilas = computed(() => {
  if (esTransferencia.value) return CAMPOS_BANCO.map((c) => ({ ...c, valor: String(pago.value[c.key] ?? "") }));
  if (esPlataforma.value) {
    return [
      { key: "numeroContratoAlibaba", label: "N.° de contrato", icon: "mdi-pound-box-outline", valor: String(pago.value.numeroContratoAlibaba ?? "") },
    ];
  }
  if (esOtros.value) return [{ key: "metodoPagoOtro", label: "Método de pago", icon: "mdi-cash-multiple", valor: String(pago.value.metodoPagoOtro ?? "") }];
  return [];
});

// Link de pago de Alibaba / Made in China: se puede cambiar (nunca vaciar) y el cambio se replica en el instructivo.
const linkPago = computed<string>({
  get: () => String(pago.value.linkDePagoAlibaba ?? ""),
  set: (valor) => {
    pago.value.linkDePagoAlibaba = valor ?? "";
  },
});
const linkOriginal = ref("");
watch(pago, (d) => {
  linkOriginal.value = String(pagoDelInstructivo(shipperId.value ?? 0).linkDePagoAlibaba ?? d.linkDePagoAlibaba ?? "").trim();
});
const linkCambiado = computed(() => esPlataforma.value && !!linkPago.value.trim() && linkPago.value.trim() !== linkOriginal.value);

// ---------- Validaciones ----------
const vacio = (valor: unknown) => !String(valor ?? "").trim();
const positivo = (valor: unknown) => !vacio(valor) && Number.isFinite(Number(valor)) && Number(valor) > 0;
function faltanCliente() {
  if (clienteYaPago.value === null) return ["¿El cliente ya nos pagó?"];
  if (!clienteYaPago.value) return [];
  const d = cliente.value;
  const hayComprobante = comprobantes.value.length > 0;
  return [
    ...(positivo(d.montoRecibido) ? [] : ["Monto que nos pagó"]),
    ...(d.fechaPagoCliente ? [] : ["Fecha en que nos pagó"]),
    ...(String(d.fechaPagoCliente ?? "") > hoy() ? ["Fecha en que nos pagó (no puede ser posterior a hoy)"] : []),
    ...(hayComprobante && !d.cuentaPagoCliente ? ["Cuenta donde depositó"] : []),
    ...(hayComprobante && !d.bancoPagoCliente ? ["Banco del cliente"] : []),
  ];
}
function faltanMonto() {
  const d = pago.value;
  if (esAlipay.value) {
    return [
      ...(positivo(d.montoCNY) ? [] : ["Monto a transferir (CNY)"]),
      ...(positivo(d.montoUSD) ? [] : ["Equivalente en dólares (USD)"]),
    ];
  }
  return positivo(d.monto) ? [] : ["Monto a transferir (mayor a 0)"];
}
function faltanDocumentos() {
  return [
    ...documentos.value.filter((fila) => !archivoFila(fila)).map((fila) => fila.label),
  ];
}
function avisar(faltantes: string[]) {
  void Swal.fire({
    icon: "warning",
    title: "Faltan datos",
    html: `<ul style="text-align:left;margin:0 auto;display:inline-block">${faltantes.map((f) => `<li>${f}</li>`).join("")}</ul>`,
  });
}

function irA(n: number) {
  if (n <= pasoMaximo.value) paso.value = n;
}
// al cambiar de paso se lleva la sección abierta a la vista (el botón Continuar siempre queda a mano)
watch(paso, () => {
  void nextTick(() => document.querySelector(".np-sec.is-abierta")?.scrollIntoView({ behavior: "smooth", block: "start" }));
});
function continuarShipper() {
  if (!shipperId.value) return avisar(["Shipper"]);
  if (!codigoMetodo.value) {
    return avisar(["El instructivo no tiene método de pago para este proveedor (sección 6.2). Complétalo en el instructivo."]);
  }
  paso.value = 2;
  pasoMaximo.value = Math.max(pasoMaximo.value, 2);
}
function continuarCliente() {
  const faltantes = faltanCliente();
  if (faltantes.length) return avisar(faltantes);
  paso.value = 3;
  pasoMaximo.value = 3;
}
function confirmarMonto() {
  const faltantes = faltanMonto();
  if (faltantes.length) return avisar(faltantes);
  montoListo.value = true;
}
function confirmarDocumentos() {
  const faltantes = faltanDocumentos();
  if (faltantes.length) return avisar(faltantes);
  documentosListos.value = true;
}

function solicitarPago() {
  if (props.guardando) return;
  const faltantes = [
    ...faltanCliente(),
    ...faltanMonto(),
    ...faltanDocumentos(),
    ...(esPlataforma.value && vacio(pago.value.linkDePagoAlibaba) ? [`Link de pago de ${nombrePlataforma.value}`] : []),
    ...(confirmaBancos.value ? [] : ["Confirma que los datos bancarios se mantienen y el monto es correcto"]),
  ];
  if (faltantes.length) {
    if (pasoMaximo.value < 3 || faltanCliente().length) paso.value = faltanCliente().length ? 2 : paso.value;
    return avisar(faltantes);
  }
  montoListo.value = true;
  documentosListos.value = true;
  const datosPago = copia(pago.value);
  datosPago.tipoDocumentoPago = TIPO_DOCUMENTO_FIJO;
  if (esPlataforma.value) datosPago.linkDePagoAlibaba = String(datosPago.linkDePagoAlibaba ?? "").trim();
  if (esAlipay.value) {
    datosPago.monto = Number(datosPago.montoUSD);
    datosPago.monedaPago = "USD";
  } else {
    datosPago.monto = Number(datosPago.monto);
  }
  const datos: Datos = {
    shippers: [shipperId.value],
    pagosProveedores: [{ id: shipperId.value, nombre: nombreShipper.value, completo: true, datos: datosPago }],
  };
  for (const campo of CAMPOS_CLIENTE) datos[campo] = cliente.value[campo] ?? null;
  emit("registrar", datos);
}
// el padre avisa cuando se registró: se borra el borrador
function registrado() {
  localStorage.removeItem(claveBorrador.value);
}
defineExpose({ registrado });

const pasos = [
  { n: 1, titulo: "Shipper" },
  { n: 2, titulo: "Datos del pago" },
  { n: 3, titulo: "Confirmación" },
];
</script>

<template>
  <v-dialog
    v-model="abierto"
    :fullscreen="smAndDown"
    max-width="900"
    persistent
    scrollable
  >
    <v-card class="np">
      <div class="np__head">
        <span class="np__head-icon"><v-icon size="28">mdi-credit-card-outline</v-icon></span>
        <span class="np__head-sep" />
        <span class="np__head-title">Ingresar Nuevo Pago</span>
        <v-spacer />
        <v-btn
          icon="mdi-close"
          variant="tonal"
          size="small"
          aria-label="Cerrar"
          :disabled="guardando"
          @click="abierto = false"
        />
      </div>
      <div class="np__pasos">
        <template
          v-for="(p, i) in pasos"
          :key="p.n"
        >
          <button
            type="button"
            class="np-paso"
            :class="{ 'is-activo': paso === p.n, 'is-listo': p.n < pasoMaximo || (p.n === 3 && confirmaBancos) }"
            :disabled="p.n > pasoMaximo"
            @click="irA(p.n)"
          >
            <span class="np-paso__num">
              <v-icon
                v-if="p.n < pasoMaximo && paso !== p.n"
                size="18"
              >mdi-check</v-icon>
              <template v-else>{{ p.n }}</template>
            </span>
            {{ p.titulo }}
          </button>
          <span
            v-if="i < pasos.length - 1"
            class="np-paso__linea"
            :class="{ 'is-listo': p.n < pasoMaximo }"
          />
        </template>
      </div>

      <v-card-text class="np__body">
        <div
          v-if="cargando"
          class="np__cargando"
        >
          <v-progress-circular
            indeterminate
            color="primary"
            size="28"
          />
          Cargando los datos del instructivo…
        </div>
        <template v-else>
          <div
            v-if="borradorFecha"
            class="np-aviso"
          >
            <v-icon size="18">
              mdi-content-save-outline
            </v-icon>
            Retomaste el borrador guardado el {{ shortDate(borradorFecha.slice(0, 10)) }} {{ borradorFecha.slice(11) }}.
            <v-btn
              variant="text"
              size="small"
              class="np__accion"
              @click="descartarBorrador"
            >
              Empezar de nuevo
            </v-btn>
          </div>

          <!-- 1 SHIPPER -->
          <section
            class="np-sec"
            :class="{ 'is-abierta': paso === 1 }"
          >
            <!-- ya elegido: una línea con el shipper (clic para cambiarlo) -->
            <button
              v-if="paso !== 1"
              type="button"
              class="np-sec__head np-sec__head--btn"
              title="Cambiar el shipper"
              @click="irA(1)"
            >
              <span class="np-sec__num np-sec__num--ok"><v-icon size="20">mdi-check</v-icon></span>
              <span class="np-sec__icon"><v-icon size="26">mdi-ferry</v-icon></span>
              <span class="np-sec__main">
                <span class="np-sec__sub">Shipper</span>
                <span class="np-sec__titulo np-sec__titulo--valor">{{ nombreShipper || "—" }}</span>
              </span>
              <span class="np-sec__cambiar"><v-icon size="18">mdi-pencil-outline</v-icon> Cambiar</span>
            </button>
            <div
              v-else
              class="np-sec__head"
            >
              <span class="np-sec__num">1</span>
              <span class="np-sec__icon"><v-icon size="26">mdi-ferry</v-icon></span>
              <div class="np-sec__main">
                <div class="np-sec__titulo">
                  Selecciona el Shipper
                </div>
                <v-autocomplete
                  v-model="shipperId"
                  @update:model-value="pedirDatosProveedor"
                  :items="shippers"
                  item-title="namelong"
                  item-value="id"
                  placeholder="Busca el shipper"
                  variant="outlined"
                  density="compact"
                  hide-details
                  no-data-text="La cotización no tiene shippers"
                  class="np-sec__select"
                />
              </div>
              <v-btn
                color="primary"
                variant="flat"
                append-icon="mdi-arrow-right"
                class="np__accion"
                @click="continuarShipper"
              >
                Continuar
              </v-btn>
            </div>
          </section>

          <!-- 2 DATOS DEL PAGO -->
          <section
            class="np-sec"
            :class="{ 'is-abierta': paso === 2, 'is-bloqueada': pasoMaximo < 2 }"
          >
            <button
              type="button"
              class="np-sec__head np-sec__head--btn"
              :disabled="pasoMaximo < 2"
              @click="irA(2)"
            >
              <span class="np-sec__num">2</span>
              <span class="np-sec__icon"><v-icon size="26">mdi-database-outline</v-icon></span>
              <span class="np-sec__titulo">Datos del Pago</span>
              <v-spacer />
              <v-icon v-if="pasoMaximo < 2">
                mdi-lock-outline
              </v-icon>
              <span
                v-else-if="paso !== 2"
                class="np-sec__resumen"
              >¿El cliente ya nos pagó? {{ clienteYaPago ? `Sí · ${cliente.monedaRecibido} ${cliente.montoRecibido}` : clienteYaPago === false ? "No" : "—" }}</span>
            </button>
            <div
              v-if="paso === 2"
              class="np-sec__body"
            >
              <div class="np-campo">
                <span class="np-campo__icon"><v-icon>mdi-cash-check</v-icon></span>
                <label class="np-campo__label">¿El cliente ya nos pagó?</label>
                <v-radio-group
                  v-model="clienteYaPago"
                  inline
                  hide-details
                  density="compact"
                  class="np-campo__input"
                >
                  <v-radio
                    label="Sí"
                    :value="true"
                  />
                  <v-radio
                    label="No"
                    :value="false"
                  />
                </v-radio-group>
              </div>
              <template v-if="clienteYaPago">
                <div class="np-campo">
                  <span class="np-campo__icon"><v-icon>mdi-database-outline</v-icon></span>
                  <label class="np-campo__label">Monto que nos pagó</label>
                  <div class="np-campo__input np-money">
                    <v-select
                      v-model="monedaRecibido"
                      :items="monedas"
                      variant="outlined"
                      density="compact"
                      hide-details
                      class="np-money__coin"
                    />
                    <v-text-field
                      v-model="cliente.montoRecibido"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Ej. 2,000.00"
                      variant="outlined"
                      density="compact"
                      hide-details
                    />
                  </div>
                </div>
                <div class="np-campo np-campo--top">
                  <span class="np-campo__icon"><v-icon>mdi-file-document-outline</v-icon></span>
                  <label class="np-campo__label">Soporte de pago del cliente</label>
                  <div class="np-campo__input">
                    <ComprobantePagoCliente v-model="comprobantes" />
                  </div>
                </div>
                <div class="np-campo">
                  <span class="np-campo__icon"><v-icon>mdi-bank-outline</v-icon></span>
                  <label class="np-campo__label">Cuenta donde depositó <span
                    v-if="comprobantes.length"
                    class="np-req"
                  >*</span></label>
                  <v-autocomplete
                    v-model="cliente.cuentaPagoCliente"
                    :items="cuentas"
                    item-title="titulo"
                    item-value="id"
                    placeholder="Seleccionar banco y cuenta"
                    variant="outlined"
                    density="compact"
                    hide-details
                    :no-data-text="`No hay cuentas de la empresa en ${cliente.monedaRecibido}`"
                    class="np-campo__input"
                  />
                </div>
                <div class="np-campo">
                  <span class="np-campo__icon"><v-icon>mdi-bank-transfer-out</v-icon></span>
                  <label class="np-campo__label">Banco del cliente <span
                    v-if="comprobantes.length"
                    class="np-req"
                  >*</span></label>
                  <v-autocomplete
                    v-model="cliente.bancoPagoCliente"
                    :items="bancos"
                    item-title="titulo"
                    item-value="id"
                    placeholder="Desde donde envió el pago"
                    variant="outlined"
                    density="compact"
                    hide-details
                    no-data-text="No hay bancos registrados"
                    class="np-campo__input"
                  />
                </div>
                <div class="np-campo">
                  <span class="np-campo__icon"><v-icon>mdi-calendar-month-outline</v-icon></span>
                  <label class="np-campo__label">Fecha en que nos pagó</label>
                  <div class="np-campo__input">
                    <FormatFecha
                      v-model="fechaCliente"
                      label=""
                      :max="hoy()"
                      :error-messages="(fechaCliente ?? '') > hoy() ? 'No puede ser posterior a hoy' : ''"
                      prepend-inner-icon="mdi-calendar-month-outline"
                      density="compact"
                      :outlined="true"
                      hide-details="auto"
                    />
                  </div>
                </div>
              </template>
              <div class="np-sec__pie">
                <v-btn
                  color="primary"
                  variant="flat"
                  append-icon="mdi-arrow-right"
                  class="np__accion"
                  @click="continuarCliente"
                >
                  Continuar
                </v-btn>
              </div>
            </div>
          </section>

          <!-- 3 CONFIRMACIÓN -->
          <section
            class="np-sec"
            :class="{ 'is-abierta': paso === 3, 'is-bloqueada': pasoMaximo < 3 }"
          >
            <button
              type="button"
              class="np-sec__head np-sec__head--btn"
              :disabled="pasoMaximo < 3"
              @click="irA(3)"
            >
              <span class="np-sec__num">3</span>
              <span class="np-sec__icon"><v-icon size="26">mdi-file-check-outline</v-icon></span>
              <span class="np-sec__main">
                <span class="np-sec__titulo">Confirmación de Datos</span>
                <span
                  v-if="paso === 3"
                  class="np-sec__sub"
                >Verifica el monto, los documentos y los datos bancarios antes de solicitar el pago.</span>
              </span>
              <v-spacer />
              <v-icon v-if="pasoMaximo < 3">
                mdi-lock-outline
              </v-icon>
            </button>
            <div
              v-if="paso === 3"
              class="np-sec__body"
            >
              <div class="np-metodo">
                <v-icon size="18">
                  mdi-information-outline
                </v-icon>
                Pago a <b>{{ nombreShipper }}</b> · Método del instructivo: <b>{{ nombreMetodo }}</b>
              </div>

              <!-- 3.1 -->
              <div
                class="np-sub"
                :class="{ 'is-listo': montoListo }"
              >
                <div class="np-sub__head">
                  <span class="np-sub__num">3.1</span> Monto a Transferir
                  <v-icon
                    v-if="montoListo"
                    color="success"
                    size="20"
                  >
                    mdi-check-circle
                  </v-icon>
                </div>
                <div class="np-sub__body np-sub__body--fila">
                  <template v-if="esAlipay">
                    <label class="np-campo__label">Monto a transferir (CNY) <span class="np-req">*</span></label>
                    <v-text-field
                      v-model="pago.montoCNY"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Ej. 7,000.00"
                      variant="outlined"
                      density="compact"
                      hide-details
                      class="np-monto"
                      @update:model-value="montoListo = false"
                    />
                    <label class="np-campo__label">Equivalente (USD) <span class="np-req">*</span></label>
                    <v-text-field
                      v-model="pago.montoUSD"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Ej. 1,000.00"
                      variant="outlined"
                      density="compact"
                      hide-details
                      class="np-monto"
                      @update:model-value="montoListo = false"
                    />
                  </template>
                  <template v-else>
                    <label class="np-campo__label">Monto a transferir <span class="np-req">*</span></label>
                    <v-text-field
                      v-model="pago.monto"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Ej. 1,000.00"
                      variant="outlined"
                      density="compact"
                      hide-details
                      autofocus
                      class="np-monto"
                      @update:model-value="montoListo = false"
                    />
                    <v-select
                      v-model="monedaPago"
                      :items="monedas"
                      variant="outlined"
                      density="compact"
                      hide-details
                      class="np-money__coin"
                    />
                  </template>
                  <v-spacer />
                  <v-btn
                    color="primary"
                    variant="flat"
                    append-icon="mdi-arrow-right"
                    class="np__accion"
                    @click="confirmarMonto"
                  >
                    Continuar
                  </v-btn>
                </div>
              </div>

              <!-- 3.2 -->
              <div
                class="np-sub"
                :class="{ 'is-listo': documentosListos }"
              >
                <div class="np-sub__head">
                  <span class="np-sub__num">3.2</span> Confirmar Documentos
                  <v-icon
                    v-if="documentosListos"
                    color="success"
                    size="20"
                  >
                    mdi-check-circle
                  </v-icon>
                </div>
                <div class="np-sub__body">
                  <div class="np-dato">
                    <span class="np-dato__icon"><v-icon size="20">mdi-file-document-outline</v-icon></span>
                    <span class="np-dato__label">Tipo de documento</span>
                    <v-select
                      :model-value="TIPO_DOCUMENTO_FIJO"
                      :items="TIPOS_DOCUMENTO"
                      variant="outlined"
                      density="compact"
                      hide-details
                      readonly
                      menu-icon=""
                      prepend-inner-icon="mdi-lock-outline"
                      class="np-dato__valor"
                    />
                    <span class="np-dato__accion" />
                  </div>
                  <div
                    v-if="pideNroFactura"
                    class="np-dato"
                  >
                    <span class="np-dato__icon"><v-icon size="20">mdi-pound</v-icon></span>
                    <span class="np-dato__label">N.° de Factura Comercial</span>
                    <v-text-field
                      v-model="pago.nroFactura"
                      placeholder="Ej. MA26111102"
                      variant="outlined"
                      density="compact"
                      hide-details
                      maxlength="60"
                      class="np-dato__valor"
                    />
                    <span class="np-dato__accion" />
                  </div>
                  <div
                    v-for="fila in documentos"
                    :key="fila.campo"
                    class="np-dato"
                  >
                    <span class="np-dato__icon"><v-icon size="20">{{ fila.icon }}</v-icon></span>
                    <span class="np-dato__label">{{ fila.label }} <span class="np-req">*</span></span>
                    <span
                      class="np-dato__valor np-dato__archivo"
                      :class="{ 'is-vacio': !archivoFila(fila) }"
                    >{{ archivoFila(fila)?.name || "Sin archivo: súbelo" }}</span>
                    <span class="np-dato__accion">
                      <v-btn
                        v-if="archivoFila(fila)"
                        variant="tonal"
                        color="primary"
                        size="small"
                        prepend-icon="mdi-eye-outline"
                        class="np__accion"
                        @click="abrirArchivo(archivoFila(fila)!.ruta, archivoFila(fila)!.name)"
                      >
                        Ver archivo
                      </v-btn>
                      <v-btn
                        variant="text"
                        color="primary"
                        size="small"
                        :prepend-icon="archivoFila(fila) ? 'mdi-swap-horizontal' : 'mdi-cloud-upload-outline'"
                        class="np__accion"
                        :loading="subiendo === fila.campo"
                        @click="cambiarArchivo(fila)"
                      >
                        {{ archivoFila(fila) ? "Cambiar" : "Subir" }}
                      </v-btn>
                    </span>
                  </div>
                  <div class="np-sub__pie">
                    <v-btn
                      color="primary"
                      variant="flat"
                      append-icon="mdi-arrow-right"
                      class="np__accion"
                      @click="confirmarDocumentos"
                    >
                      Confirmar Documentos
                    </v-btn>
                  </div>
                </div>
              </div>

              <!-- 3.3 -->
              <div
                class="np-sub"
                :class="{ 'is-listo': confirmaBancos }"
              >
                <div class="np-sub__head">
                  <span class="np-sub__num">3.3</span> Confirmar Datos Bancarios del Proveedor
                </div>
                <div class="np-sub__body">
                  <template v-if="esPlataforma">
                    <div class="np-dato">
                      <span class="np-dato__icon"><v-icon size="20">mdi-link-variant</v-icon></span>
                      <span class="np-dato__label">Link de pago de {{ nombrePlataforma }} <span class="np-req">*</span></span>
                      <v-text-field
                        v-model="linkPago"
                        class="np-dato__valor"
                        placeholder="https:// ..."
                        variant="outlined"
                        density="compact"
                        hide-details="auto"
                        :rules="[(v: string) => !!String(v ?? '').trim() || `Pega el link de pago de ${nombrePlataforma}`]"
                      />
                    </div>
                    <v-alert
                      v-if="linkCambiado"
                      type="info"
                      variant="tonal"
                      density="compact"
                      class="mb-2"
                    >
                      El nuevo link de pago también se guardará en el instructivo, en el lugar del anterior.
                    </v-alert>
                  </template>
                  <div
                    v-for="fila in bancoFilas"
                    :key="fila.key"
                    class="np-dato np-dato--lectura"
                  >
                    <span class="np-dato__icon"><v-icon size="20">{{ fila.icon }}</v-icon></span>
                    <span class="np-dato__label">{{ fila.label }}</span>
                    <span class="np-dato__valor np-dato__texto">{{ fila.valor || "—" }}</span>
                  </div>
                  <div
                    v-if="!bancoFilas.length"
                    class="np-metodo"
                  >
                    El método «{{ nombreMetodo }}» no tiene datos bancarios que confirmar.
                  </div>
                  <v-checkbox
                    v-model="confirmaBancos"
                    color="primary"
                    hide-details
                    density="compact"
                    class="np-confirma"
                  >
                    <template #label>
                      Confirmo que los datos bancarios se mantienen y el monto es correcto. <span class="np-req">&nbsp;*</span>
                    </template>
                  </v-checkbox>
                  <div class="np-sub__pie">
                    <v-btn
                      color="primary"
                      variant="flat"
                      append-icon="mdi-arrow-right"
                      class="np__accion"
                      :loading="guardando"
                      @click="solicitarPago"
                    >
                      Confirmar y Solicitar Pago
                    </v-btn>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </template>
      </v-card-text>

      <div class="np__pie">
        <v-btn
          variant="outlined"
          prepend-icon="mdi-close"
          class="np__accion"
          :disabled="guardando"
          @click="abierto = false"
        >
          Cancelar
        </v-btn>
        <v-btn
          variant="tonal"
          color="primary"
          prepend-icon="mdi-content-save-outline"
          class="np__accion"
          :disabled="cargando || guardando"
          @click="guardarBorrador"
        >
          Guardar
        </v-btn>
        <v-btn
          color="primary"
          variant="flat"
          prepend-icon="mdi-send-outline"
          class="np__accion np__accion--principal"
          :loading="guardando"
          :disabled="cargando || pasoMaximo < 3"
          @click="solicitarPago"
        >
          Guardar y Enviar a Administración
        </v-btn>
      </div>
      <input
        ref="inputArchivo"
        type="file"
        accept=".pdf,image/*"
        hidden
        @change="alElegirArchivo"
      >
    </v-card>
  </v-dialog>
</template>

<style scoped>
.np {
  border-radius: 18px !important;
  background: #f7f9fd !important;
}
.np__head {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  background: linear-gradient(90deg, #e3eeff, #f4f8ff);
}
.np__head-icon {
  display: inline-flex;
  color: #1a4fb4;
}
.np__head-sep {
  width: 2px;
  height: 30px;
  background: #b9cbe8;
}
.np__head-title {
  font-size: 24px;
  font-weight: 800;
  color: #12306b;
}
.np__accion {
  text-transform: none;
  letter-spacing: 0;
  font-weight: 600;
}
.np__pasos {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 18px;
  background: #ffffff;
  border-bottom: 1px solid #e3e8f0;
}
.np-paso {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 700;
  color: #5b6577;
  white-space: nowrap;
}
.np-paso:disabled {
  cursor: default;
}
.np-paso__num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: 2px solid #c9d3e3;
  border-radius: 50%;
}
.np-paso.is-activo {
  color: #1f73e8;
}
.np-paso.is-activo .np-paso__num {
  color: #ffffff;
  background: #1f73e8;
  border-color: #1f73e8;
}
.np-paso.is-listo:not(.is-activo) .np-paso__num {
  color: #ffffff;
  background: #2e9b4f;
  border-color: #2e9b4f;
}
.np-paso__linea {
  flex: 1;
  min-width: 20px;
  height: 3px;
  background: #d6dde9;
  border-radius: 3px;
}
.np-paso__linea.is-listo {
  background: #1f73e8;
}
.np__body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px !important;
}
.np__cargando {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 40px 0;
  color: #5b6577;
}
.np-aviso {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 6px 12px;
  font-size: 13px;
  color: #12306b;
  background: #e3eeff;
  border-radius: 10px;
}
.np-sec {
  flex-shrink: 0;
  overflow: hidden;
  background: #ffffff;
  border: 1px solid #dbe5f5;
  border-radius: 14px;
}
.np-sec.is-abierta {
  border-color: #7fa9ea;
  box-shadow: 0 4px 14px rgba(31, 115, 232, 0.1);
}
.np-sec.is-bloqueada {
  opacity: 0.7;
}
.np-sec__head {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  text-align: left;
  background: #eef4ff;
}
.np-sec.is-bloqueada .np-sec__head {
  background: #f0f2f6;
}
.np-sec__head--btn:disabled {
  cursor: default;
}
.np-sec__num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 34px;
  height: 34px;
  font-weight: 800;
  color: #ffffff;
  background: #1f73e8;
  border-radius: 8px;
}
.np-sec.is-bloqueada .np-sec__num {
  background: #9aa4b5;
}
.np-sec__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 44px;
  height: 44px;
  color: #1a4fb4;
  background: #ffffff;
  border-radius: 10px;
}
.np-sec__main {
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: 4px;
  min-width: 0;
}
.np-sec__titulo {
  font-size: 17px;
  font-weight: 800;
  color: #12306b;
}
.np-sec__sub {
  font-size: 13px;
  color: #3b4559;
}
.np-sec__num--ok {
  background: #2e9b4f !important;
}
.np-sec__titulo--valor {
  overflow-wrap: anywhere;
}
.np-sec__cambiar {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  font-weight: 700;
  color: #1f73e8;
  white-space: nowrap;
}
.np-sec__select {
  max-width: 520px;
  background: #ffffff;
}
.np-sec__resumen {
  font-size: 13px;
  color: #3b4559;
}
.np-sec__body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px 16px;
}
.np-sec__pie,
.np-sub__pie {
  display: flex;
  justify-content: flex-end;
  margin-top: 4px;
}
.np-campo {
  display: grid;
  grid-template-columns: 40px 210px minmax(0, 1fr);
  align-items: center;
  gap: 10px;
}
.np-campo--top {
  align-items: start;
}
.np-campo__icon,
.np-dato__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  color: #1a4fb4;
  background: #eef4ff;
  border-radius: 9px;
}
.np-campo__label {
  font-size: 14px;
  font-weight: 700;
  color: #1f2a44;
}
.np-campo__input {
  min-width: 0;
}
.np-money {
  display: flex;
  gap: 8px;
}
.np-money__coin {
  flex: 0 0 110px;
  max-width: 110px;
}
.np-req {
  color: #d32f2f;
}
.np-metodo {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 12px;
  font-size: 13px;
  color: #12306b;
  background: #f4f8ff;
  border-radius: 10px;
}
.np-sub {
  flex-shrink: 0;
  overflow: hidden;
  border: 1px solid #dbe5f5;
  border-radius: 12px;
}
.np-sub.is-listo {
  border-color: #9fd3ae;
}
.np-sub__head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  font-weight: 800;
  color: #12306b;
  background: #eef4ff;
}
.np-sub__num {
  padding: 2px 10px;
  font-size: 13px;
  color: #ffffff;
  background: #1f4fa8;
  border-radius: 6px;
}
.np-sub__body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
}
.np-sub__body--fila {
  flex-direction: row;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.np-monto {
  flex: 0 1 200px;
  min-width: 150px;
}
.np-dato {
  display: grid;
  grid-template-columns: 36px 230px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
}
.np-dato--lectura {
  grid-template-columns: 36px 230px minmax(0, 1fr);
}
.np-dato__label {
  font-size: 13px;
  font-weight: 700;
  color: #1f2a44;
}
.np-dato__valor {
  min-width: 0;
}
.np-dato__archivo,
.np-dato__texto {
  padding: 7px 10px;
  font-size: 13px;
  overflow-wrap: anywhere;
  color: #1f2a44;
  background: #f4f6fa;
  border: 1px solid #dfe5ee;
  border-radius: 8px;
}
.np-dato__archivo.is-vacio {
  color: #b3261e;
  background: #fdf1f0;
  border-color: #f3c7c3;
}
.np-dato__accion {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
}
.np-confirma {
  padding: 4px 8px;
  background: #f4f8ff;
  border-radius: 10px;
}
.np__pie {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 16px;
  background: #ffffff;
  border-top: 1px solid #e3e8f0;
}
.np__pie > :last-child {
  margin-left: auto;
}
@media (max-width: 760px) {
  .np__head-title {
    font-size: 19px;
  }
  .np__pasos {
    overflow-x: auto;
  }
  .np-campo,
  .np-dato,
  .np-dato--lectura {
    grid-template-columns: 36px minmax(0, 1fr);
  }
  .np-campo__input,
  .np-dato__valor,
  .np-dato__accion {
    grid-column: 1 / -1;
  }
  .np-sec__head {
    flex-wrap: wrap;
  }
  .np__pie > * {
    flex: 1 1 100%;
    margin-left: 0 !important;
  }
}
</style>
