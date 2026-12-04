<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useDisplay } from "vuetify";
import Swal from "sweetalert2";
import axios from "@/api/http";
import { useFilesStore } from "@/stores/files";
import { abrirArchivo } from "@/composables/useVisorArchivo";
import { archivoDe, type ArchivoPago, type PagoProveedorInstructivo } from "@/composables/usePagoProveedorInstructivo";
import { currencyFormat } from "@/utils/cotizacion";
import { shortDate } from "@/utils/dates";
import { generateIdempotencyKey } from "@/utils/idempotencia";

// "Pago a Proveedores" de una cotización aprobada: elegir "Ver Pagos Hechos" o "Ingresar Nuevo Pago".
// "Pagos Hechos al Proveedor(es)": una fila por pago, con sus documentos (ver / reemplazar) y el historial de ediciones.
// Solo se editan los documentos, y solo sin solicitud o con la solicitud rechazada: al editar vuelve a "Solicitado".
interface PagoAdicional {
  id: number;
  numero: number;
  id_correlativo: number;
}
interface EstadoPago {
  id_pago: number;
  fecha_solicitud: string | null;
  solicitud_pago: string | null;
  estado_pago: string | null;
  pago_editable: boolean;
  solicitud_cobro: string | null;
  estado_cobro: string | null;
  cobro_editable: boolean;
  historial: { fecha: string; descripcion: string; usuario: string | null; documento: string }[];
}
type ClaveDocumento = "CLIENTE" | "PAGO" | "FACTURA" | "BANCOS";

const DOCUMENTOS: { clave: ClaveDocumento; titulo: string; nombre: string; multiple: boolean }[] = [
  { clave: "CLIENTE", titulo: "Pago del Cliente", nombre: "el pago del cliente", multiple: true },
  { clave: "PAGO", titulo: "Pago al Proveedor", nombre: "el pago al proveedor", multiple: false },
  { clave: "FACTURA", titulo: "Factura del Proveedor", nombre: "la factura del proveedor", multiple: false },
  { clave: "BANCOS", titulo: "Datos Bancarios", nombre: "los datos bancarios", multiple: false },
];
const MAX_MB = 10;

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    quoteId: number | string;
    idMaster?: number | string | null;
    puedeEditar?: boolean;
    puedeIngresar?: boolean;
  }>(),
  { idMaster: null, puedeEditar: false, puedeIngresar: false },
);
const emit = defineEmits<{
  "update:modelValue": [valor: boolean];
  nuevoPago: [];
}>();

const URL = import.meta.env.VITE_URL_MAIN;
const { smAndDown } = useDisplay();
const filesStore = useFilesStore();
const abierto = computed({
  get: () => props.modelValue,
  set: (valor: boolean) => emit("update:modelValue", valor),
});
const vista = ref<"menu" | "pagos">("menu");
const cargando = ref(false);
const pagosAdicionales = ref<PagoAdicional[]>([]);
const pagosProveedor = ref<PagoProveedorInstructivo[]>([]);
const estados = ref<Map<number, EstadoPago>>(new Map());
const filtroProveedor = ref<number | null>(null);
const modoEditar = ref(false);
const guardando = ref<string | null>(null);
const inputArchivo = ref<HTMLInputElement | null>(null);
const pendiente = ref<{ pago: PagoProveedorInstructivo; doc: (typeof DOCUMENTOS)[number] } | null>(null);
const bloqueo = ref<{ titulo: string; texto: string; codigo: string; estado: string } | null>(null);
let llave = generateIdempotencyKey();

watch(abierto, (valor) => {
  if (valor) {
    vista.value = "menu";
    modoEditar.value = false;
  }
});

async function cargar() {
  cargando.value = true;
  try {
    const [adicionales, proveedor] = await Promise.all([
      axios
        .get<{ estadoflag?: boolean; data?: PagoAdicional[] }>(`${URL}quote_pagos_adicionales`, { params: { id_quote: props.quoteId } })
        .then(({ data }) => (data.estadoflag ? (data.data ?? []) : []))
        .catch(() => [] as PagoAdicional[]),
      Number(props.idMaster) > 0
        ? axios
          .get<{ estadoflag?: boolean; data?: PagoProveedorInstructivo[] }>(`${URL}pago_proveedor_instructivo`, {
            params: { id_master: props.idMaster },
          })
          .then(({ data }) => (data.estadoflag ? (data.data ?? []) : []))
          .catch(() => [] as PagoProveedorInstructivo[])
        : Promise.resolve([] as PagoProveedorInstructivo[]),
    ]);
    pagosAdicionales.value = adicionales;
    pagosProveedor.value = proveedor.filter((pago) => String(pago.id_quote) === String(props.quoteId));
    await cargarEstados();
    if (filtroProveedor.value && !proveedores.value.some((p) => p.value === filtroProveedor.value)) filtroProveedor.value = null;
  } finally {
    cargando.value = false;
  }
}
async function cargarEstados() {
  const ids = pagosProveedor.value.map((p) => p.id);
  if (!ids.length) {
    estados.value = new Map();
    return;
  }
  const lista = await axios
    .get<{ estadoflag?: boolean; data?: EstadoPago[] }>(`${URL}pago_proveedor_documentos`, { params: { ids: ids.join(",") } })
    .then(({ data }) => (data.estadoflag ? (data.data ?? []) : []))
    .catch(() => [] as EstadoPago[]);
  estados.value = new Map(lista.filter((e) => e.id_pago).map((e) => [Number(e.id_pago), e]));
}
defineExpose({ cargar });

// N° de pago: 1 = el del instructivo con el que se aprobó; los demás, los "nuevos pagos" (por correlativo)
const numeroPorCorrelativo = computed(() => new Map(pagosAdicionales.value.map((p) => [Number(p.id_correlativo), p.numero])));
const numeroPago = (pago: PagoProveedorInstructivo) => numeroPorCorrelativo.value.get(Number(pago.id_correlativo ?? 0)) ?? 1;

const proveedores = computed(() => {
  const vistos = new Map<number, string>();
  for (const pago of pagosProveedor.value) vistos.set(pago.id_proveedor, pago.proveedor);
  return [...vistos.entries()].map(([value, title]) => ({ value, title }));
});
const filas = computed(() =>
  pagosProveedor.value
    .filter((pago) => !filtroProveedor.value || pago.id_proveedor === filtroProveedor.value)
    .sort((a, b) => numeroPago(a) - numeroPago(b) || a.id - b.id),
);

function archivosDe(pago: PagoProveedorInstructivo, clave: ClaveDocumento): ArchivoPago[] {
  const d = pago.datos ?? {};
  const valores =
    clave === "CLIENTE"
      ? Array.isArray(d.comprobantesPagoCliente)
        ? (d.comprobantesPagoCliente as unknown[])
        : [d.comprobantePagoCliente]
      : [clave === "PAGO" ? d.comprobantePago : clave === "FACTURA" ? d.facturaPago : d.capturaDatosBancarios];
  return valores.map(archivoDe).filter((a): a is ArchivoPago => !!a);
}
function verPrimero(pago: PagoProveedorInstructivo, clave: ClaveDocumento) {
  const archivo = archivosDe(pago, clave)[0];
  if (archivo) abrirArchivo(archivo.ruta, archivo.name);
}
const fechaTexto = (pago: PagoProveedorInstructivo) => {
  const fecha = estados.value.get(Number(pago.id))?.fecha_solicitud || pago.fecha || "";
  return fecha ? shortDate(fecha.slice(0, 10)) : "—";
};
const montoTexto = (pago: PagoProveedorInstructivo) =>
  `${pago.moneda || "USD"} ${currencyFormat(Number(pago.monto ?? 0))}`;

function verPagos() {
  vista.value = "pagos";
  void cargar();
}
function ingresarNuevo() {
  abierto.value = false;
  emit("nuevoPago");
}

// Lápiz: el pago del cliente depende de la solicitud de cobro; los demás, de la solicitud de pago
function editarDocumento(pago: PagoProveedorInstructivo, doc: (typeof DOCUMENTOS)[number]) {
  const estado = estados.value.get(Number(pago.id));
  if (!estado) {
    void Swal.fire({ icon: "warning", text: "No pudimos revisar el estado de las solicitudes. Recarga e inténtalo de nuevo." });
    return;
  }
  const esCobro = doc.clave === "CLIENTE";
  const editable = esCobro ? estado.cobro_editable : estado.pago_editable;
  if (!editable) {
    bloqueo.value = {
      titulo: `No se puede editar ${doc.nombre}`,
      texto: esCobro
        ? "La solicitud de cobro está pendiente. Solo se edita cuando fue rechazada."
        : "La solicitud de pago está pendiente. Solo se edita cuando fue rechazada.",
      codigo: (esCobro ? estado.solicitud_cobro : estado.solicitud_pago) ?? "",
      estado: (esCobro ? estado.estado_cobro : estado.estado_pago) ?? "",
    };
    return;
  }
  pendiente.value = { pago, doc };
  if (inputArchivo.value) {
    inputArchivo.value.multiple = doc.multiple;
    inputArchivo.value.click();
  }
}

async function alElegir(event: Event) {
  const input = event.target as HTMLInputElement;
  const elegidos = [...(input.files ?? [])];
  input.value = "";
  const actual = pendiente.value;
  pendiente.value = null;
  if (!actual || !elegidos.length) return;
  const invalido = elegidos.find(
    (a) => !(a.type === "application/pdf" || a.type.startsWith("image/")) || a.size > MAX_MB * 1024 * 1024,
  );
  if (invalido) {
    void Swal.fire({ icon: "warning", title: "Archivo no válido", text: `«${invalido.name}» debe ser PDF o imagen de hasta ${MAX_MB} MB.` });
    return;
  }
  const estado = estados.value.get(Number(actual.pago.id));
  const esCobro = actual.doc.clave === "CLIENTE";
  const solicitud = esCobro ? estado?.solicitud_cobro : estado?.solicitud_pago;
  const { isConfirmed } = await Swal.fire({
    icon: "question",
    title: `¿Reemplazar ${actual.doc.nombre}?`,
    html:
      `Proveedor: <b>${actual.pago.proveedor}</b><br>Archivo${elegidos.length > 1 ? "s" : ""} nuevo${elegidos.length > 1 ? "s" : ""}: <b>${elegidos.map((a) => a.name).join(", ")}</b>` +
      (solicitud ? `<br><br>La solicitud <b>${solicitud}</b> volverá a <b>Solicitado</b>.` : "") +
      "<br>El cambio queda en el historial.",
    showCancelButton: true,
    confirmButtonText: "Sí, reemplazar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#1e5bd8",
    reverseButtons: true,
  });
  if (!isConfirmed) return;
  guardando.value = `${actual.pago.id}-${actual.doc.clave}`;
  void Swal.fire({ title: "Subiendo y guardando el documento…", allowOutsideClick: false, didOpen: () => Swal.showLoading() });
  try {
    const archivos: { id: number; ruta: string; name: string }[] = [];
    for (const archivo of elegidos) {
      const error = await filesStore._uploadFile(archivo);
      if (error || !filesStore.payPath) {
        void Swal.fire({ icon: "error", text: error || `No pudimos subir «${archivo.name}». Intenta de nuevo.` });
        return;
      }
      archivos.push({ id: Number(filesStore.payPath), ruta: filesStore.datosPath?.ruta || "", name: archivo.name });
    }
    const { data } = await axios
      .put(
        `${URL}pago_proveedor_documento/${actual.pago.id}`,
        { documento: actual.doc.clave, archivos },
        { headers: { "idempotency-key": llave } },
      )
      .catch((error) => ({ data: error?.response?.data }));
    llave = generateIdempotencyKey();
    const fila = data?.data?.[0];
    if (!data?.estadoflag || !fila?.estadoflag) {
      void Swal.fire({ icon: "warning", text: fila?.mensaje || data?.mensaje || "No se pudo guardar el documento." });
      return;
    }
    await cargar();
    void Swal.fire({ icon: "success", title: "Documento actualizado", text: fila.mensaje || "", timer: 3500 });
  } catch (error) {
    console.error(error);
    void Swal.fire({ icon: "error", text: "No se pudo guardar el documento. Inténtalo nuevamente." });
  } finally {
    guardando.value = null;
  }
}
</script>

<template>
  <v-dialog
    v-model="abierto"
    :fullscreen="smAndDown"
    :max-width="vista === 'menu' ? 720 : 1280"
    scrollable
  >
    <v-card class="pp">
      <div class="pp__head">
        <span class="pp__head-icon"><v-icon size="26">{{ vista === "menu" ? "mdi-credit-card-outline" : "mdi-file-document-check-outline" }}</v-icon></span>
        <span class="pp__head-sep" />
        <span class="pp__head-title">{{ vista === "menu" ? "Pago a Proveedores" : "Pagos Hechos al Proveedor(es)" }}</span>
        <v-spacer />
        <v-btn
          v-if="vista === 'pagos'"
          variant="text"
          prepend-icon="mdi-arrow-left"
          class="pp__accion"
          @click="vista = 'menu'"
        >
          Volver
        </v-btn>
        <v-btn
          icon="mdi-close"
          variant="tonal"
          size="small"
          aria-label="Cerrar"
          @click="abierto = false"
        />
      </div>

      <!-- MENÚ -->
      <v-card-text
        v-if="vista === 'menu'"
        class="pp__menu"
      >
        <button
          type="button"
          class="pp-opcion pp-opcion--ver"
          @click="verPagos"
        >
          <v-icon size="44">
            mdi-file-clock-outline
          </v-icon>
          <span class="pp-opcion__sep" />
          <span class="pp-opcion__texto">Ver Pagos Hechos</span>
        </button>
        <button
          v-if="puedeIngresar"
          type="button"
          class="pp-opcion pp-opcion--nuevo"
          @click="ingresarNuevo"
        >
          <v-icon size="44">
            mdi-credit-card-plus-outline
          </v-icon>
          <span class="pp-opcion__sep" />
          <span class="pp-opcion__texto pp-opcion__texto--btn">Ingresar Nuevo Pago</span>
        </button>
      </v-card-text>

      <!-- PAGOS HECHOS -->
      <template v-else>
        <v-card-text class="pp__body">
          <div class="pp-filtro">
            <label class="pp-filtro__label">Proveedor</label>
            <v-autocomplete
              v-model="filtroProveedor"
              :items="proveedores"
              placeholder="Todos los proveedores"
              density="compact"
              variant="outlined"
              hide-details
              clearable
              prepend-inner-icon="mdi-magnify"
              no-data-text="No hay proveedores con ese nombre"
              class="pp-filtro__select"
            />
            <span
              v-if="modoEditar"
              class="pp-filtro__aviso"
            >
              <v-icon size="18">mdi-pencil-outline</v-icon>
              Usa el lápiz para reemplazar un documento. Solo se editan los pagos sin solicitud o con la solicitud rechazada.
            </span>
          </div>

          <div
            v-if="cargando"
            class="pp__vacio"
          >
            <v-progress-circular
              indeterminate
              color="primary"
              size="28"
            />
            Cargando los pagos…
          </div>
          <div
            v-else-if="!filas.length"
            class="pp__vacio pp__vacio--col"
          >
            <v-icon
              size="40"
              color="grey"
            >
              mdi-credit-card-off-outline
            </v-icon>
            {{ pagosProveedor.length ? "Ese proveedor no tiene pagos." : "Esta cotización aún no tiene pagos a proveedores." }}
          </div>

          <div
            v-else
            class="pp-tabla"
          >
            <div class="pp-tabla__cab">
              <span>#</span>
              <span>Proveedor</span>
              <span>Fecha de Solicitud</span>
              <span>Monto de Pago</span>
              <span>N.º de Pago</span>
              <span
                v-for="doc in DOCUMENTOS"
                :key="doc.clave"
                class="pp-tabla__centro"
              >{{ doc.titulo }}</span>
            </div>
            <template
              v-for="(pago, i) in filas"
              :key="pago.id"
            >
              <div class="pp-fila">
                <span
                  class="pp-fila__num"
                  data-label="#"
                >{{ i + 1 }}</span>
                <span
                  class="pp-fila__proveedor"
                  data-label="Proveedor"
                >{{ pago.proveedor }}</span>
                <span data-label="Fecha de Solicitud">{{ fechaTexto(pago) }}</span>
                <span
                  class="pp-fila__monto"
                  data-label="Monto de Pago"
                >{{ montoTexto(pago) }}</span>
                <span data-label="N.º de Pago"><span class="pp-chip">Pago {{ numeroPago(pago) }}</span></span>
                <span
                  v-for="doc in DOCUMENTOS"
                  :key="doc.clave"
                  class="pp-doc"
                  :data-label="doc.titulo"
                >
                  <template v-if="archivosDe(pago, doc.clave).length === 1">
                    <v-btn
                      variant="tonal"
                      color="primary"
                      size="small"
                      prepend-icon="mdi-eye-outline"
                      class="pp__accion"
                      :title="`Ver ${archivosDe(pago, doc.clave)[0]?.name ?? ''}`"
                      @click="verPrimero(pago, doc.clave)"
                    >
                      Ver
                    </v-btn>
                  </template>
                  <v-menu v-else-if="archivosDe(pago, doc.clave).length > 1">
                    <template #activator="{ props: menu }">
                      <v-btn
                        v-bind="menu"
                        variant="tonal"
                        color="primary"
                        size="small"
                        prepend-icon="mdi-eye-outline"
                        class="pp__accion"
                      >
                        Ver ({{ archivosDe(pago, doc.clave).length }})
                      </v-btn>
                    </template>
                    <v-list density="compact">
                      <v-list-item
                        v-for="(archivo, k) in archivosDe(pago, doc.clave)"
                        :key="k"
                        prepend-icon="mdi-eye-outline"
                        :title="archivo.name"
                        @click="abrirArchivo(archivo.ruta, archivo.name)"
                      />
                    </v-list>
                  </v-menu>
                  <span
                    v-else
                    class="pp-doc__sin"
                  >Sin archivo</span>
                  <v-btn
                    v-if="modoEditar"
                    icon="mdi-pencil-outline"
                    variant="text"
                    color="orange-darken-2"
                    size="small"
                    :loading="guardando === `${pago.id}-${doc.clave}`"
                    :title="`Reemplazar ${doc.nombre}`"
                    :aria-label="`Reemplazar ${doc.nombre}`"
                    @click="editarDocumento(pago, doc)"
                  />
                </span>
              </div>
              <div
                v-if="estados.get(Number(pago.id))?.historial?.length"
                class="pp-historial"
              >
                <div class="pp-historial__titulo">
                  <v-icon size="18">
                    mdi-history
                  </v-icon>
                  Se han realizado ediciones
                </div>
                <div class="pp-historial__cab">
                  <span>Fecha</span>
                  <span>Descripción</span>
                  <span>Usuario</span>
                </div>
                <div
                  v-for="(h, k) in estados.get(Number(pago.id))!.historial"
                  :key="k"
                  class="pp-historial__fila"
                >
                  <span data-label="Fecha">{{ shortDate(h.fecha.slice(0, 10)) }} {{ h.fecha.slice(11, 16) }}</span>
                  <span data-label="Descripción">{{ h.descripcion }}</span>
                  <span data-label="Usuario">{{ h.usuario || "—" }}</span>
                </div>
              </div>
            </template>
          </div>
        </v-card-text>
        <div class="pp__pie">
          <v-btn
            v-if="puedeEditar && filas.length"
            :color="modoEditar ? 'grey-darken-1' : 'orange-darken-2'"
            variant="flat"
            :prepend-icon="modoEditar ? 'mdi-check' : 'mdi-pencil-outline'"
            class="pp__accion"
            @click="modoEditar = !modoEditar"
          >
            {{ modoEditar ? "Terminar edición" : "Editar" }}
          </v-btn>
          <v-btn
            v-if="puedeIngresar"
            color="success"
            variant="flat"
            prepend-icon="mdi-credit-card-plus-outline"
            class="pp__accion"
            @click="ingresarNuevo"
          >
            Ingresar Nuevo Pago
          </v-btn>
        </div>
      </template>
      <input
        ref="inputArchivo"
        type="file"
        accept=".pdf,image/*"
        hidden
        @change="alElegir"
      >
    </v-card>
  </v-dialog>

  <!-- No se puede editar: qué lo impide -->
  <v-dialog
    :model-value="!!bloqueo"
    max-width="520"
    @update:model-value="bloqueo = null"
  >
    <v-card
      v-if="bloqueo"
      class="pp-bloqueo"
    >
      <div class="pp-bloqueo__icono">
        <v-icon
          size="34"
          color="#d97706"
        >
          mdi-lock-alert-outline
        </v-icon>
      </div>
      <div class="pp-bloqueo__titulo">
        {{ bloqueo.titulo }}
      </div>
      <div class="pp-bloqueo__texto">
        {{ bloqueo.texto }}
      </div>
      <div
        v-if="bloqueo.codigo"
        class="pp-bloqueo__item"
      >
        <v-icon
          size="20"
          color="#1f73e8"
        >
          mdi-file-send-outline
        </v-icon>
        <span class="pp-bloqueo__tipo">Solicitud <b>{{ bloqueo.codigo }}</b></span>
        <span class="pp-bloqueo__estado">{{ bloqueo.estado }}</span>
      </div>
      <div class="pp-bloqueo__pie">
        <v-btn
          color="primary"
          variant="flat"
          class="pp__accion"
          @click="bloqueo = null"
        >
          Entendido
        </v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.pp {
  border-radius: 18px !important;
  background: #f7f9fd !important;
}
.pp__head {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  background: linear-gradient(90deg, #e3eeff, #f4f8ff);
}
.pp__head-icon {
  display: inline-flex;
  color: #1a4fb4;
}
.pp__head-sep {
  width: 2px;
  height: 30px;
  background: #b9cbe8;
}
.pp__head-title {
  font-size: 24px;
  font-weight: 800;
  color: #12306b;
}
.pp__accion {
  text-transform: none;
  letter-spacing: 0;
  font-weight: 600;
}
.pp__menu {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 18px;
  padding: 28px 24px 32px !important;
  background: #ffffff;
}
.pp-opcion {
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 112px;
  padding: 18px 22px;
  border: 2px solid;
  border-radius: 14px;
  cursor: pointer;
  transition: box-shadow 0.15s, transform 0.15s;
}
.pp-opcion:hover,
.pp-opcion:focus-visible {
  box-shadow: 0 8px 22px rgba(18, 48, 107, 0.16);
  transform: translateY(-2px);
  outline: none;
}
.pp-opcion--ver {
  color: #1a4fb4;
  background: #eaf2ff;
  border-color: #5b8fdc;
}
.pp-opcion--nuevo {
  color: #2e7d32;
  background: #eef9ee;
  border-color: #7cc47f;
}
.pp-opcion__sep {
  width: 2px;
  align-self: stretch;
  background: currentColor;
  opacity: 0.25;
}
.pp-opcion__texto {
  font-size: 22px;
  font-weight: 800;
  color: #12306b;
}
.pp-opcion__texto--btn {
  padding: 10px 16px;
  color: #ffffff;
  background: #2e7d32;
  border-radius: 10px;
}
.pp__body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px !important;
}
.pp__vacio {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 36px 0;
  color: #5b6577;
  text-align: center;
}
.pp__vacio--col {
  flex-direction: column;
}
.pp-filtro {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.pp-filtro__label {
  font-weight: 700;
  color: #12306b;
}
.pp-filtro__select {
  flex: 0 1 340px;
  min-width: 220px;
  background: #ffffff;
}
.pp-filtro__aviso {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  font-size: 13px;
  color: #9a5b00;
  background: #fff3df;
  border-radius: 10px;
}
/* Tabla: columnas fijas en escritorio; en tablet/móvil cada pago es una tarjeta */
.pp-tabla {
  --pp-cols: 40px minmax(160px, 1.6fr) 120px 140px 100px repeat(4, minmax(120px, 1fr));
  overflow: hidden;
  background: #ffffff;
  border: 1px solid #dbe5f5;
  border-radius: 12px;
}
.pp-tabla__cab,
.pp-fila {
  display: grid;
  grid-template-columns: var(--pp-cols);
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
}
.pp-tabla__cab {
  font-size: 13px;
  font-weight: 700;
  color: #ffffff;
  background: #1f4fa8;
}
.pp-tabla__centro,
.pp-doc {
  text-align: center;
}
.pp-fila {
  font-size: 14px;
  color: #1f2a44;
  border-top: 1px solid #e3e8f0;
}
.pp-fila__num {
  font-weight: 700;
  color: #5b6577;
}
.pp-fila__proveedor {
  font-weight: 700;
  overflow-wrap: anywhere;
}
.pp-fila__monto {
  font-weight: 700;
  color: #12306b;
}
.pp-chip {
  padding: 2px 10px;
  font-size: 13px;
  font-weight: 700;
  color: #1a4fb4;
  background: #e3eeff;
  border-radius: 999px;
  white-space: nowrap;
}
.pp-doc {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
}
.pp-doc__sin {
  font-size: 12px;
  color: #8a93a5;
}
.pp-historial {
  margin: 0 14px 12px 64px;
  padding: 10px 12px;
  background: #fffaf0;
  border: 1px solid #f3dcae;
  border-radius: 10px;
}
.pp-historial__titulo {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  font-weight: 700;
  color: #9a5b00;
}
.pp-historial__cab,
.pp-historial__fila {
  display: grid;
  grid-template-columns: 150px 1fr 160px;
  gap: 10px;
  padding: 4px 0;
  font-size: 13px;
}
.pp-historial__cab {
  font-weight: 700;
  color: #5b6577;
}
.pp-historial__fila {
  color: #1f2a44;
  border-top: 1px dashed #f3dcae;
}
.pp__pie {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 16px;
  background: #ffffff;
  border-top: 1px solid #e3e8f0;
}
.pp-bloqueo {
  padding: 24px 22px 18px;
  text-align: center;
  border-radius: 16px !important;
}
.pp-bloqueo__icono {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  margin: 0 auto 10px;
  background: #fff3df;
  border-radius: 50%;
}
.pp-bloqueo__titulo {
  font-size: 20px;
  font-weight: 800;
  color: #12306b;
}
.pp-bloqueo__texto {
  margin: 8px 0 16px;
  font-size: 14px;
  color: #3b4559;
}
.pp-bloqueo__item {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 12px;
  text-align: left;
  background: #f4f8ff;
  border: 1px solid #dbe5f5;
  border-radius: 10px;
}
.pp-bloqueo__tipo {
  flex: 1;
  min-width: 160px;
  font-size: 14px;
  color: #1f2a44;
}
.pp-bloqueo__estado {
  padding: 2px 10px;
  font-size: 12px;
  font-weight: 700;
  color: #9a5b00;
  background: #fff3df;
  border-radius: 999px;
}
.pp-bloqueo__pie {
  margin-top: 18px;
}
@media (max-width: 1100px) {
  .pp-tabla__cab {
    display: none;
  }
  .pp-fila {
    grid-template-columns: 1fr 1fr;
    gap: 8px 14px;
    padding: 14px;
  }
  .pp-fila > [data-label]::before {
    content: attr(data-label);
    display: block;
    font-size: 11px;
    font-weight: 700;
    color: #5b6577;
    text-transform: uppercase;
  }
  .pp-doc::before {
    flex-basis: 100%;
  }
  .pp-doc {
    flex-wrap: wrap;
    justify-content: flex-start;
    text-align: left;
  }
  .pp-historial {
    margin: 0 14px 12px;
  }
}
@media (max-width: 600px) {
  .pp__head-title {
    font-size: 19px;
  }
  .pp-opcion__texto {
    font-size: 18px;
  }
  .pp-fila {
    grid-template-columns: 1fr;
  }
  .pp-historial__cab {
    display: none;
  }
  .pp-historial__fila {
    grid-template-columns: 1fr;
    gap: 2px;
  }
  .pp__pie > * {
    flex: 1 1 100%;
  }
}
</style>
