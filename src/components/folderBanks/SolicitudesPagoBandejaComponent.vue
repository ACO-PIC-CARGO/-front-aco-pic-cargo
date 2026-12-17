<script setup lang="ts">
import { abrirArchivo } from "@/composables/useVisorArchivo";
import { shortDate } from "@/utils/dates";
import { editadoEnBancos, operacionBanco, tieneVariosExpedientes, usuarioCorto } from "@/utils/solicitudVista";
import ExpedienteVarios from "@/components/folderRequests/ExpedienteVarios.vue";
import SoporteHoras from "@/components/folderBilling/SoporteHoras.vue";
import { imprimirGerencia } from "@/utils/imprimirGerencia";
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useDisplay } from "vuetify";
import axios from "@/api/http";
import Swal from "sweetalert2";
import { usePermissions } from "@/composables/usePermissions";
import { useDebouncedSearch } from "@/composables/useDebouncedSearch";
import { tienePerfilRevision, useRevisionSolicitudPago } from "@/composables/useRevisionSolicitudPago";
import type { AreaRevision } from "@/composables/useRevisionSolicitudPago";
import SoportePagoDialog from "@/components/folderBilling/SoportePagoDialog.vue";
import SolicitudPagoVerDialog from "@/components/folderBilling/SolicitudPagoVerDialog.vue";
import PagoProveedorInstructivoDialog from "@/components/folderBilling/PagoProveedorInstructivoDialog.vue";
import { archivosInstructivoPorSolicitud, usePagoProveedorInstructivo } from "@/composables/usePagoProveedorInstructivo";
import SolicitudesPagoMovil from "@/components/folderBilling/SolicitudesPagoMovil.vue";
import RechazarSolicitudDialog from "@/components/folderBilling/RechazarSolicitudDialog.vue";
import { useRechazoSolicitud, verMotivoRechazo } from "@/composables/useRechazoSolicitud";
import ClientePagoChip from "@/components/folderBilling/ClientePagoChip.vue";
import SolicitudPagoEditarDialog from "@/components/folderBilling/SolicitudPagoEditarDialog.vue";
import {
  tieneAprobacionesSolicitud,
  tieneSalidaBancosSolicitud,
  useAccionesSolicitudPago,
} from "@/composables/useAccionesSolicitudPago";
import type { SolicitudPagoAccion } from "@/composables/useAccionesSolicitudPago";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import ProveedorNotaPagoBoton from "@/components/comun/ProveedorNotaPagoBoton.vue";
import { useNotasPagoProveedor } from "@/composables/useNotasPagoProveedor";
import { CONNECTION_ERROR_MESSAGE, hasFailed, notifySuccess, request } from "@/utils/request";
import { descargarArchivo } from "@/utils/descargarArchivo";
import { nroFacturaSolicitud, tipoPagoSolicitud } from "@/utils/solicitudPagoOrigen";
import type {
  FacturaProveedorCargada,
  EstadoBandejaSolicitudPago,
  FiltrosBandejaSolicitudPago,
  OpcionFiltroSolicitudPago,
  SolicitudPagoBandeja,
  TabBandejaSolicitudPago,
} from "@/types/billingEntries";

// Una pestaña de Bancos > Solicitudes de Pago: listado paginado en el servidor.
// Tiene las mismas acciones que Pagos Pendientes de Control de Gastos.
const props = defineProps<{
  tab: TabBandejaSolicitudPago;
  opciones: OpcionFiltroSolicitudPago[];
}>();
const emit = defineEmits<{ total: [valor: number]; actualizado: [] }>();

const URL_MAIN = import.meta.env.VITE_URL_MAIN;
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const ESTADOS: { codigo: EstadoBandejaSolicitudPago; titulo: string; tabs: TabBandejaSolicitudPago[] }[] = [
  { codigo: "PENADM", titulo: "Pendiente por Administración", tabs: ["PEN", "HIS"] },
  { codigo: "PENGER", titulo: "Pendiente por Gerencia", tabs: ["PEN", "HIS"] },
  { codigo: "LISTO", titulo: "Listo para transferir", tabs: ["PEN", "HIS"] },
  { codigo: "PAGADO", titulo: "Pagado", tabs: ["PPG", "HIS", "PAG"] },
  { codigo: "RECHAZADA", titulo: "Rechazada", tabs: ["HIS"] },
  { codigo: "ELIMINADA", titulo: "Eliminada", tabs: ["HIS"] },
];
const ICONO_ESTADO: Record<EstadoBandejaSolicitudPago, string> = {
  PENADM: "mdi-account-outline",
  PENGER: "mdi-clock-outline",
  LISTO: "mdi-send-outline",
  PAGADO: "mdi-cash-check",
  RECHAZADA: "mdi-close-circle-outline",
  ELIMINADA: "mdi-delete-outline",
};

const { can } = usePermissions();
const router = useRouter();
const puedeModificar = computed(() => can("solicitudesPagoBancos", "MODIFICAR"));
const puedeTransferir = computed(() => can("registroPayForProveedor", "NUEVO"));
// móvil: tarjetas por estado (sin Excel, buscador ni Limpiar)
const { smAndDown, width: anchoPantalla } = useDisplay();
const procesando = ref<number | null>(null);

// ver solicitud (ojito)
const dialogVer = ref(false);
const idSolicitudVer = ref<number | null>(null);
function verSolicitud(s: SolicitudPagoBandeja) {
  idSolicitudVer.value = s.id;
  dialogVer.value = true;
}

// Detalle del pago al proveedor del instructivo de Pricing (6.3) del expediente / proveedor / correlativo
const { pagos: pagosInstructivo, cargando: cargandoPagoInstructivo, listar: listarPagosInstructivo } = usePagoProveedorInstructivo();
const dialogPagoInstructivo = ref(false);
// soloDatos: "Captura de los datos bancarios" (solo esa sección del pago al proveedor)
const soloDatosBancarios = ref(false);
function verPagoInstructivo(s: Pick<SolicitudPagoBandeja, "id_master" | "id_proveedor" | "id_correlativo">, soloDatos = false) {
  soloDatosBancarios.value = soloDatos;
  pagosInstructivo.value = [];
  dialogPagoInstructivo.value = true;
  void listarPagosInstructivo({ id_master: s.id_master, id_proveedor: s.id_proveedor, id_correlativo: s.id_correlativo });
}

// Acciones de la solicitud: editar / eliminar (con aprobaciones piden clave de administrador;
// con salida en Bancos avisan que primero se elimine ese movimiento) y ver
const {
  dialogEditar: dialogEditarSolicitud,
  solicitudEditar,
  adminEditar,
  eliminando: eliminandoSolicitud,
  editar: editarSolicitud,
  eliminar: eliminarSolicitud,
  eliminandoSoporte,
  eliminarSoporte,
} = useAccionesSolicitudPago(() => emit("actualizado"));
const puedeEditarSolicitud = computed(() => can("listControlGastos", "NUEVO") || can("solicitudesPagoBancos", "MODIFICAR"));
const puedeEliminarSolicitud = computed(() => can("listControlGastos", "ELIMINAR") || can("solicitudesPagoBancos", "MODIFICAR"));
// soporte de pago: se elimina solo con la clave del Super administrador y sin salida en Bancos
const puedeEliminarSoporte = (s: SolicitudPagoBandeja) =>
  puedeEliminarSolicitud.value && !!s.pagadoflag && !s.id_pagoegreso && s.codigo_estado !== "ELIMINADA";
const anuladaSolicitud = (s: SolicitudPagoAccion & { fecha_anulado?: string | null; usuario_anulado?: string | null }) => !!(s.fecha_anulado || s.usuario_anulado);
function tituloAccion(s: SolicitudPagoAccion, accion: "Editar" | "Eliminar") {
  if (tieneSalidaBancosSolicitud(s)) return "Ya está pagada en Bancos: elimine primero el movimiento";
  return `${accion} solicitud de pago${tieneAprobacionesSolicitud(s) ? " (requiere clave de administrador)" : ""}`;
}

// anexos (facturas / proformas del proveedor)
const dialogAnexos = ref(false);
const anexos = ref<FacturaProveedorCargada[]>([]);
const anexoProveedor = ref("");
const cargandoAnexos = ref(false);
// "Ver anexo" no se usa por ahora (el botón está comentado en la plantilla)
// async function verAnexo(s: SolicitudPagoBandeja) {
//   anexoProveedor.value = proveedor(s);
//   anexos.value = [];
//   cargandoAnexos.value = true;
//   dialogAnexos.value = true;
//   const response = await request<FacturaProveedorCargada>({
//     method: "get",
//     url: URL_MAIN + "list_invoice_path",
//     params: { id_master: s.id_master, id_proveedor: s.id_proveedor, id_correlativo: s.id_correlativo },
//   });
//   cargandoAnexos.value = false;
//   anexos.value = response.estadoflag ? response.data.filter((a) => !!a.path) : [];
// }
function nombreAnexo(a: FacturaProveedorCargada) {
  const tipo = a.type_pago == 1 ? "Factura" : a.type_pago == 2 ? "Proforma" : "Otro";
  return `${tipo}${a.number ? " - " + a.number : ""}`;
}

async function copiar(texto: string | null) {
  if (!texto) return;
  try {
    await navigator.clipboard.writeText(texto);
    notifySuccess("Copiado al portapapeles");
  } catch {
    Swal.fire({ icon: "warning", text: "No se pudo copiar. Selecciona el texto y cópialo manualmente." });
  }
}

// PAGADO: abre Bancos > Nueva salida en otra pestaña al instante; esa pestaña genera el token
// (sin pestaña en blanco ni botón cargando si el servidor demora)
function transferir(s: SolicitudPagoBandeja) {
  window.open(router.resolve({ name: "registroPagoDesdeSolicitud", params: { id: s.id } }).href, "_blank");
}
function verSalida(s: SolicitudPagoBandeja) {
  if (s.id_pagoegreso) window.open(`/home/FolderBanks/verPagosPorProveedor/${s.id_pagoegreso}`, "_blank");
}

// Aprobar / rechazar: Administración perfil 04, Gerencia perfil 01. Al cambiar, se recargan todas las pestañas
const { revisando, revisar, confirmarDebito } = useRevisionSolicitudPago(() => emit("actualizado"));
// Debitado Banco: se confirma con la solicitud aprobada por Administración y Gerencia
const puedeConfirmarDebito = (s: SolicitudPagoBandeja) =>
  puedeModificar.value && !s.debitadobancoflag && (s.codigo_estado === "LISTO" || s.codigo_estado === "PAGADO");
// Rechazar: botón propio, solo el paso pendiente y solo quien puede aprobarlo
const { dialogRechazo, rechazoSel, puedeRechazar, tituloRechazar, abrirRechazo } = useRechazoSolicitud();
const motivoDe = (s: SolicitudPagoBandeja) =>
  verMotivoRechazo({ motivo: s.motivo_rechazo, usuario: s.usuario_rechazo, fecha: s.fecha_rechazo, area: s.area_rechazo });
const dialogSoporte = ref(false);
const solicitudSoporte = ref<SolicitudPagoBandeja | null>(null);
function abrirSoporte(s: SolicitudPagoBandeja) {
  solicitudSoporte.value = s;
  dialogSoporte.value = true;
}
function aprobaciones(s: SolicitudPagoBandeja) {
  return (["ADM", "GER"] as AreaRevision[]).map((tipo) => {
    const adm = tipo === "ADM";
    return {
      tipo,
      // correo -> solo hasta la arroba (ocupa menos)
      usuario: usuarioCorto(adm ? s.usuario_aprobadoadministracion : s.usuario_aprobadogerencia),
      fecha: adm ? s.fecha_aprobadoadministracion : s.fecha_aprobadogerencia,
      rechazado: s.codigo_estado === "RECHAZADA" && s.area_rechazo === tipo,
      pendiente: s.codigo_estado === (adm ? "PENADM" : "PENGER"),
    };
  });
}

const filas = ref<SolicitudPagoBandeja[]>([]);
// "Notas para pagos" de los proveedores de la página: una sola consulta para todas las filas
const notasPago = useNotasPagoProveedor();
watch(
  () => filas.value.map((s) => s.id_proveedor).join(","),
  (ids) => void notasPago.asegurar(ids.split(",")),
);
const total = ref(0);
const cargando = ref(false);
const exportando = ref(false);
const pagina = ref(1);
// en celular 100 por página; se fija antes de los watch (antes consultaba dos veces al entrar)
const porPagina = ref(smAndDown.value ? 100 : 10);
const busqueda = ref("");

const filtrosVacios = (): FiltrosBandejaSolicitudPago => ({
  expediente: "",
  estado: null,
  id_proveedor: null,
  banco: null,
  tipopago: null,
  desde: "",
  hasta: "",
  pendiente_pago: [],
  debitado: [],
});
const filtros = ref<FiltrosBandejaSolicitudPago>(filtrosVacios());
// el panel edita un borrador; se aplica con "Aplicar filtros"
const borrador = ref<FiltrosBandejaSolicitudPago>(filtrosVacios());
const panelFiltros = ref(false);

const esRechazadas = computed(() => props.tab === "REC");
const esHistorico = computed(() => props.tab === "HIS");
// "Proveedor cancelado": con Sí y No marcados (o ninguno) no filtra
const OPCIONES_SI_NO = [
  { title: "Sí", value: "SI" },
  { title: "No", value: "NO" },
] as const;
const OPCIONES_DEBITADO = [
  { title: "Debitado", value: "SI" },
  { title: "No debitado", value: "NO" },
] as const;
const debitadoDe = (f: FiltrosBandejaSolicitudPago) => (f.debitado.length === 1 ? f.debitado[0] : undefined);
const pendientePagoDe = (f: FiltrosBandejaSolicitudPago) =>
  esHistorico.value && f.pendiente_pago.length === 1 ? f.pendiente_pago[0] : undefined;
const opcionesEstado = computed(() =>
  ESTADOS.filter((e) => e.tabs.includes(props.tab)).map((e) => ({ title: e.titulo, value: e.codigo })),
);
const opcionesDe = (tipo: OpcionFiltroSolicitudPago["tipo"]) =>
  props.opciones.filter((o) => o.tipo === tipo).map((o) => ({ title: o.titulo, value: o.valor }));
const opcionesProveedor = computed(() =>
  opcionesDe("PROV").map((o) => ({ ...o, value: Number(o.value) })),
);
const opcionesBanco = computed(() => opcionesDe("BANCO"));
const opcionesMetodo = computed(() => opcionesDe("METODO"));

// chips de los filtros aplicados (se pueden quitar uno a uno)
const filtrosActivos = computed(() => {
  const f = filtros.value;
  const titulo = (lista: { title: string; value: unknown }[], valor: unknown) =>
    lista.find((o) => o.value === valor)?.title ?? String(valor);
  const chips: { clave: keyof FiltrosBandejaSolicitudPago | "fechas"; texto: string }[] = [];
  if (f.desde || f.hasta) {
    chips.push({ clave: "fechas", texto: `Fecha: ${f.desde ? formatoFecha(f.desde) : "…"} – ${f.hasta ? formatoFecha(f.hasta) : "…"}` });
  }
  if (f.expediente?.trim()) chips.push({ clave: "expediente", texto: `Expediente: ${f.expediente.trim()}` });
  if (f.estado) chips.push({ clave: "estado", texto: `Estado: ${titulo(opcionesEstado.value, f.estado)}` });
  if (f.id_proveedor) chips.push({ clave: "id_proveedor", texto: `Proveedor: ${titulo(opcionesProveedor.value, f.id_proveedor)}` });
  if (f.banco) chips.push({ clave: "banco", texto: `Banco: ${f.banco}` });
  if (f.tipopago) chips.push({ clave: "tipopago", texto: `Método: ${titulo(opcionesMetodo.value, f.tipopago)}` });
  const cancelado = pendientePagoDe(f);
  if (cancelado) chips.push({ clave: "pendiente_pago", texto: `Proveedor cancelado: ${cancelado === "SI" ? "Sí" : "No"}` });
  const debitado = debitadoDe(f);
  if (debitado) chips.push({ clave: "debitado", texto: debitado === "SI" ? "Debitado en banco" : "No debitado en banco" });
  return chips;
});
const hayFiltros = computed(() => filtrosActivos.value.length > 0 || !!busqueda.value.trim());

// mismas columnas y orden que Pagos Pendientes (Control de Gastos), todas centradas
const columna = (title: string, key: string) => ({ title, key, sortable: false, align: "center" as const });
// al hacer scroll horizontal solo quedan fijas Expediente y Proveedor / Cliente (la fecha se va): ancho fijo para calcular su posición
const fija = (title: string, key: string, width: number) => ({ ...columna(title, key), fixed: "start" as const, width, minWidth: width, maxWidth: width });
const headers = computed(() => [
  // primera columna en Histórico: ya tiene la salida registrada en Bancos
  ...(esHistorico.value ? [columna("Registrado en banco", "registrado_banco")] : []),
  columna("Fecha de solicitud", "fechasolicitud"),
  fija("Expediente", "expediente", 160),
  fija("Proveedor", "proveedor", 170),
  fija("Monto", "monto", 160),
  // Proveedor (instructivo o elegido en Control de Gastos) · Operativo · Administrativo (Reporte de CxP Administrativas)
  columna("Tipo de solicitud", "tipo_origen"),
  // datos para pagar: Método de pago, Banco, SWIFT (del instructivo), Beneficiario, Cuenta y N.° de Factura Comercial
  columna("Método de pago", "tipopago"),
  columna("Banco", "banco"),
  columna("SWIFT", "swift"),
  columna("Beneficiario", "beneficiario"),
  columna("Código / N° de cuenta", "cuenta"),
  columna("N.° de Factura", "nro_factura"),
  columna("Cliente Pagó", "cliente_pago"),
  columna("Estado", "estado"),
  columna("Administración", "adm"),
  columna("Gerencia", "ger"),
  ...(esRechazadas.value ? [] : [columna("Debitado Banco", "debitado")]),
  ...(esRechazadas.value
    ? [columna("Motivo", "motivo_rechazo")]
    : [columna("Fecha de pago", "fechapago"), columna("Soporte", "soporte")]),
  // Histórico y Solicitudes Pagadas: fecha de la salida en Bancos
  ...(esHistorico.value || props.tab === "PAG" ? [columna("Fecha de Pago", "fecha_pago_banco")] : []),
  columna("Acciones", "ver"),
  // columna de la agrupación por estado: va oculta (el título del grupo ocupa toda la fila)
  { title: "", key: "data-table-group", sortable: false, width: 0, headerProps: { class: "spb__col-grupo" }, cellProps: { class: "spb__col-grupo" } },
]);

// mismos grupos que en el móvil: el servidor ya ordena Listo para transferir → Pendiente por Gerencia → Pendiente por Administración
const agrupar = [{ key: "codigo_estado", order: "asc" as const }];
const tituloEstado = (codigo: unknown) => ESTADOS.find((e) => e.codigo === codigo)?.titulo ?? String(codigo ?? "");
const iconoGrupo = (codigo: unknown) => ICONO_ESTADO[codigo as EstadoBandejaSolicitudPago] ?? "mdi-circle-outline";

function parametros(paginar: boolean) {
  const f = filtros.value;
  return {
    tab: props.tab,
    search: busqueda.value.trim() || undefined,
    estado: esRechazadas.value ? undefined : f.estado || undefined,
    expediente: f.expediente?.trim() || undefined,
    id_proveedor: f.id_proveedor || undefined,
    banco: f.banco || undefined,
    tipopago: f.tipopago || undefined,
    pendiente_pago: pendientePagoDe(f),
    debitado: esRechazadas.value ? undefined : debitadoDe(f),
    desde: f.desde || undefined,
    hasta: f.hasta || undefined,
    ...(paginar ? { page: pagina.value, limit: porPagina.value } : {}),
  };
}

let ultimaConsulta = 0;
async function cargar() {
  const consulta = ++ultimaConsulta;
  cargando.value = true;
  const response = await request<SolicitudPagoBandeja>({
    method: "get",
    url: URL_MAIN + "solicitud_pago_bandeja",
    params: parametros(true),
  });
  // una respuesta vieja (búsqueda anterior) no pisa a la más reciente
  if (consulta !== ultimaConsulta) return;
  cargando.value = false;
  if (hasFailed(response)) {
    filas.value = [];
    total.value = 0;
    Swal.fire({ icon: "warning", text: response.mensaje || CONNECTION_ERROR_MESSAGE });
    emit("total", 0);
    return;
  }
  filas.value = response.estadoflag ? response.data : [];
  total.value = filas.value.length ? Number(filas.value[0]!.total) : 0;
  emit("total", total.value);
  void cargarArchivosInstructivo(consulta);
}
// N.° de factura comercial, captura de datos bancarios y factura del proveedor (instructivo 6.3)
async function cargarArchivosInstructivo(consulta: number) {
  const ids = filas.value.filter((fila) => fila.pago_instructivoflag).map((fila) => Number(fila.id));
  if (!ids.length) return;
  const porSolicitud = await archivosInstructivoPorSolicitud(ids);
  if (consulta !== ultimaConsulta) return;
  for (const fila of filas.value) fila.instructivo = porSolicitud[Number(fila.id)] ?? null;
}

function irPrimeraPagina() {
  if (pagina.value === 1) cargar();
  else pagina.value = 1;
}

const buscarConPausa = useDebouncedSearch(irPrimeraPagina, 400);
watch(busqueda, () => buscarConPausa());
watch([pagina, porPagina], () => cargar());
watch(smAndDown, (movil) => {
  const tamano = movil ? 100 : 10;
  if (porPagina.value !== tamano) {
    pagina.value = 1;
    porPagina.value = tamano;
  }
});
const paginasMovil = computed(() => Math.max(1, Math.ceil(total.value / porPagina.value)));

function abrirFiltros() {
  borrador.value = { ...filtros.value };
  panelFiltros.value = true;
}
function aplicarFiltros() {
  const b = borrador.value;
  if (b.desde && b.hasta && b.desde > b.hasta) {
    Swal.fire({ icon: "warning", text: "La fecha inicial no puede ser mayor que la final." });
    return;
  }
  filtros.value = { ...b };
  panelFiltros.value = false;
  irPrimeraPagina();
}
function limpiarBorrador() {
  borrador.value = filtrosVacios();
}
function quitarFiltro(clave: keyof FiltrosBandejaSolicitudPago | "fechas") {
  if (clave === "fechas") filtros.value = { ...filtros.value, desde: "", hasta: "" };
  else if (clave === "pendiente_pago") filtros.value = { ...filtros.value, pendiente_pago: [] };
  else if (clave === "debitado") filtros.value = { ...filtros.value, debitado: [] };
  else filtros.value = { ...filtros.value, [clave]: clave === "desde" || clave === "hasta" || clave === "expediente" ? "" : null };
  irPrimeraPagina();
}
function limpiarTodo() {
  filtros.value = filtrosVacios();
  borrador.value = filtrosVacios();
  if (busqueda.value) busqueda.value = ""; // el watch de la búsqueda recarga
  else irPrimeraPagina();
}

async function exportar() {
  exportando.value = true;
  try {
    const { data } = await axios.get(URL_MAIN + "solicitud_pago_bandeja_exportar", {
      params: parametros(false),
      responseType: "blob",
    });
    const nombre = { PEN: "Pendientes", PPG: "Pendiente por Registrar en banco", REC: "Rechazadas", HIS: "Historico", PAG: "Solicitudes Pagadas" }[props.tab];
    const url = window.URL.createObjectURL(new Blob([data]));
    const link = document.createElement("a");
    link.href = url;
    link.download = `Solicitudes de Pago - ${nombre} ${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch {
    Swal.fire({ icon: "error", text: "No se pudo generar el Excel. Intenta de nuevo." });
  }
  exportando.value = false;
}

function proveedor(s: SolicitudPagoBandeja) {
  // en el listado de solicitudes va solo el nombre (sin el id del proveedor)
  return s.proveedor;
}
// beneficiario de la cuenta de la solicitud o, si no tiene, el del instructivo (6.3)
function beneficiarioDe(s: SolicitudPagoBandeja) {
  return s.beneficiario?.trim() || s.instructivo?.beneficiario || "";
}
function cuentaOCodigo(s: SolicitudPagoBandeja) {
  return (s.codigo_tipopago === "02" ? s.codigopago : s.nrocuenta) || "";
}
function formatoMonto(valor: number | string) {
  return Number(valor || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
// el monto se copia como número: 1433.64 (sin separador de miles ni moneda)
function montoNumero(valor: number | string) {
  return Number(valor || 0).toFixed(2);
}
function formatoFecha(valor: string | null) {
  if (!valor) return "—";
  const [anio, mes, dia] = valor.slice(0, 10).split("-");
  return `${dia}-${MESES[Number(mes) - 1]}-${anio}`;
}
// aprobaciones: fecha arriba y hora abajo ("13-Nov-2026" / "18:53")
function horaDe(valor: string | null | undefined) {
  return valor ? valor.slice(11, 16) : "";
}
function formatoFechaHora(valor: string | null) {
  if (!valor) return "—";
  return `${formatoFecha(valor)} ${valor.slice(11, 16)}`.trim();
}
// celular: el soporte se ve en un modal (imagen o visor PDF); en la web, otra pestaña
function abrir(url: string | null | undefined) {
  abrirArchivo(url);
}


// Al entrar a la vista se cargan las tres pestañas (Pendientes, Rechazadas e Histórico) a la vez;
// cambiar de pestaña no vuelve a consultar. Después de una acción (aprobar, rechazar, registrar...)
// la vista recarga las tres.
defineExpose({ cargar });
onMounted(cargar);
// menú "Acciones" de la fila (mismo diseño que Ingresos por confirmar): ver, pago proveedor, editar, eliminar, rechazar
interface AccionFila {
  titulo: string;
  detalle: string;
  icono: string;
  color: "azul" | "rojo" | "naranja" | "morado";
  deshabilitado?: boolean;
  ayuda?: string;
  /** también en modo solo lectura */
  soloVer?: boolean;
  accion: () => void;
}
function accionesMenu(item: SolicitudPagoBandeja): AccionFila[] {
  // la que viene del instructivo se ve con "Pago proveedor" (sin Ver solicitud)
  const lista: AccionFila[] = item.pago_instructivoflag ? [] : [{
    titulo: "Ver solicitud",
    detalle: "Facturas cargadas y la solicitud de pago.",
    icono: "mdi-eye-outline",
    color: "azul",
    soloVer: true,
    accion: () => verSolicitud(item),
  }];
  if (item.pago_instructivoflag) {
    // "Pago proveedor" oculto en web por ahora (sigue en la tarjeta del celular)
    const archivos = item.instructivo;
    if (archivos?.captura) {
      const captura = archivos.captura;
      lista.push({
        titulo: "Captura de datos del proveedor",
        detalle: "Abre la captura / datos de transferencia del proveedor.",
        icono: "mdi-bank-outline",
        color: "morado",
        soloVer: true,
        accion: () => abrirArchivo(captura.ruta, captura.name),
      });
    }
    if (archivos?.factura) {
      const factura = archivos.factura;
      lista.push({
        titulo: "Factura del proveedor",
        detalle: "Abre la Factura Comercial / Proforma del instructivo.",
        icono: "mdi-file-document-outline",
        color: "azul",
        soloVer: true,
        accion: () => abrirArchivo(factura.ruta, factura.name),
      });
    }
  }
  // factura / proforma + solicitud + Control de Gastos + soporte bancario en un solo PDF (en segundo plano)
  if (item.codigo_estado !== "ELIMINADA") {
    lista.push({
      titulo: "Imprimir Gerencia",
      detalle: "Imprime juntos la factura o proforma, la solicitud, el Control de Gastos y el soporte bancario.",
      icono: "mdi-file-pdf-box",
      color: "rojo",
      soloVer: true,
      accion: () => void imprimirGerencia(item.id),
    });
  }
  const viva = !anuladaSolicitud(item);
  // la del reporte (varios expedientes o administrativa) se edita desde el reporte
  if (puedeEditarSolicitud.value && viva && !item.multiexpedienteflag && !item.administrativaflag) {
    lista.push({
      titulo: "Editar",
      detalle: "Cambia los datos de la solicitud.",
      icono: "mdi-pencil-outline",
      color: "morado",
      deshabilitado: tieneSalidaBancosSolicitud(item),
      ayuda: tituloAccion(item, "Editar"),
      accion: () => editarSolicitud(item),
    });
  }
  if (puedeModificar.value && viva && item.codigo_estado !== "RECHAZADA") {
    lista.push({
      titulo: "Rechazar / Devolver",
      detalle: "Devuelve la solicitud por datos incorrectos.",
      icono: "mdi-arrow-u-left-top",
      color: "naranja",
      deshabilitado: !puedeRechazar(item.codigo_estado, true),
      ayuda: tituloRechazar(item.codigo_estado),
      accion: () => abrirRechazo(item.id, item.codigo_estado),
    });
  }
  if (puedeEliminarSolicitud.value && viva) {
    lista.push({
      titulo: "Eliminar",
      detalle: "Elimina la solicitud de pago.",
      icono: "mdi-trash-can-outline",
      color: "rojo",
      deshabilitado: tieneSalidaBancosSolicitud(item),
      ayuda: tituloAccion(item, "Eliminar"),
      accion: () => void eliminarSolicitud(item),
    });
  }
  return lista;
}

</script>

<template>
  <div class="spb">
    <!-- barra superior: buscar + Excel / Filtrar / Limpiar -->
    <div class="spb__toolbar">
      <v-text-field
        v-if="!smAndDown"
        v-model="busqueda"
        class="spb__search"
        label="Buscar"
        placeholder="Proveedor, expediente, banco, cuenta, estado…"
        variant="outlined"
        density="compact"
        append-inner-icon="mdi-text-search"
        clearable
        hide-details
        @click:clear="busqueda = ''"
      />
      <v-spacer />
      <div class="spb__actions">
        <v-btn
          v-if="!smAndDown && can('solicitudesPagoBancos', 'EXPORTAR')"
          color="success"
          size="small"
          :loading="exportando"
          @click="exportar"
        >
          EXCEL <v-icon
            size="small"
            end
          >
            mdi-file-excel
          </v-icon>
        </v-btn>
        <v-btn
          variant="tonal"
          size="small"
          prepend-icon="mdi-refresh"
          :loading="cargando"
          @click="cargar()"
        >
          ACTUALIZAR
        </v-btn>
        <v-badge
          :model-value="filtrosActivos.length > 0"
          :content="filtrosActivos.length"
          color="error"
          offset-x="4"
          offset-y="4"
        >
          <v-btn
            color="info"
            size="small"
            @click="abrirFiltros"
          >
            Filtrar <v-icon
              size="small"
              end
            >
              mdi-filter
            </v-icon>
          </v-btn>
        </v-badge>
        <v-btn
          v-if="!smAndDown"
          color="red"
          size="small"
          variant="outlined"
          :disabled="!hayFiltros"
          @click="limpiarTodo"
        >
          LIMPIAR <v-icon
            size="small"
            end
          >
            mdi-filter-remove
          </v-icon>
        </v-btn>
      </div>
    </div>

    <div
      v-if="filtrosActivos.length"
      class="spb__chips"
    >
      <v-chip
        v-for="c in filtrosActivos"
        :key="c.clave"
        size="small"
        color="primary"
        variant="tonal"
        closable
        @click:close="quitarFiltro(c.clave)"
      >
        {{ c.texto }}
      </v-chip>
    </div>

    <div class="spb__count">
      {{ total }} {{ total === 1 ? "resultado" : "resultados" }}
    </div>

    <!-- ======================= MÓVIL ======================= -->
    <template v-if="smAndDown">
      <SolicitudesPagoMovil
        :items="filas"
        :cargando="cargando"
        mostrar-tipo
        :puede-aprobar="puedeModificar"
        :puede-transferir="puedeTransferir"
        :puede-editar="puedeEditarSolicitud"
        :puede-eliminar="puedeEliminarSolicitud"
        :procesando="procesando"
        :revisando="revisando"
        :eliminando="eliminandoSolicitud"
        :eliminando-soporte="eliminandoSoporte"
        @aprobar="(sol, tipo) => revisar(sol as SolicitudPagoBandeja, tipo)"
        @rechazar="(sol) => abrirRechazo(sol.id, sol.codigo_estado)"
        @ver-rechazo="(sol) => motivoDe(sol as SolicitudPagoBandeja)"
        @eliminar-soporte="eliminarSoporte"
        @subir-soporte="(sol) => abrirSoporte(sol as SolicitudPagoBandeja)"
        @transferir="(sol) => transferir(sol as SolicitudPagoBandeja)"
        @ver-salida="(sol) => verSalida(sol as SolicitudPagoBandeja)"
        @editar="editarSolicitud"
        @eliminar="eliminarSolicitud"
        @ver="(sol) => verSolicitud(sol as SolicitudPagoBandeja)"
        @ver-pago-instructivo="(sol) => verPagoInstructivo(sol as SolicitudPagoBandeja)"
        @ver-datos-bancarios="(sol) => verPagoInstructivo(sol as SolicitudPagoBandeja, true)"
      />
      <v-pagination
        v-if="paginasMovil > 1"
        v-model="pagina"
        :length="paginasMovil"
        density="comfortable"
        class="mt-2"
      />
    </template>

    <div
      v-else
      class="spb__tablewrap"
    >
      <v-data-table-server
        v-model:page="pagina"
        v-model:items-per-page="porPagina"
        class="spb__table"
        :headers="headers"
        :items="filas"
        :items-length="total"
        :group-by="agrupar"
        open-all
        :loading="cargando"
        :items-per-page-options="[10, 25, 50, 100]"
        item-value="id"
        density="comfortable"
        loading-text="Cargando solicitudes…"
        :no-data-text="hayFiltros ? 'No hay solicitudes que coincidan con la búsqueda o los filtros.' : 'No hay solicitudes de pago.'"
        items-per-page-text="Filas por página"
      >
        <template #[`header.data-table-group`] />
        <template #group-header="{ item, columns, toggleGroup, isGroupOpen }">
          <tr class="spb__grupo">
            <td :colspan="columns.length">
              <button
                type="button"
                class="spb__grupo-btn"
                @click="toggleGroup(item)"
              >
                <v-icon
                  size="18"
                  class="mr-2"
                >
                  {{ iconoGrupo(item.value) }}
                </v-icon>
                <span>{{ tituloEstado(item.value) }} ({{ item.items.length }})</span>
                <v-icon
                  size="18"
                  class="ml-2"
                >
                  {{ isGroupOpen(item) ? "mdi-chevron-up" : "mdi-chevron-down" }}
                </v-icon>
              </button>
            </td>
          </tr>
        </template>
        <template #[`item.fechasolicitud`]="{ item }">
          <span class="text-no-wrap">{{ formatoFecha(item.fechasolicitud) }}</span>
        </template>
        <template #[`item.expediente`]="{ item }">
          <!-- Reporte de CxP Administrativas: sin expediente, con sus documentos -->
          <!-- con varios documentos: "Varios" + Ver Detalle (Documentos Asociados) -->
          <!-- ojo a la derecha: con un documento abre su Cuenta por Pagar en otra pestaña -->
          <ExpedienteVarios
            v-if="item.administrativaflag"
            tipo="pago"
            :solicitud="item"
            ojo
          >
            <template #varios>
              <span class="spb__pill spb__pill--admin">Administrativa</span>
            </template>
            <span class="spb__pill spb__pill--admin">Administrativa</span>
            <div
              v-if="item.correlativo"
              class="spb__sub spb__sub--doc"
            >
              Doc. {{ item.correlativo }}
            </div>
          </ExpedienteVarios>
          <!-- varios expedientes (Reporte de Cuentas por Pagar): "Varios" + Ver Detalle; uno: ojo que abre el expediente -->
          <ExpedienteVarios
            v-else
            tipo="pago"
            :solicitud="item"
            ojo
          >
            <span class="spb__pill">{{ item.expediente }}</span>
            <div
              v-if="item.correlativo"
              class="spb__sub"
            >
              Corr. {{ item.correlativo }}
            </div>
          </ExpedienteVarios>
        </template>
        <template #[`item.proveedor`]="{ item }">
          <div class="spb__provrow">
            <span
              class="spb__prov"
              :title="proveedor(item)"
            >{{ proveedor(item) }}</span>
            <v-btn
              icon="mdi-content-copy"
              variant="text"
              size="x-small"
              color="primary"
              title="Copiar proveedor"
              aria-label="Copiar proveedor"
              @click="copiar(proveedor(item))"
            />
          </div>
          <ProveedorNotaPagoBoton
            :id-proveedor="item.id_proveedor"
            :proveedor="proveedor(item)"
            class="mt-1"
          />
          <!-- <button
            type="button"
            class="spb__anexo"
            @click="verAnexo(item)"
          >
            <v-icon size="14">
              mdi-paperclip
            </v-icon> Ver anexo
          </button> -->
        </template>
        <template #[`item.monto`]="{ item }">
          <div class="spb__monto">
            <span>{{ formatoMonto(item.monto) }} {{ item.moneda || "" }}</span>
            <v-btn
              icon="mdi-content-copy"
              variant="text"
              size="x-small"
              color="primary"
              title="Copiar monto"
              aria-label="Copiar monto"
              @click="copiar(montoNumero(item.monto))"
            />
          </div>
        </template>
        <template #[`item.banco`]="{ item }">
          <span class="font-weight-bold">{{ item.banco || "—" }}</span>
        </template>
        <template #[`item.tipopago`]="{ item }">
          <span class="spb__metodo">
            <v-icon
              size="18"
              color="primary"
            >
              {{ item.codigo_tipopago === "02" ? "mdi-barcode" : "mdi-swap-horizontal" }}
            </v-icon>
            {{ item.tipopago || "—" }}
          </span>
        </template>
        <template #[`item.swift`]="{ item }">
          <div
            v-if="item.instructivo?.codigo_swift"
            class="spb__cuenta"
          >
            <span>{{ item.instructivo.codigo_swift }}</span>
            <v-btn
              icon="mdi-content-copy"
              variant="text"
              size="x-small"
              color="primary"
              title="Copiar"
              aria-label="Copiar código SWIFT"
              @click="copiar(item.instructivo.codigo_swift)"
            />
          </div>
          <span
            v-else
            class="spb__muted"
          >—</span>
        </template>
        <template #[`item.beneficiario`]="{ item }">
          <div
            v-if="beneficiarioDe(item)"
            class="spb__cuenta spb__benef"
          >
            <span>{{ beneficiarioDe(item) }}</span>
            <v-btn
              icon="mdi-content-copy"
              variant="text"
              size="x-small"
              color="primary"
              title="Copiar"
              aria-label="Copiar beneficiario"
              @click="copiar(beneficiarioDe(item))"
            />
          </div>
          <span
            v-else
            class="spb__muted"
          >—</span>
        </template>
        <template #[`item.cuenta`]="{ item }">
          <div class="spb__cuenta">
            <span>{{ cuentaOCodigo(item) || "—" }}</span>
            <v-btn
              v-if="cuentaOCodigo(item)"
              icon="mdi-content-copy"
              variant="text"
              size="x-small"
              color="primary"
              title="Copiar"
              aria-label="Copiar código o número de cuenta"
              @click="copiar(cuentaOCodigo(item))"
            />
          </div>
        </template>
        <template #[`item.tipo_origen`]="{ item }">
          <span
            class="spb__tipo"
            :class="`spb__tipo--${tipoPagoSolicitud(item).clave.toLowerCase()}`"
            :title="tipoPagoSolicitud(item).detalle"
          >{{ tipoPagoSolicitud(item).texto }}</span>
        </template>
        <template #[`item.nro_factura`]="{ item }">
          <!-- factura comercial del instructivo, documentos administrativos o facturas del proveedor en Control de Gastos -->
          <div
            v-if="nroFacturaSolicitud(item)"
            class="spb__cuenta spb__facturas"
          >
            <span>{{ nroFacturaSolicitud(item) }}</span>
            <v-btn
              icon="mdi-content-copy"
              variant="text"
              size="x-small"
              color="primary"
              title="Copiar"
              aria-label="Copiar N.° de factura"
              @click="copiar(nroFacturaSolicitud(item))"
            />
          </div>
          <span
            v-else
            class="spb__muted"
          >—</span>
        </template>
        <template #[`item.cliente_pago`]="{ item }">
          <!-- varios expedientes: cada uno tiene su "Cliente Pagó" en Ver Detalle -->
          <span
            v-if="tieneVariosExpedientes(item) || item.administrativaflag"
            class="spb__muted"
          >-</span>
          <ClientePagoChip
            v-else
            :estado="item.cliente_pago"
          />
        </template>
        <template #[`item.estado`]="{ item }">
          <v-tooltip location="top">
            <template #activator="{ props: tip }">
              <span
                v-bind="tip"
                class="spb__chip"
                :class="`spb__chip--${item.codigo_estado}`"
              >
                <v-icon size="16">{{ ICONO_ESTADO[item.codigo_estado] }}</v-icon>
                {{ item.estado }}
              </span>
            </template>
            <div>Solicitado: {{ item.usuario_solicitud || "—" }} · {{ formatoFechaHora(item.fechasolicitud) }}</div>
            <div v-if="item.usuario_aprobadoadministracion">
              Administración: {{ usuarioCorto(item.usuario_aprobadoadministracion) }} · {{ formatoFechaHora(item.fecha_aprobadoadministracion) }}
            </div>
            <div v-if="item.usuario_aprobadogerencia">
              Gerencia: {{ usuarioCorto(item.usuario_aprobadogerencia) }} · {{ formatoFechaHora(item.fecha_aprobadogerencia) }}
            </div>
            <div v-if="item.numerooperacion_pago">
              {{ operacionBanco(item, "Salida", item.numerooperacion_pago) }}
            </div>
            <div v-if="item.usuario_rechazo">
              Rechazado ({{ item.area_rechazo === "ADM" ? "Administración" : "Gerencia" }}): {{ usuarioCorto(item.usuario_rechazo) }} · {{ formatoFechaHora(item.fecha_rechazo) }}
            </div>
            <div v-if="item.usuario_anulado">
              Eliminado: {{ item.usuario_anulado }} · {{ formatoFechaHora(item.fecha_anulado) }}
            </div>
          </v-tooltip>
        </template>
        <template #[`item.adm`]="{ item }">
          <template
            v-for="a in aprobaciones(item).slice(0, 1)"
            :key="a.tipo"
          >
            <div class="spb__aprob">
              <template v-if="a.usuario">
                <div class="spb__aprobuser">
                  {{ a.usuario }}
                </div>
                <span class="spb__aprobfecha">{{ formatoFecha(a.fecha) }}<template v-if="horaDe(a.fecha)"><br>{{ horaDe(a.fecha) }}</template></span>
              </template>
              <template v-else-if="a.rechazado">
                <span class="spb__rechazotag">Rechazado</span>
                <div class="spb__aprobuser">
                  {{ usuarioCorto(item.usuario_rechazo) || "—" }}
                </div>
                <span class="spb__aprobfecha spb__aprobfecha--rechazo">{{ formatoFecha(item.fecha_rechazo) }}<template v-if="horaDe(item.fecha_rechazo)"><br>{{ horaDe(item.fecha_rechazo) }}</template></span>
              </template>
              <v-btn
                v-else-if="a.pendiente && puedeModificar && tienePerfilRevision(a.tipo)"
                size="small"
                variant="tonal"
                :color="a.tipo === 'ADM' ? 'deep-purple' : 'amber-darken-3'"
                class="spb__revisar"
                :loading="revisando === item.id"
                @click="revisar(item, a.tipo)"
              >
                Aprobar
              </v-btn>
              <span
                v-else
                class="spb__muted"
              >—</span>
            </div>
          </template>
        </template>
        <template #[`item.ger`]="{ item }">
          <template
            v-for="a in aprobaciones(item).slice(1)"
            :key="a.tipo"
          >
            <div class="spb__aprob">
              <template v-if="a.usuario">
                <div class="spb__aprobuser">
                  {{ a.usuario }}
                </div>
                <span class="spb__aprobfecha">{{ formatoFecha(a.fecha) }}<template v-if="horaDe(a.fecha)"><br>{{ horaDe(a.fecha) }}</template></span>
              </template>
              <template v-else-if="a.rechazado">
                <span class="spb__rechazotag">Rechazado</span>
                <div class="spb__aprobuser">
                  {{ usuarioCorto(item.usuario_rechazo) || "—" }}
                </div>
                <span class="spb__aprobfecha spb__aprobfecha--rechazo">{{ formatoFecha(item.fecha_rechazo) }}<template v-if="horaDe(item.fecha_rechazo)"><br>{{ horaDe(item.fecha_rechazo) }}</template></span>
              </template>
              <v-btn
                v-else-if="a.pendiente && puedeModificar && tienePerfilRevision(a.tipo)"
                size="small"
                variant="tonal"
                :color="a.tipo === 'ADM' ? 'deep-purple' : 'amber-darken-3'"
                class="spb__revisar"
                :loading="revisando === item.id"
                @click="revisar(item, a.tipo)"
              >
                Aprobar
              </v-btn>
              <span
                v-else
                class="spb__muted"
              >—</span>
            </div>
          </template>
        </template>
        <template #[`item.debitado`]="{ item }">
          <div class="spb__aprob">
            <template v-if="item.debitadobancoflag">
              <v-chip
                size="small"
                color="success"
                variant="tonal"
                prepend-icon="mdi-bank-check"
                class="mb-1"
              >
                Sí
              </v-chip>
              <div class="spb__aprobuser">
                {{ usuarioCorto(item.usuario_debitobanco) }}
              </div>
              <span class="spb__aprobfecha">{{ formatoFecha(item.fecha_debitobanco ?? null) }}<template v-if="horaDe(item.fecha_debitobanco)"><br>{{ horaDe(item.fecha_debitobanco) }}</template></span>
            </template>
            <v-btn
              v-else-if="puedeConfirmarDebito(item)"
              size="small"
              variant="tonal"
              color="teal-darken-2"
              class="spb__revisar"
              :loading="revisando === item.id"
              @click="confirmarDebito(item)"
            >
              Confirmar Débito Banco
            </v-btn>
            <span
              v-else
              class="spb__muted"
            >—</span>
          </div>
        </template>
        <template #[`item.fechapago`]="{ item }">
          <span
            v-if="item.fechapago"
            class="spb__chipfecha"
          >{{ shortDate(item.fechapago.slice(0, 10)) }}</span>
          <span v-else>—</span>
        </template>
        <template #[`item.soporte`]="{ item }">
          <div
            v-if="item.soporte_path"
            class="spb__soporte"
          >
            <div class="spb__soporteicons">
              <v-btn
                icon="mdi-file-eye-outline"
                variant="text"
                size="small"
                color="primary"
                title="Ver soporte de pago"
                aria-label="Ver soporte de pago"
                @click="abrir(item.soporte_path)"
              />
              <v-btn
                icon="mdi-download"
                variant="text"
                size="small"
                color="primary"
                title="Descargar soporte de pago"
                aria-label="Descargar soporte de pago"
                @click="descargarArchivo(item.soporte_path)"
              />
              <v-btn
                v-if="puedeEliminarSoporte(item)"
                icon="mdi-trash-can-outline"
                variant="text"
                size="small"
                color="error"
                title="Eliminar soporte de pago (requiere clave del Super administrador)"
                aria-label="Eliminar soporte de pago"
                :loading="eliminandoSoporte === item.id"
                @click="eliminarSoporte(item)"
              />
            </div>
            <SoporteHoras
              :subido="item.fecha_soporte"
              :aviso="item.fecha_aviso_soporte"
            />
            <!-- con el soporte cargado ya se puede registrar el pago en Bancos -->
            <button
              v-if="item.id_pagoegreso"
              type="button"
              class="spb__salida"
              title="Ver la salida registrada en Bancos"
              @click="verSalida(item)"
            >
              <v-icon
                size="16"
                :color="editadoEnBancos(item) ? 'warning' : 'success'"
              >
                {{ editadoEnBancos(item) ? "mdi-pencil-circle" : "mdi-check-decagram" }}
              </v-icon>
              {{ operacionBanco(item, "Salida", item.numerooperacion_pago) }}
            </button>
            <v-btn
              v-else-if="item.pagadoflag && item.codigo_estado === 'PAGADO' && puedeTransferir"
              size="small"
              color="success"
              variant="flat"
              prepend-icon="mdi-bank-transfer-out"
              :loading="procesando === item.id"
              @click="transferir(item)"
            >
              REGISTRAR EN BANCO
            </v-btn>
          </div>
          <!-- con las dos aprobaciones se carga el soporte (pide la fecha de pago) -->
          <v-btn
            v-else-if="item.codigo_estado !== 'ELIMINADA'"
            icon="mdi-file-upload-outline"
            variant="text"
            size="small"
            color="primary"
            title="Subir soporte de pago"
            aria-label="Subir soporte de pago"
            :disabled="item.codigo_estado !== 'LISTO' || !puedeModificar"
            @click="abrirSoporte(item)"
          />
          <span
            v-else
            class="spb__muted"
          >—</span>
        </template>
        <template #[`item.ver`]="{ item }">
          <!-- un solo botón "Acciones" con menú, como en Ingresos por confirmar (cobros) -->
          <div class="spb__acciones">
            <v-btn
              v-if="item.codigo_estado === 'RECHAZADA'"
              size="small"
              variant="outlined"
              rounded="lg"
              color="error"
              prepend-icon="mdi-comment-alert-outline"
              class="spb__rechazar"
              data-modo-ver="permitido"
              @click="motivoDe(item)"
            >
              Ver motivo
            </v-btn>
            <v-menu location="bottom end">
              <template #activator="{ props: menu }">
                <v-btn
                  v-bind="menu"
                  size="small"
                  variant="flat"
                  color="primary"
                  class="spb__menubtn"
                  prepend-icon="mdi-dots-horizontal"
                  append-icon="mdi-menu-down"
                  data-modo-ver="permitido"
                  :loading="eliminandoSolicitud === item.id"
                >
                  Acciones
                </v-btn>
              </template>
              <div class="spb__menu">
                <template
                  v-for="(a, i) in accionesMenu(item)"
                  :key="a.titulo"
                >
                  <v-divider v-if="i > 0" />
                  <button
                    type="button"
                    class="spb__menuitem"
                    :class="`spb__menuitem--${a.color}`"
                    :disabled="a.deshabilitado"
                    :title="a.ayuda"
                    :data-modo-ver="a.soloVer ? 'permitido' : undefined"
                    @click="a.accion()"
                  >
                    <v-icon size="26">
                      {{ a.icono }}
                    </v-icon>
                    <span>
                      <b>{{ a.titulo }}</b>
                      <small>{{ a.detalle }}</small>
                    </span>
                  </button>
                </template>
              </div>
            </v-menu>
          </div>
        </template>
        <template #[`item.fecha_pago_banco`]="{ item }">
          <!-- mismo estilo que las fechas de Ingresos por confirmar (cobros) -->
          <span
            v-if="item.fecha_pago_banco"
            class="spb__chipfecha"
          >{{ shortDate(item.fecha_pago_banco.slice(0, 10)) }}</span>
          <span v-else>—</span>
        </template>
        <template #[`item.registrado_banco`]="{ item }">
          <v-chip
            size="small"
            variant="flat"
            :color="!!item.id_pagoegreso ? 'success' : 'error'"
            :prepend-icon="!!item.id_pagoegreso ? 'mdi-check-circle' : 'mdi-close-circle'"
          >
            {{ !!item.id_pagoegreso ? "Sí" : "No" }}
          </v-chip>
        </template>
        <template #[`item.motivo_rechazo`]="{ item }">
          <span class="spb__motivo">{{ item.motivo_rechazo || "Sin motivo" }}</span>
        </template>
      </v-data-table-server>
    </div>

    <PagoProveedorInstructivoDialog
      v-model="dialogPagoInstructivo"
      :pagos="pagosInstructivo"
      :cargando="cargandoPagoInstructivo"
      :solo-datos-bancarios="soloDatosBancarios"
    />
    <SolicitudPagoEditarDialog
      v-model="dialogEditarSolicitud"
      :solicitud="solicitudEditar"
      :admin="adminEditar"
      @guardado="emit('actualizado')"
    />
    <SoportePagoDialog
      v-model="dialogSoporte"
      :solicitud="solicitudSoporte"
      @guardado="emit('actualizado')"
    />

    <RechazarSolicitudDialog
      v-model="dialogRechazo"
      :solicitud="rechazoSel"
      tipo="PAGO"
      ruta="solicitud_pago_rechazar"
      @rechazado="emit('actualizado')"
    />
    <SolicitudPagoVerDialog
      v-model="dialogVer"
      :id-solicitud="idSolicitudVer"
    />

    <!-- anexos -->
    <v-dialog
      v-model="dialogAnexos"
      max-width="520"
    >
      <v-card rounded="xl">
        <v-card-title class="d-flex align-center">
          <v-icon
            color="primary"
            class="mr-2"
          >
            mdi-paperclip
          </v-icon>
          Anexos de {{ anexoProveedor }}
          <v-spacer />
          <v-btn
            icon="mdi-close"
            variant="text"
            size="small"
            aria-label="Cerrar"
            @click="dialogAnexos = false"
          />
        </v-card-title>
        <v-card-text>
          <v-progress-linear
            v-if="cargandoAnexos"
            indeterminate
            color="primary"
          />
          <p
            v-else-if="!anexos.length"
            class="text-medium-emphasis"
          >
            El proveedor no tiene facturas o proformas cargadas para este expediente.
          </p>
          <v-list
            v-else
            density="compact"
          >
            <v-list-item
              v-for="a in anexos"
              :key="a.id"
              :title="nombreAnexo(a)"
              :subtitle="a.originalname || ''"
              @click="abrir(a.path ?? null)"
            >
              <template #prepend>
                <v-icon :color="a.type === 'pdf' ? 'red' : 'blue-grey'">
                  {{ a.type === "pdf" ? "mdi-file-pdf-box" : "mdi-file-image" }}
                </v-icon>
              </template>
              <template #append>
                <v-icon size="18">
                  mdi-open-in-new
                </v-icon>
              </template>
            </v-list-item>
          </v-list>
        </v-card-text>
      </v-card>
    </v-dialog>

    <!-- filtros: panel a la derecha -->
    <v-navigation-drawer
      v-model="panelFiltros"
      location="right"
      temporary
      :width="smAndDown ? anchoPantalla : 380"
      class="spb__drawer"
      :class="{ 'spb__drawer--movil': smAndDown }"
    >
      <div class="spb__drawerhead">
        <div>
          <div class="spb__drawertitle">
            <v-icon
              size="22"
              class="mr-1"
            >
              mdi-filter-variant
            </v-icon>
            Filtrar solicitudes
          </div>
          <div class="spb__sub">
            Se aplican a esta pestaña
          </div>
        </div>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="Cerrar filtros"
          @click="panelFiltros = false"
        />
      </div>
      <div class="spb__drawerbody">
        <div class="spb__field">
          <label>Fecha de solicitud</label>
          <div class="spb__dates">
            <FormatFecha
              v-model="borrador.desde"
              label="Desde"
              prepend-inner-icon="mdi-calendar"
              outlined
              dense
              clearable
              hide-details
              :max="borrador.hasta || undefined"
            />
            <FormatFecha
              v-model="borrador.hasta"
              label="Hasta"
              prepend-inner-icon="mdi-calendar"
              outlined
              dense
              clearable
              hide-details
              :min="borrador.desde || undefined"
            />
          </div>
        </div>
        <div class="spb__field">
          <label>Expediente</label>
          <v-text-field
            v-model="borrador.expediente"
            placeholder="Ej. 2026MBL01686 o 01686"
            prepend-inner-icon="mdi-folder-search-outline"
            variant="outlined"
            density="compact"
            clearable
            hide-details
            @click:clear="borrador.expediente = ''"
          />
        </div>
        <div
          v-if="!esRechazadas"
          class="spb__field"
        >
          <label>Estado</label>
          <v-select
            v-model="borrador.estado"
            :items="opcionesEstado"
            placeholder="Todos los estados"
            variant="outlined"
            density="compact"
            clearable
            hide-details
          />
        </div>
        <!-- Histórico: Sí = las mismas de "Pendiente de Pago" (aprobadas y aún sin pagar) -->
        <div
          v-if="esHistorico"
          class="spb__field"
        >
          <label>Proveedor Cancelado</label>
          <div class="spb__sino">
            <v-checkbox
              v-for="o in OPCIONES_SI_NO"
              :key="o.value"
              v-model="borrador.pendiente_pago"
              :value="o.value"
              :label="o.title"
              color="primary"
              density="compact"
              hide-details
            />
          </div>
        </div>
        <div
          v-if="!esRechazadas"
          class="spb__field"
        >
          <label>Debitado Banco</label>
          <div class="spb__sino">
            <v-checkbox
              v-for="o in OPCIONES_DEBITADO"
              :key="o.value"
              v-model="borrador.debitado"
              :value="o.value"
              :label="o.title"
              color="primary"
              density="compact"
              hide-details
            />
          </div>
        </div>
        <div class="spb__field">
          <label>Proveedor</label>
          <v-autocomplete
            v-model="borrador.id_proveedor"
            :items="opcionesProveedor"
            placeholder="Todos los proveedores"
            variant="outlined"
            density="compact"
            clearable
            hide-details
          />
        </div>
        <div class="spb__field">
          <label>Banco</label>
          <v-select
            v-model="borrador.banco"
            :items="opcionesBanco"
            placeholder="Todos los bancos"
            variant="outlined"
            density="compact"
            clearable
            hide-details
          />
        </div>
        <div class="spb__field">
          <label>Método de pago</label>
          <v-select
            v-model="borrador.tipopago"
            :items="opcionesMetodo"
            placeholder="Todos los métodos"
            variant="outlined"
            density="compact"
            clearable
            hide-details
          />
        </div>
      </div>
      <template #append>
        <div class="spb__drawerfoot">
          <v-btn
            variant="outlined"
            color="red"
            prepend-icon="mdi-refresh"
            @click="limpiarBorrador"
          >
            Limpiar
          </v-btn>
          <v-btn
            color="primary"
            variant="flat"
            prepend-icon="mdi-filter-check"
            @click="aplicarFiltros"
          >
            Aplicar filtros
          </v-btn>
        </div>
      </template>
    </v-navigation-drawer>
  </div>
</template>

<style scoped>
/* Tipo de solicitud: Proveedor (instructivo o elegido) · Operativo · Administrativo */
.spb__tipo {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 700;
  white-space: nowrap;
}
.spb__tipo--operativo {
  background: #e0f2fe;
  color: #075985;
}
.spb__tipo--proveedor {
  background: #ede9fe;
  color: #5b21b6;
}
.spb__tipo--administrativo {
  background: #fff4e0;
  color: #9a5b00;
}
/* varias facturas: se ven todas (sin cortar) */
.spb__facturas span {
  min-width: 140px;
  white-space: normal;
  overflow-wrap: anywhere;
}
/* solicitud del Reporte de CxP Administrativas */
.spb__pill--admin {
  background: #fff4e0;
  color: #9a5b00;
}
.spb__sino {
  display: flex;
  gap: 16px;
}
.spb__sino .v-checkbox {
  flex: 0 0 auto;
}
.spb {
  --spb-primary: #1e3a8a;
  --spb-border: #dbe5f5;
  --spb-text: #1f2a44;
  --spb-muted: #5b6b86;
  color: var(--spb-text);
}
.spb__toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.spb__search {
  flex: 0 1 560px;
  min-width: 240px;
}
.spb__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.spb__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.spb__count {
  margin: 12px 2px 8px;
  font-weight: 700;
  color: var(--spb-primary);
}
.spb__tablewrap {
  overflow-x: auto;
  border: 1px solid var(--spb-border);
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 4px 16px rgba(30, 58, 138, 0.06);
  /* barra de scroll horizontal siempre visible y sin tapar la última fila */
  padding-bottom: 4px;
}
/* Firefox (en Chrome, scrollbar-color anularía los estilos ::-webkit-scrollbar) */
@supports not selector(::-webkit-scrollbar) {
  .spb__tablewrap {
    scrollbar-color: #1e5bd8 #e7efff;
  }
}
.spb__tablewrap::-webkit-scrollbar {
  height: 12px;
}
.spb__tablewrap::-webkit-scrollbar-track {
  border-radius: 0 0 14px 14px;
  background: #e7efff;
}
.spb__tablewrap::-webkit-scrollbar-thumb {
  border: 2px solid #e7efff;
  border-radius: 999px;
  background: #1e5bd8;
}
.spb__tablewrap::-webkit-scrollbar-thumb:hover {
  background: #0b3d91;
}
/* agrupación por estado (como en el móvil): la columna del grupo va oculta */
.spb__table :deep(.spb__col-grupo) {
  display: none;
}
.spb__table :deep(.spb__grupo td) {
  background: #eef2f7;
  padding: 0 !important;
}
.spb__grupo-btn {
  position: sticky;
  left: 0;
  display: inline-flex;
  align-items: center;
  padding: 8px 16px;
  font-weight: 700;
  font-size: 0.9rem;
  color: #1f3a5f;
}
.spb__table {
  font-size: 0.85rem;
  background: transparent;
}
/* el scroll horizontal lo hace el contenedor interno de la tabla: barra visible */
@supports not selector(::-webkit-scrollbar) {
  .spb__table :deep(.v-table__wrapper) {
    scrollbar-color: #1e5bd8 #e7efff;
  }
}
.spb__table :deep(.v-table__wrapper::-webkit-scrollbar) {
  height: 12px;
}
.spb__table :deep(.v-table__wrapper::-webkit-scrollbar-track) {
  background: #e7efff;
}
.spb__table :deep(.v-table__wrapper::-webkit-scrollbar-thumb) {
  border: 2px solid #e7efff;
  border-radius: 999px;
  background: #1e5bd8;
}
.spb__table :deep(.v-table__wrapper::-webkit-scrollbar-thumb:hover) {
  background: #0b3d91;
}
.spb__table :deep(thead th) {
  background: #e7efff !important;
  color: var(--spb-primary) !important;
  font-weight: 700 !important;
  white-space: nowrap;
}
.spb__table :deep(tbody td) {
  border-bottom: 1px solid #edf1f8 !important;
}
.spb__table :deep(tbody tr:hover td) {
  background: #f8fbff;
}
/* columnas fijas: fondo propio (lo que pasa por debajo no se ve), títulos en dos líneas y sombra al borde */
.spb__table :deep(tbody td.v-data-table-column--fixed) {
  background: #fff;
}
.spb__table :deep(tbody tr:hover td.v-data-table-column--fixed) {
  background: #f8fbff;
}
.spb__table :deep(thead th.v-data-table-column--fixed) {
  z-index: 3;
  white-space: normal;
}
.spb__table :deep(.v-data-table-column--last-fixed) {
  border-right: 1px solid #dbe5f5 !important;
  box-shadow: 6px 0 8px -6px rgba(30, 58, 138, 0.25);
}
.spb__pill {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 8px;
  background: #e9eef8;
  font-size: 0.82rem;
  font-weight: 600;
  white-space: nowrap;
}
.spb__sub {
  margin-top: 2px;
  font-size: 0.75rem;
  color: var(--spb-muted);
  white-space: nowrap;
}
/* N° de documento largo: baja de línea para que el ojo de la derecha siga visible */
.spb__sub--doc {
  white-space: normal;
  overflow-wrap: anywhere;
}
.spb__muted {
  color: var(--spb-muted);
}
.spb__provrow,
/* beneficiario: hasta 3 líneas */
.spb__benef span {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  max-width: 200px;
}
.spb__cuenta,
.spb__monto,
.spb__soporte {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
/* soporte: ver soporte arriba, registrar en banco / salida abajo */
.spb__soporte {
  flex-direction: column;
}
.spb__soporteicons {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.spb__anexo {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin: 4px 0 0;
  padding: 1px 10px;
  border: 1px solid #1e5bd8;
  border-radius: 999px;
  background: #fff;
  color: #1e5bd8;
  font-size: 0.78rem;
  font-weight: 600;
  white-space: nowrap;
}
.spb__anexo:hover {
  background: #eef4ff;
}
.spb__salida {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border: 0;
  border-radius: 999px;
  background: rgba(46, 160, 67, 0.12);
  color: #1f7a35;
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
/* el proveedor baja a 2 o 3 líneas en vez de ensanchar la tabla */
.spb__provrow {
  white-space: normal;
}
.spb__prov {
  display: -webkit-box;
  max-width: 220px;
  overflow: hidden;
  font-weight: 700;
  color: var(--spb-primary);
  line-height: 1.25;
  text-align: left;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  line-clamp: 3;
}
.spb__monto {
  font-weight: 700;
  white-space: nowrap;
}
.spb__metodo {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.spb__chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 8px;
  font-weight: 700;
  font-size: 0.8rem;
  white-space: nowrap;
}
.spb__chip--LISTO {
  background: #dbeafe;
  color: #1e40af;
}
.spb__chip--PENGER {
  background: #fdf0c4;
  color: #7a5a00;
}
.spb__chip--PENADM {
  background: #ece2fc;
  color: #5b21b6;
}
.spb__chip--PAGADO {
  background: #d9f7e1;
  color: #166534;
}
.spb__chip--RECHAZADA {
  background: #fde2e2;
  color: #b42318;
}
.spb__chip--ELIMINADA {
  background: #eceff3;
  color: #475467;
}
.spb__aprob {
  font-size: 0.8rem;
  line-height: 1.5;
  text-align: center;
}
.spb__aprobuser {
  font-weight: 600;
  white-space: nowrap;
}
/* fechas de pago: píldora, igual que en Ingresos por confirmar */
.spb__chipfecha {
  display: inline-block;
  padding: 4px 12px;
  border-radius: 8px;
  background: #e3ebfa;
  color: #1e3a8a;
  font-size: 0.8rem;
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
}
.spb__aprobfecha {
  display: inline-block;
  margin-top: 2px;
  padding: 2px 10px;
  border-radius: 8px;
  line-height: 1.3;
  text-align: center;
  background: #e7efff;
  color: var(--spb-primary);
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
}
.spb__aprobfecha--rechazo {
  background: #fde2e2;
  color: #b42318;
}
.spb__rechazotag {
  display: inline-block;
  padding: 0 8px;
  border-radius: 999px;
  background: #fde2e2;
  color: #b42318;
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
}
.spb__revisar {
  text-transform: none;
  letter-spacing: 0;
  font-weight: 700;
}
.spb__motivo {
  display: inline-block;
  max-width: 280px;
  white-space: normal;
}
.spb__drawer {
  color: var(--spb-text);
}
.spb__drawerhead {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 18px 16px 12px;
  border-bottom: 1px solid var(--spb-border);
}
.spb__drawertitle {
  font-size: 1.1rem;
  font-weight: 800;
  color: var(--spb-primary);
}
.spb__drawerbody {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
}
.spb__field label {
  display: block;
  margin-bottom: 6px;
  font-size: 0.85rem;
  font-weight: 600;
}
.spb__dates {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.spb__drawerfoot {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  padding: 12px 16px;
  border-top: 1px solid var(--spb-border);
}

/* filtros en celular: pantalla completa, campos cómodos y botones a todo el ancho */
.spb__drawer--movil {
  border-radius: 0;
}
.spb__drawer--movil .spb__drawerhead {
  position: sticky;
  top: 0;
  z-index: 1;
  align-items: center;
  padding: 14px 16px;
  background: #f4f8ff;
}
.spb__drawer--movil .spb__drawertitle {
  display: flex;
  align-items: center;
  font-size: 1.15rem;
}
.spb__drawer--movil .spb__drawerbody {
  gap: 14px;
  padding: 16px 16px 24px;
}
.spb__drawer--movil .spb__field {
  padding: 12px;
  border: 1px solid var(--spb-border);
  border-radius: 14px;
  background: #fff;
}
.spb__drawer--movil .spb__field label {
  font-size: 0.82rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  color: var(--spb-primary);
}
.spb__drawer--movil .spb__dates {
  grid-template-columns: 1fr;
}
.spb__drawer--movil .spb__drawerfoot {
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 10px;
  padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
  background: #fff;
  box-shadow: 0 -6px 16px rgba(30, 58, 138, 0.08);
}
.spb__drawer--movil .spb__drawerfoot .v-btn {
  height: 46px;
  border-radius: 12px;
  font-weight: 800;
  text-transform: none;
  letter-spacing: 0;
}

/* acciones: editar, eliminar y ver */
.spb__menubtn {
  text-transform: none !important;
  letter-spacing: 0 !important;
  font-weight: 700 !important;
  border-radius: 8px !important;
  background: #1d4ed8 !important;
}
.spb__menu {
  min-width: 290px;
  padding: 6px;
  border: 1px solid #e3e8f0;
  border-radius: 12px;
  background: #ffffff;
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.16);
}
.spb__menuitem {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 10px 12px;
  border-radius: 8px;
  text-align: left;
}
.spb__menuitem:hover:not(:disabled) {
  background: #f5f7fb;
}
.spb__menuitem:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.spb__menuitem span {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.spb__menuitem b {
  font-size: 0.95rem;
}
.spb__menuitem small {
  color: #5b6b86;
  font-size: 0.8rem;
}
.spb__menuitem--azul .v-icon,
.spb__menuitem--azul b {
  color: #1d4ed8;
}
.spb__menuitem--rojo .v-icon,
.spb__menuitem--rojo b {
  color: #dc2626;
}
.spb__menuitem--naranja .v-icon,
.spb__menuitem--naranja b {
  color: #ea8a0c;
}
.spb__menuitem--morado .v-icon,
.spb__menuitem--morado b {
  color: #6d28d9;
}
.spb__acciones {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  white-space: nowrap;
}
.spb__pago6 {
  margin-left: 2px;
  text-transform: none;
  letter-spacing: 0;
}
.spb__rechazar {
  min-width: 0;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: none;
}
</style>
