<script setup lang="ts">
import { abrirArchivo } from "@/composables/useVisorArchivo";
import { editadoEnBancos, operacionBanco, tieneVariosExpedientes, usuarioCorto } from "@/utils/solicitudVista";
import ExpedienteVarios from "@/components/folderRequests/ExpedienteVarios.vue";
import { avisarOrigenSolicitud } from "@/utils/solicitudOrigen";
import SolicitudOrigenNota from "@/components/comun/SolicitudOrigenNota.vue";
import { computed, ref, watch } from "vue";
import { useDisplay } from "vuetify";
import { useRouter } from "vue-router";
import Swal from "sweetalert2";
import { usePermissions } from "@/composables/usePermissions";
import { tienePerfilRevision, useRevisionSolicitudPago } from "@/composables/useRevisionSolicitudPago";
import SoportePagoDialog from "./SoportePagoDialog.vue";
import SolicitudPagoVerDialog from "./SolicitudPagoVerDialog.vue";
import SolicitudesPagoMovil from "./SolicitudesPagoMovil.vue";
import SoporteHoras from "./SoporteHoras.vue";
import AccionesMenu from "@/components/comun/AccionesMenu.vue";
import type { AccionFila } from "@/types/accionFila";
import type { useModoVer } from "@/composables/useModoVer";
import { imprimirGerencia } from "@/utils/imprimirGerencia";
import RechazarSolicitudDialog from "./RechazarSolicitudDialog.vue";
import { useRechazoSolicitud, verMotivoRechazo } from "@/composables/useRechazoSolicitud";
import ClientePagoChip from "./ClientePagoChip.vue";
import SolicitudPagoEditarDialog from "@/components/folderBilling/SolicitudPagoEditarDialog.vue";
import {
  tieneAprobacionesSolicitud,
  tieneSalidaBancosSolicitud,
  useAccionesSolicitudPago,
} from "@/composables/useAccionesSolicitudPago";
import type { SolicitudPagoAccion } from "@/composables/useAccionesSolicitudPago";
import { CONNECTION_ERROR_MESSAGE, hasFailed, notifySuccess } from "@/utils/request";
import { descargarArchivo } from "@/utils/descargarArchivo";
import type { ApiResponse } from "@/types/api";
import type { SolicitudPagoControl } from "@/types/billingEntries";
import { useSolicitudesMasterStore } from "@/stores/solicitudesMaster";
import PagoProveedorInstructivoDialog from "./PagoProveedorInstructivoDialog.vue";
import { archivosInstructivoPorSolicitud, usePagoProveedorInstructivo } from "@/composables/usePagoProveedorInstructivo";
import type { ArchivosInstructivoSolicitud } from "@/composables/usePagoProveedorInstructivo";

const props = defineProps<{ idMaster?: number | null; guardModoVer?: ReturnType<typeof useModoVer> }>();
// ya no emite "actualizado": Costos lee las mismas solicitudes del store compartido

const { can } = usePermissions();
const { smAndDown } = useDisplay();
const router = useRouter();


const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

// mismos datos que la columna "Solicitar a Administración" de Costos: una sola llamada
const solicitudesStore = useSolicitudesMasterStore();
const solicitudes = computed<SolicitudPagoControl[]>(() =>
  props.idMaster ? solicitudesStore.pagos[props.idMaster] ?? [] : []);
const cargando = ref(false);

// Pago al proveedor del instructivo (mismo botón que Bancos > Solicitudes de pago)
const { pagos: pagosInstructivoMaster, cargando: cargandoPagoInstructivo, listar: listarPagosInstructivo } = usePagoProveedorInstructivo();
const dialogPagoInstructivo = ref(false);
const filtroPagoInstructivo = ref<{ id_proveedor: number; id_correlativo: number | null } | null>(null);
const pagosInstructivoDe = (s: Pick<SolicitudPagoControl, "id_proveedor" | "id_correlativo">) =>
  pagosInstructivoMaster.value.filter((p) => p.id_proveedor === s.id_proveedor && (s.id_correlativo == null || p.id_correlativo === s.id_correlativo));
const pagosInstructivoVer = computed(() => (filtroPagoInstructivo.value ? pagosInstructivoDe(filtroPagoInstructivo.value) : []));
// N.° de factura comercial, captura de datos bancarios y factura del proveedor (instructivo 6.3);
// en las de tipo Proveedor sin instructivo, el SWIFT de la cuenta bancaria del proveedor
const archivosInstructivo = ref<Record<number, ArchivosInstructivoSolicitud>>({});
watch(
  () => solicitudes.value.filter((s) => pagosInstructivoDe(s).length || s.pagoproveedorflag).map((s) => Number(s.id)).join(","),
  async (ids) => {
    archivosInstructivo.value = ids ? await archivosInstructivoPorSolicitud(ids.split(",").map(Number)) : {};
  },
  { immediate: true },
);
const solicitudesMovil = computed(() =>
  solicitudes.value.map((s) => ({
    ...s,
    pago_instructivoflag: pagosInstructivoDe(s).length > 0,
    instructivo: archivosInstructivo.value[Number(s.id)] ?? null,
  })));
// soloDatos: "Captura de los datos bancarios" (solo esa sección del pago al proveedor)
const soloDatosBancarios = ref(false);
function verPagoInstructivo(s: Pick<SolicitudPagoControl, "id_proveedor" | "id_correlativo">, soloDatos = false) {
  soloDatosBancarios.value = soloDatos;
  filtroPagoInstructivo.value = { id_proveedor: s.id_proveedor, id_correlativo: s.id_correlativo };
  dialogPagoInstructivo.value = true;
}
const procesando = ref<number | null>(null);

// modal ver solicitud (ojito)
const dialogVer = ref(false);
const idSolicitudVer = ref<number | null>(null);

// modal soporte
const dialogSoporte = ref(false);
const solicitudSoporte = ref<SolicitudPagoControl | null>(null);




const puedeAprobar = computed(() => can("listControlGastos", "MODIFICAR"));
// Rechazar: botón propio, solo el paso pendiente y solo quien puede aprobarlo
const { dialogRechazo, rechazoSel, puedeRechazar, tituloRechazar, abrirRechazo } = useRechazoSolicitud();
const motivoDe = (s: SolicitudPagoControl) =>
  verMotivoRechazo({ motivo: s.motivo_rechazo, usuario: s.usuario_rechazo, fecha: s.fecha_rechazo, area: s.area_rechazo });
// Administración: perfil 04 | Gerencia: perfil 01
const { revisando, revisar: aprobar } = useRevisionSolicitudPago(() => cargar());
const puedeTransferir = computed(() => can("registroPayForProveedor", "NUEVO"));

function etiquetaProveedor(s: SolicitudPagoControl) {
  // en el listado de solicitudes va solo el nombre (sin el id del proveedor)
  return s.proveedor;
}

// del instructivo (6.3): SWIFT, beneficiario y N.° de factura comercial
const instructivoDe = (s: SolicitudPagoControl) => archivosInstructivo.value[Number(s.id)] ?? null;
// beneficiario de la cuenta de la solicitud o, si no tiene, el del instructivo
function beneficiarioDe(s: SolicitudPagoControl) {
  return s.beneficiario?.trim() || instructivoDe(s)?.beneficiario || "";
}
function cuentaOCodigo(s: SolicitudPagoControl) {
  return s.codigo_tipopago === "02" ? s.codigopago || "" : s.nrocuenta || "";
}

function formatoMonto(valor: number | string) {
  return Number(valor || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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

function aprobaciones(s: SolicitudPagoControl) {
  return [
    {
      area: "administracion",
      tipo: "ADM" as const,
      aprobado: !!s.aprobadoadministracionflag,
      usuario: usuarioCorto(s.usuario_aprobadoadministracion),
      fecha: s.fecha_aprobadoadministracion,
      rechazado: !!s.rechazadoflag && s.area_rechazo === "ADM",
      pendiente: s.codigo_estado === "PENADM",
    },
    {
      area: "gerencia",
      tipo: "GER" as const,
      aprobado: !!s.aprobadogerenciaflag,
      usuario: usuarioCorto(s.usuario_aprobadogerencia),
      fecha: s.fecha_aprobadogerencia,
      rechazado: !!s.rechazadoflag && s.area_rechazo === "GER",
      pendiente: s.codigo_estado === "PENGER",
    },
  ];
}

function avisar(response: ApiResponse) {
  Swal.fire({
    icon: response.tipomensaje === "TMSGERR" ? "error" : "warning",
    text: response.mensaje || CONNECTION_ERROR_MESSAGE,
  });
}

// forzar = después de una acción o con "Actualizar"; al entrar solo si Costos no lo cargó recién
async function cargar(forzar = true) {
  if (!props.idMaster) return;
  cargando.value = true;
  const response = forzar ? await solicitudesStore.cargarPagos(props.idMaster) : await solicitudesStore.asegurarPagos(props.idMaster);
  cargando.value = false;
  if (response && hasFailed(response)) avisar(response);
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
function transferir(s: SolicitudPagoControl) {
  window.open(router.resolve({ name: "registroPagoDesdeSolicitud", params: { id: s.id } }).href, "_blank");
}

function verSalida(s: SolicitudPagoControl) {
  if (s.id_pagoegreso) window.open(`/home/FolderBanks/verPagosPorProveedor/${s.id_pagoegreso}`, "_blank");
}

function verSolicitud(s: SolicitudPagoControl) {
  idSolicitudVer.value = s.id;
  dialogVer.value = true;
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
} = useAccionesSolicitudPago(() => cargar());
// la pedida desde el reporte (Administración) solo se edita o elimina ahí
function editarSolicitudCg(s: Parameters<typeof editarSolicitud>[0]) {
  if (!avisarOrigenSolicitud(s, "cg", "editar", "pago")) void editarSolicitud(s);
}
function eliminarSolicitudCg(s: Parameters<typeof eliminarSolicitud>[0]) {
  if (!avisarOrigenSolicitud(s, "cg", "eliminar", "pago")) void eliminarSolicitud(s);
}
const puedeEditarSolicitud = computed(() => can("listControlGastos", "NUEVO") || can("solicitudesPagoBancos", "MODIFICAR"));
const puedeEliminarSolicitud = computed(() => can("listControlGastos", "ELIMINAR") || can("solicitudesPagoBancos", "MODIFICAR"));
const anuladaSolicitud = (s: SolicitudPagoAccion & { fecha_anulado?: string | null; usuario_anulado?: string | null }) => !!(s.fecha_anulado || s.usuario_anulado);
function tituloAccion(s: SolicitudPagoAccion, accion: "Editar" | "Eliminar") {
  if (tieneSalidaBancosSolicitud(s)) return "Ya está pagada en Bancos: elimine primero el movimiento";
  return `${accion} solicitud de pago${tieneAprobacionesSolicitud(s) ? " (requiere clave de administrador)" : ""}`;
}

// Botón "Acciones" de cada fila, igual que en Bancos > Solicitudes de pago
function accionesMenu(s: SolicitudPagoControl): AccionFila[] {
  const viva = !anuladaSolicitud(s);
  // la que viene del instructivo se ve con "Pago proveedor" (sin Ver solicitud)
  const lista: AccionFila[] = [
    pagosInstructivoDe(s).length
      ? {
          titulo: "Pago proveedor",
          detalle: "Abre el pago al proveedor del instructivo.",
          icono: "mdi-eye-outline",
          color: "azul",
          soloVer: true,
          accion: () => verPagoInstructivo(s),
        }
      : {
          titulo: "Ver solicitud",
          detalle: "Facturas cargadas y la solicitud de pago.",
          icono: "mdi-eye-outline",
          color: "azul",
          soloVer: true,
          accion: () => verSolicitud(s),
        },
  ];
  // factura / proforma + solicitud + Control de Gastos + soporte bancario en un solo PDF (en segundo plano)
  if (viva) {
    lista.push({
      titulo: "Imprimir Gerencia",
      detalle: "Imprime juntos la factura o proforma, la solicitud, el Control de Gastos y el soporte bancario.",
      icono: "mdi-file-pdf-box",
      color: "rojo",
      soloVer: true,
      accion: () => void imprimirGerencia(s.id),
    });
  }
  if (puedeEditarSolicitud.value && viva) {
    lista.push({
      titulo: "Editar",
      detalle: "Cambia los datos de la solicitud.",
      icono: "mdi-pencil-outline",
      color: "morado",
      deshabilitado: tieneSalidaBancosSolicitud(s),
      ayuda: tituloAccion(s, "Editar"),
      accion: () => editarSolicitudCg(s),
    });
  }
  if (puedeAprobar.value && viva && s.codigo_estado !== "RECHAZADA") {
    lista.push({
      titulo: "Rechazar / Devolver",
      detalle: "Devuelve la solicitud por datos incorrectos.",
      icono: "mdi-arrow-u-left-top",
      color: "naranja",
      deshabilitado: !puedeRechazar(s.codigo_estado, true),
      ayuda: tituloRechazar(s.codigo_estado),
      accion: () => abrirRechazo(s.id, s.codigo_estado),
    });
  }
  if (puedeEliminarSolicitud.value && viva) {
    lista.push({
      titulo: "Eliminar",
      detalle: "Elimina la solicitud de pago.",
      icono: "mdi-trash-can-outline",
      color: "rojo",
      deshabilitado: tieneSalidaBancosSolicitud(s),
      ayuda: tituloAccion(s, "Eliminar"),
      accion: () => eliminarSolicitudCg(s),
    });
  }
  return lista;
}

function abrirSoporte(s: SolicitudPagoControl) {
  solicitudSoporte.value = s;
  dialogSoporte.value = true;
}


// el monto se copia como número: 1433.64 (sin separador de miles ni moneda)
function montoNumero(valor: number | string) {
  return Number(valor || 0).toFixed(2);
}

// celular: el soporte se ve en un modal (imagen o visor PDF); en la web, otra pestaña
function abrir(url: string | null | undefined) {
  abrirArchivo(url);
}

watch(
  () => props.idMaster,
  (idMaster) => {
    void cargar(false);
    pagosInstructivoMaster.value = [];
    if (idMaster) void listarPagosInstructivo({ id_master: idMaster });
  },
  { immediate: true },
);

// Ya no se recarga sola al volver a la pestaña del navegador (era una consulta a la BD cada vez):
// si Bancos la cambió en otra pestaña, se usa el botón "Actualizar".

defineExpose({ cargar });
</script>

<template>
  <section class="solpago">
    <div class="d-flex justify-end mb-1">
      <v-btn
        size="small"
        variant="text"
        color="primary"
        prepend-icon="mdi-refresh"
        :loading="cargando"
        @click="cargar()"
      >
        Actualizar
      </v-btn>
    </div>
    <v-progress-linear
      v-if="cargando"
      indeterminate
      color="primary"
      class="mb-2"
    />

    <!-- ======================= WEB ======================= -->
    <div
      v-if="!smAndDown"
      class="solpago__tablewrap"
    >
      <table class="solpago__table">
        <thead>
          <tr>
            <th>Fecha de solicitud</th>
            <th class="solpago__fija solpago__fija--expediente">
              Expediente
            </th>
            <th class="solpago__fija solpago__fija--proveedor">
              Proveedor
            </th>
            <th class="solpago__fija solpago__fija--monto">
              Monto
            </th>
            <!-- datos para pagar: Método de pago, Banco, SWIFT (del instructivo), Beneficiario, Cuenta y N.° de Factura Comercial -->
            <th>Método de pago</th>
            <th>Banco</th>
            <th>SWIFT</th>
            <th>Beneficiario</th>
            <th>Código / N° de cuenta</th>
            <th>N.° Factura Comercial</th>
            <th class="text-center">
              Cliente Pagó
            </th>
            <th>Estado</th>
            <th class="text-center">
              Administración
              <div class="solpago__thsub">
                Aprobado por
              </div>
            </th>
            <th class="text-center">
              Gerencia
              <div class="solpago__thsub">
                Aprobado por
              </div>
            </th>
            <th>Fecha de pago</th>
            <th class="text-center">
              Soporte
            </th>
            <th class="text-center">
              Acciones
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!solicitudes.length">
            <td
              colspan="17"
              class="solpago__empty"
            >
              {{ cargando ? "Cargando solicitudes..." : "No hay solicitudes de pago registradas." }}
            </td>
          </tr>
          <tr
            v-for="s in solicitudes"
            :key="s.id"
          >
            <td class="text-no-wrap">
              {{ formatoFecha(s.fechasolicitud) }}
            </td>
            <td class="solpago__fija solpago__fija--expediente">
              <ExpedienteVarios
                tipo="pago"
                :solicitud="s"
                @actualizado="cargar()"
              >
                <span class="solpago__pill">{{ s.expediente }}</span>
                <div
                  v-if="s.correlativo"
                  class="solpago__sub"
                >
                  Corr. {{ s.correlativo }}
                </div>
              </ExpedienteVarios>
            </td>
            <td class="solpago__fija solpago__fija--proveedor">
              <div class="solpago__prov">
                <span class="solpago__provname">{{ etiquetaProveedor(s) }}</span>
                <v-btn
                  icon
                  variant="text"
                  size="x-small"
                  color="primary"
                  title="Copiar proveedor"
                  data-modo-ver="permitido"
                  @click="copiar(etiquetaProveedor(s))"
                >
                  <v-icon>mdi-content-copy</v-icon>
                </v-btn>
              </div>
            </td>
            <td class="solpago__fija solpago__fija--monto solpago__monto text-no-wrap">
              {{ formatoMonto(s.monto) }} {{ s.moneda }}
              <v-btn
                icon
                variant="text"
                size="x-small"
                color="primary"
                title="Copiar monto"
                aria-label="Copiar monto"
                data-modo-ver="permitido"
                @click="copiar(montoNumero(s.monto))"
              >
                <v-icon>mdi-content-copy</v-icon>
              </v-btn>
            </td>
            <td>{{ s.tipopago }}</td>
            <td class="font-weight-bold">
              {{ s.banco || "—" }}
            </td>
            <td>
              <div
                v-if="instructivoDe(s)?.codigo_swift"
                class="solpago__cuenta"
              >
                <span>{{ instructivoDe(s)?.codigo_swift }}</span>
                <v-btn
                  icon
                  variant="text"
                  size="x-small"
                  color="primary"
                  title="Copiar"
                  :aria-label="'Copiar código SWIFT'"
                  data-modo-ver="permitido"
                  @click="copiar(instructivoDe(s)?.codigo_swift ?? null)"
                >
                  <v-icon>mdi-content-copy</v-icon>
                </v-btn>
              </div>
              <span v-else>—</span>
            </td>
            <td>
              <div
                v-if="beneficiarioDe(s)"
                class="solpago__cuenta"
              >
                <span>{{ beneficiarioDe(s) }}</span>
                <v-btn
                  icon
                  variant="text"
                  size="x-small"
                  color="primary"
                  title="Copiar"
                  :aria-label="'Copiar beneficiario'"
                  data-modo-ver="permitido"
                  @click="copiar(beneficiarioDe(s))"
                >
                  <v-icon>mdi-content-copy</v-icon>
                </v-btn>
              </div>
              <span v-else>—</span>
            </td>
            <td>
              <div class="solpago__cuenta">
                <span>{{ cuentaOCodigo(s) || "—" }}</span>
                <v-btn
                  v-if="cuentaOCodigo(s)"
                  icon
                  variant="text"
                  size="x-small"
                  color="primary"
                  title="Copiar"
                  data-modo-ver="permitido"
                  @click="copiar(cuentaOCodigo(s))"
                >
                  <v-icon>mdi-content-copy</v-icon>
                </v-btn>
              </div>
            </td>
            <td>
              <div
                v-if="instructivoDe(s)?.nro_factura"
                class="solpago__cuenta"
              >
                <span>{{ instructivoDe(s)?.nro_factura }}</span>
                <v-btn
                  icon
                  variant="text"
                  size="x-small"
                  color="primary"
                  title="Copiar"
                  :aria-label="'Copiar N.° de factura comercial'"
                  data-modo-ver="permitido"
                  @click="copiar(instructivoDe(s)?.nro_factura ?? null)"
                >
                  <v-icon>mdi-content-copy</v-icon>
                </v-btn>
              </div>
              <span v-else>—</span>
            </td>
            <td class="text-center">
              <!-- varios expedientes: cada uno tiene su "Cliente Pagó" en Ver Detalle -->
              <span v-if="tieneVariosExpedientes(s)">-</span>
              <ClientePagoChip
                v-else
                :estado="s.cliente_pago"
              />
            </td>
            <td>
              <v-tooltip location="top">
                <template #activator="{ props: tip }">
                  <span
                    v-bind="tip"
                    class="solpago__chip"
                    :class="`solpago__chip--${s.codigo_estado}`"
                  >{{ s.estado }}</span>
                </template>
                <div>Solicitado: {{ s.usuario_solicitud || "—" }} · {{ s.fechasolicitud }}</div>
                <div v-if="s.aprobadoadministracionflag">
                  Administración: {{ usuarioCorto(s.usuario_aprobadoadministracion) }} · {{ s.fecha_aprobadoadministracion }}
                </div>
                <div v-if="s.aprobadogerenciaflag">
                  Gerencia: {{ usuarioCorto(s.usuario_aprobadogerencia) }} · {{ s.fecha_aprobadogerencia }}
                </div>
                <div v-if="s.pagadoflag">
                  Pago registrado: {{ s.usuario_pagado }} · {{ s.fecha_registropago }}
                </div>
              </v-tooltip>
              <SolicitudOrigenNota
                v-if="s.multiexpedienteflag"
                origen="adm"
                tipo="pago"
              />
            </td>
            <td
              v-for="a in aprobaciones(s)"
              :key="a.area"
              class="solpago__aprob text-center"
            >
              <template v-if="a.aprobado">
                <div class="solpago__aprobuser">
                  {{ a.usuario || "—" }}
                </div>
                <span class="solpago__aprobfecha">{{ formatoFecha(a.fecha) }}<template v-if="horaDe(a.fecha)"><br>{{ horaDe(a.fecha) }}</template></span>
              </template>
              <div
                v-else-if="a.rechazado"
                class="solpago__rechazo"
                :title="s.motivo_rechazo ? `Motivo: ${s.motivo_rechazo}` : ''"
              >
                <span class="solpago__rechazotag">Rechazado</span>
                <div class="solpago__aprobuser">
                  {{ usuarioCorto(s.usuario_rechazo) || "—" }}
                </div>
                <span class="solpago__aprobfecha solpago__aprobfecha--rechazo">{{ formatoFecha(s.fecha_rechazo ?? null) }}<template v-if="horaDe(s.fecha_rechazo ?? null)"><br>{{ horaDe(s.fecha_rechazo ?? null) }}</template></span>
              </div>
              <v-btn
                v-else-if="a.pendiente && puedeAprobar && tienePerfilRevision(a.tipo)"
                size="small"
                :color="a.tipo === 'ADM' ? 'deep-purple' : 'amber-darken-3'"
                variant="tonal"
                class="solpago__revisar"
                :loading="revisando === s.id"
                @click="aprobar(s, a.tipo)"
              >
                Aprobar
              </v-btn>
              <span v-else>—</span>
            </td>
            <td class="text-center text-no-wrap">
              {{ s.pagadoflag ? formatoFecha(s.fechapago) : "—" }}
            </td>
            <td class="text-center">
              <div
                v-if="s.pagadoflag"
                class="solpago__soporte"
              >
                <span class="d-inline-flex align-center">
                  <v-btn
                    icon
                    variant="text"
                    size="small"
                    color="primary"
                    title="Ver soporte de pago"
                    data-modo-ver="permitido"
                    @click="abrir(s.soporte_path)"
                  >
                    <v-icon>mdi-file-eye-outline</v-icon>
                  </v-btn>
                  <v-btn
                    icon
                    variant="text"
                    size="small"
                    color="primary"
                    title="Descargar soporte de pago"
                    aria-label="Descargar soporte de pago"
                    data-modo-ver="permitido"
                    @click="descargarArchivo(s.soporte_path, s.soporte_nombre)"
                  >
                    <v-icon>mdi-download</v-icon>
                  </v-btn>
                  <!-- ya se pagó: el soporte solo se elimina con la clave del Super administrador -->
                  <v-btn
                    v-if="puedeEliminarSolicitud && !s.id_pagoegreso && !anuladaSolicitud(s)"
                    icon
                    variant="text"
                    size="small"
                    color="error"
                    title="Eliminar soporte de pago (requiere clave del Super administrador)"
                    aria-label="Eliminar soporte de pago"
                    :loading="eliminandoSoporte === s.id"
                    @click="eliminarSoporte(s)"
                  >
                    <v-icon>mdi-trash-can-outline</v-icon>
                  </v-btn>
                </span>
                <SoporteHoras
                  :subido="s.fecha_registropago"
                  :aviso="s.fecha_aviso_soporte"
                />
                <!-- con el soporte cargado ya se puede registrar el pago en Bancos -->
                <button
                  v-if="s.id_pagoegreso"
                  type="button"
                  class="solpago__salida"
                  title="Ver la salida registrada en Bancos"
                  data-modo-ver="permitido"
                  @click="verSalida(s)"
                >
                  <v-icon
                    size="16"
                    :color="editadoEnBancos(s) ? 'warning' : 'success'"
                  >
                    {{ editadoEnBancos(s) ? "mdi-pencil-circle" : "mdi-check-decagram" }}
                  </v-icon>
                  {{ operacionBanco(s, "Salida", s.numerooperacion_pago) }}
                </button>
                <v-btn
                  v-else-if="puedeTransferir"
                  size="small"
                  color="success"
                  variant="flat"
                  prepend-icon="mdi-bank-transfer-out"
                  :loading="procesando === s.id"
                  @click="transferir(s)"
                >
                  REGISTRAR EN BANCO
                </v-btn>
              </div>
              <v-btn
                v-else
                icon
                variant="text"
                size="small"
                color="primary"
                :disabled="s.codigo_estado !== 'LISTO' || !puedeAprobar"
                title="Subir soporte de pago"
                @click="abrirSoporte(s)"
              >
                <v-icon>mdi-file-upload-outline</v-icon>
              </v-btn>
            </td>
            <td class="text-center">
              <div class="solpago__acciones">
                <v-btn
                  v-if="s.codigo_estado === 'RECHAZADA'"
                  size="small"
                  variant="outlined"
                  rounded="lg"
                  color="error"
                  prepend-icon="mdi-comment-alert-outline"
                  class="solpago__motivo"
                  data-modo-ver="permitido"
                  @click="motivoDe(s)"
                >
                  Ver motivo
                </v-btn>
                <AccionesMenu
                  :acciones="accionesMenu(s)"
                  :cargando="eliminandoSolicitud === s.id"
                  :guard-modo-ver="guardModoVer"
                />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- ======================= MÓVIL ======================= -->
    <SolicitudesPagoMovil
      v-else
      :items="solicitudesMovil"
      :cargando="cargando"
      :puede-aprobar="puedeAprobar"
      :puede-transferir="puedeTransferir"
      :puede-editar="puedeEditarSolicitud"
      :puede-eliminar="puedeEliminarSolicitud"
      :procesando="procesando"
      :revisando="revisando"
      :eliminando="eliminandoSolicitud"
      :eliminando-soporte="eliminandoSoporte"
      nota-origen
      @aprobar="(sol, tipo) => aprobar(sol as SolicitudPagoControl, tipo)"
      @rechazar="(sol) => abrirRechazo(sol.id, sol.codigo_estado)"
      @ver-rechazo="(sol) => motivoDe(sol as SolicitudPagoControl)"
      @eliminar-soporte="eliminarSoporte"
      @actualizado="cargar()"
      @subir-soporte="(sol) => abrirSoporte(sol as SolicitudPagoControl)"
      @transferir="(sol) => transferir(sol as SolicitudPagoControl)"
      @ver-salida="(sol) => verSalida(sol as SolicitudPagoControl)"
      @editar="editarSolicitudCg"
      @eliminar="eliminarSolicitudCg"
      @ver="(sol) => verSolicitud(sol as SolicitudPagoControl)"
      @ver-pago-instructivo="(sol) => verPagoInstructivo(sol as SolicitudPagoControl)"
      @ver-datos-bancarios="(sol) => verPagoInstructivo(sol as SolicitudPagoControl, true)"
    >
      <template #vacio>
        No hay solicitudes de pago en este expediente. Se crean con <b>Solicitar</b> en Costos.
      </template>
    </SolicitudesPagoMovil>

    <div class="solpago__note">
      <v-icon color="primary">
        mdi-information-outline
      </v-icon>
      Al registrar el soporte de pago, será obligatorio ingresar la fecha de pago.
    </div>

    <SolicitudPagoEditarDialog
      v-model="dialogEditarSolicitud"
      :solicitud="solicitudEditar"
      :admin="adminEditar"
      @guardado="cargar()"
    />
    <RechazarSolicitudDialog
      v-model="dialogRechazo"
      :solicitud="rechazoSel"
      tipo="PAGO"
      ruta="solicitud_pago_rechazar"
      @rechazado="cargar()"
    />
    <PagoProveedorInstructivoDialog
      v-model="dialogPagoInstructivo"
      :pagos="pagosInstructivoVer"
      :cargando="cargandoPagoInstructivo"
      :solo-datos-bancarios="soloDatosBancarios"
    />
    <SolicitudPagoVerDialog
      v-model="dialogVer"
      :id-solicitud="idSolicitudVer"
    />

    <SoportePagoDialog
      v-model="dialogSoporte"
      :solicitud="solicitudSoporte"
      @guardado="cargar"
    />
  </section>
</template>

<style scoped>
.solpago {
  --sp-primary: #1e3a8a;
  --sp-accent: #1e5bd8;
  --sp-surface: #ffffff;
  --sp-soft: #eef4ff;
  --sp-border: #dbe5f5;
  --sp-text: #1f2a44;
  --sp-muted: #5b6b86;
  --sp-green-bg: #d9f7e1;
  --sp-green-fg: #166534;
  --sp-green: #22c55e;
  --sp-amber-bg: #fdf0c4;
  --sp-amber-fg: #7a5a00;
  --sp-amber: #f5c518;
  --sp-purple-bg: #ece2fc;
  --sp-purple-fg: #5b21b6;
  --sp-purple: #8b5cf6;
  --sp-blue-bg: #dbeafe;
  --sp-blue-fg: #1e40af;
  --sp-red-bg: #fde2e2;
  --sp-red-fg: #b42318;
  --sp-red: #ef4444;
  /* sin tarjeta contenedora: solo la tabla y el aviso */
  color: var(--sp-text);
}
.solpago__tablewrap {
  overflow-x: auto;
  border-radius: 14px;
  border: 1px solid var(--sp-border);
  background: var(--sp-surface);
  box-shadow: 0 4px 16px rgba(30, 58, 138, 0.06);
  /* barra de scroll horizontal siempre visible y sin tapar la última fila */
  padding-bottom: 4px;
}
/* Firefox (en Chrome, scrollbar-color anularía los estilos ::-webkit-scrollbar) */
@supports not selector(::-webkit-scrollbar) {
  .solpago__tablewrap {
    scrollbar-color: #1e5bd8 #e7efff;
  }
}
.solpago__tablewrap::-webkit-scrollbar {
  height: 12px;
}
.solpago__tablewrap::-webkit-scrollbar-track {
  border-radius: 0 0 14px 14px;
  background: #e7efff;
}
.solpago__tablewrap::-webkit-scrollbar-thumb {
  border: 2px solid #e7efff;
  border-radius: 999px;
  background: #1e5bd8;
}
.solpago__tablewrap::-webkit-scrollbar-thumb:hover {
  background: #0b3d91;
}
.solpago__table {
  width: 100%;
  /* con "collapse" las columnas fijas pierden sus bordes al desplazar */
  border-collapse: separate;
  border-spacing: 0;
  font-size: 0.85rem;
}
.solpago__table th {
  background: #e7efff;
  color: var(--sp-primary);
  font-weight: 700;
  text-align: center;
  padding: 10px 8px;
  white-space: nowrap;
}
.solpago__table td {
  text-align: center;
  padding: 8px;
  border-top: 1px solid #edf1f8;
  vertical-align: middle;
}
/* al desplazar a la derecha quedan fijas Expediente, Proveedor y Monto (la fecha se va), igual que en Bancos */
.solpago__table .solpago__fija {
  position: sticky;
  z-index: 1;
}
.solpago__table td.solpago__fija {
  background: var(--sp-surface);
}
.solpago__table th.solpago__fija {
  z-index: 2;
}
.solpago__table .solpago__fija--expediente {
  left: 0;
  width: 160px;
  min-width: 160px;
  max-width: 160px;
}
.solpago__table .solpago__fija--proveedor {
  left: 160px;
  width: 170px;
  min-width: 170px;
  max-width: 170px;
}
.solpago__table .solpago__fija--monto {
  left: 330px;
  width: 160px;
  min-width: 160px;
  max-width: 160px;
  border-right: 1px solid var(--sp-border);
  box-shadow: 6px 0 8px -6px rgba(30, 58, 138, 0.25);
}
.solpago__table tbody tr:hover td {
  background: #f8fbff;
}
.solpago__empty {
  text-align: center;
  color: var(--sp-muted);
  padding: 28px 12px !important;
}
.solpago__pill {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 8px;
  background: #e9eef8;
  color: var(--sp-text);
  font-size: 0.82rem;
  font-weight: 600;
  white-space: nowrap;
}
.solpago__sub {
  margin-top: 2px;
  font-size: 0.75rem;
  color: var(--sp-muted);
  white-space: nowrap;
}
.solpago__prov {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 2px;
}
.solpago__provname {
  min-width: 0;
  overflow-wrap: anywhere;
  font-weight: 700;
  color: var(--sp-primary);
}
.solpago__soporte {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.solpago__salida {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border: 0;
  border-radius: 999px;
  background: rgba(46, 160, 67, 0.12);
  color: #1f7a35;
  font-weight: 600;
  font-size: 0.8rem;
  white-space: nowrap;
  cursor: pointer;
}

.solpago__aprob {
  font-size: 0.8rem;
  line-height: 1.5;
}
.solpago__rechazotag {
  display: inline-block;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--sp-red-bg);
  color: var(--sp-red-fg);
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
}
.solpago__aprobfecha--rechazo {
  background: var(--sp-red-bg);
  color: var(--sp-red-fg);
}
.solpago__thsub {
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--sp-muted);
}
.solpago__aprobuser {
  font-weight: 600;
  white-space: nowrap;
}
.solpago__aprobfecha {
  display: inline-block;
  margin-top: 2px;
  padding: 2px 10px;
  border-radius: 8px;
  line-height: 1.3;
  text-align: center;
  background: #e7efff;
  color: var(--sp-primary);
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
}
.solpago__monto {
  font-weight: 700;
  white-space: nowrap;
}
.solpago__cuenta {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 2px;
  white-space: nowrap;
}
.solpago__chip {
  display: inline-block;
  padding: 4px 12px;
  border-radius: 8px;
  font-weight: 700;
  font-size: 0.82rem;
  white-space: nowrap;
}
.solpago__chip--LISTO {
  background: var(--sp-green-bg);
  color: var(--sp-green-fg);
}
.solpago__chip--PENGER {
  background: var(--sp-amber-bg);
  color: var(--sp-amber-fg);
}
.solpago__chip--PENADM {
  background: var(--sp-purple-bg);
  color: var(--sp-purple-fg);
}
.solpago__chip--RECHAZADA {
  background: var(--sp-red-bg);
  color: var(--sp-red-fg);
}
.solpago__chip--PAGADO {
  background: var(--sp-blue-bg);
  color: var(--sp-blue-fg);
}
.solpago__note {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 16px;
  padding: 12px 16px;
  border-radius: 12px;
  background: var(--sp-soft);
  border: 1px solid var(--sp-border);
  font-size: 0.92rem;
}

/* acciones de la fila */
.solpago__motivo {
  min-width: 0;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: none;
}
.solpago__acciones {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  white-space: nowrap;
}
</style>
