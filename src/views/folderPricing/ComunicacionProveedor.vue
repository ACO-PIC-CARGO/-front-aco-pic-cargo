<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { useDisplay } from "vuetify";
import Swal from "sweetalert2";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import PanelFiltros from "@/components/filtros/PanelFiltros.vue";
import ComunicacionDialog from "@/components/ComunicacionProveedor/ComunicacionDialog.vue";
import { usePermissions } from "@/composables/usePermissions";
import { useDebouncedSearch } from "@/composables/useDebouncedSearch";
import { notifySuccess } from "@/utils/request";
import { shortDate } from "@/utils/dates";
import {
  MEDIOS,
  PANTALLA,
  buscarProveedores,
  eliminarComunicacion,
  listarComunicaciones,
  medioDe,
} from "@/components/ComunicacionProveedor/comunicacionProveedor";
import type { Comunicacion, FiltroComunicacion, ProveedorBuscado } from "@/components/ComunicacionProveedor/comunicacionProveedor";

// PRICING > COTIZACIÓN > COMUNICACIÓN CON PROVEEDORES: llamadas y mensajes con los proveedores (Pricing es la
// comunicación con el cliente; esta, con el proveedor).
const { xs, smAndDown } = useDisplay();
const { can } = usePermissions();
const puedeNuevo = computed(() => can(PANTALLA, "NUEVO"));
const puedeModificar = computed(() => can(PANTALLA, "MODIFICAR"));
const puedeEliminar = computed(() => can(PANTALLA, "ELIMINAR"));
const puedeCrearProveedor = computed(() => puedeNuevo.value || can("listProveedor", "NUEVO"));

const filtroVacio = (): FiltroComunicacion => ({ id_proveedor: null, busqueda: "", medio: null, desde: null, hasta: null });
const filtros = reactive<FiltroComunicacion>(filtroVacio());
const borrador = reactive<FiltroComunicacion>(filtroVacio());
const panelAbierto = ref(false);

const registros = ref<Comunicacion[]>([]);
const total = ref(0);
const pagina = ref(1);
const porPagina = ref(25);
const cargando = ref(false);
const error = ref("");

const headers = [
  { title: "Fecha y hora", key: "fecha", sortable: false, width: 150 },
  { title: "Proveedor", key: "proveedor", sortable: false, minWidth: 240 },
  { title: "Medio", key: "medio", sortable: false, width: 130 },
  { title: "Con quién", key: "contacto", sortable: false, minWidth: 170 },
  { title: "Qué se habló", key: "comentario", sortable: false, minWidth: 300 },
  { title: "Registrado por", key: "registrado_por", sortable: false, minWidth: 150 },
  { title: "Acciones", key: "acciones", sortable: false, align: "center" as const, width: 110 },
];

const errorFechas = computed(() =>
  borrador.desde && borrador.hasta && borrador.desde > borrador.hasta ? "La fecha 'Desde' no puede ser posterior a 'Hasta'." : "",
);
const aplicados = computed(() => {
  const chips: { campo: Exclude<keyof FiltroComunicacion, "id_proveedor">; texto: string }[] = [];
  if (filtros.busqueda.trim()) chips.push({ campo: "busqueda", texto: `Búsqueda: ${filtros.busqueda.trim()}` });
  if (filtros.medio) chips.push({ campo: "medio", texto: `Medio: ${medioDe(filtros.medio).title}` });
  if (filtros.desde) chips.push({ campo: "desde", texto: `Desde: ${shortDate(filtros.desde)}` });
  if (filtros.hasta) chips.push({ campo: "hasta", texto: `Hasta: ${shortDate(filtros.hasta)}` });
  return chips;
});

async function cargar() {
  cargando.value = true;
  error.value = "";
  const r = await listarComunicaciones(filtros, pagina.value, porPagina.value);
  cargando.value = false;
  if (!r.estadoflag && r.tipomensaje !== "TMSGINF") {
    registros.value = [];
    total.value = 0;
    error.value = r.mensaje || "No pudimos cargar las comunicaciones. Intenta de nuevo.";
    return;
  }
  registros.value = (r.data ?? []).filter((x) => x.id !== null);
  total.value = Number(registros.value[0]?.total ?? 0);
}
function buscar() {
  pagina.value = 1;
  void cargar();
}
// Buscador de proveedor de la barra: al hacer clic muestra 10; al escribir se busca en el servidor (con espera)
const SUGERENCIAS = 10;
const proveedorElegido = ref<ProveedorBuscado | null>(null);
const sugerencias = ref<ProveedorBuscado[]>([]);
const buscandoProveedor = ref(false);
let ultimaBusqueda = 0;
async function sugerir(texto: string) {
  const actual = ++ultimaBusqueda;
  buscandoProveedor.value = true;
  const r = await buscarProveedores({ search: texto.trim() || undefined, page: 1, limit: SUGERENCIAS });
  if (actual !== ultimaBusqueda) return;
  buscandoProveedor.value = false;
  sugerencias.value = r.estadoflag ? r.data : [];
}
const sugerirLuego = useDebouncedSearch((texto: string) => void sugerir(texto), 400);
function alEscribirProveedor(texto: string | null) {
  // al elegir, Vuetify pone el nombre como texto: no se vuelve a buscar
  if (proveedorElegido.value && texto === proveedorElegido.value.nombrecompleto) return;
  buscandoProveedor.value = true;
  sugerirLuego(texto ?? "");
}
function alAbrirProveedor(abierto: boolean) {
  if (abierto && !sugerencias.value.length) void sugerir("");
}
function alElegirProveedor(p: ProveedorBuscado | null) {
  proveedorElegido.value = p;
  filtros.id_proveedor = p?.id ?? null;
  buscar();
}

function abrirFiltros() {
  Object.assign(borrador, filtros);
  panelAbierto.value = true;
}
function aceptarFiltros() {
  if (errorFechas.value) return;
  Object.assign(filtros, { ...borrador, id_proveedor: filtros.id_proveedor });
  panelAbierto.value = false;
  buscar();
}
function limpiar() {
  Object.assign(borrador, filtroVacio());
  Object.assign(filtros, filtroVacio());
  proveedorElegido.value = null;
  panelAbierto.value = false;
  buscar();
}
function quitarFiltro(campo: Exclude<keyof FiltroComunicacion, "id_proveedor">) {
  if (campo === "busqueda") filtros.busqueda = "";
  else filtros[campo] = null;
  buscar();
}
function alCambiarTabla(opciones: { page: number; itemsPerPage: number }) {
  pagina.value = opciones.page;
  porPagina.value = opciones.itemsPerPage;
  void cargar();
}

// fecha "YYYY-MM-DD HH:mm" -> "21/12/2026 10:30"
const fechaHora = (f: string) => {
  const [fecha, hora] = f.split(" ");
  return `${shortDate(fecha ?? "")} ${hora ?? ""}`.trim();
};

const dialogo = ref(false);
const editando = ref<Comunicacion | null>(null);
function nueva() {
  editando.value = null;
  dialogo.value = true;
}
function editar(c: Comunicacion) {
  editando.value = c;
  dialogo.value = true;
}
async function eliminar(c: Comunicacion) {
  const { isConfirmed } = await Swal.fire({
    icon: "warning",
    title: "¿Desea eliminar la comunicación?",
    text: `${c.codigo} con ${c.proveedor} del ${fechaHora(c.fecha)}.`,
    showCancelButton: true,
    confirmButtonText: "Sí, eliminar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#d32f2f",
    reverseButtons: true,
    focusCancel: true,
  });
  if (!isConfirmed) return;
  const r = await eliminarComunicacion(c.id);
  if (!r.estadoflag) {
    void Swal.fire({ icon: "warning", title: "No se eliminó", text: r.mensaje });
    return;
  }
  void notifySuccess(r.mensaje || "Comunicación eliminada.");
  void cargar();
}
</script>

<template>
  <v-container
    fluid
    class="comp pa-2 pa-md-4"
  >
    <header class="comp__head">
      <span class="comp__head-icono"><v-icon size="28">mdi-phone-message-outline</v-icon></span>
      <div class="comp__head-texto">
        <h1 class="comp__titulo">
          Comunicación con proveedores
        </h1>
        <p class="comp__sub">
          Llamadas y mensajes con los proveedores: con quién, cuándo, por qué medio y qué se habló.
        </p>
      </div>
      <v-btn
        v-if="puedeNuevo"
        color="success"
        prepend-icon="mdi-plus"
        :block="xs"
        @click="nueva"
      >
        Nueva comunicación
      </v-btn>
    </header>

    <v-navigation-drawer
      v-model="panelAbierto"
      location="right"
      :width="xs ? 340 : 460"
      temporary
    >
      <PanelFiltros
        titulo="COMUNICACIÓN CON PROVEEDORES"
        icono="mdi-phone-message-outline"
        :cargando="cargando"
        @aceptar="aceptarFiltros"
        @limpiar="limpiar"
        @cerrar="panelAbierto = false"
      >
        <v-text-field
          v-model="borrador.busqueda"
          label="Buscar proveedor, contacto, teléfono, comentario o código"
          prepend-inner-icon="mdi-magnify"
          variant="outlined"
          density="comfortable"
          class="fm__campo"
          clearable
          @keyup.enter="aceptarFiltros"
        />
        <v-select
          v-model="borrador.medio"
          :items="MEDIOS"
          label="Medio"
          prepend-inner-icon="mdi-phone-outline"
          variant="outlined"
          density="comfortable"
          class="fm__campo"
          clearable
        >
          <template #item="{ props: itemProps, item }">
            <v-list-item
              v-bind="itemProps"
              :prepend-icon="item.icono"
            />
          </template>
        </v-select>
        <div class="comp__par">
          <FormatFecha
            v-model="borrador.desde"
            label="Desde"
            prepend-inner-icon="mdi-calendar"
            density="comfortable"
            :outlined="true"
            field-class="fm__campo"
            clearable
            :error-messages="errorFechas"
          />
          <FormatFecha
            v-model="borrador.hasta"
            label="Hasta"
            prepend-inner-icon="mdi-calendar"
            density="comfortable"
            :outlined="true"
            field-class="fm__campo"
            clearable
          />
        </div>
      </PanelFiltros>
    </v-navigation-drawer>

    <div class="comp__barra mb-3">
      <!-- buscar en el listado por proveedor: autocompletado que se llena mientras se escribe -->
      <v-autocomplete
        :model-value="proveedorElegido"
        :items="sugerencias"
        item-title="nombrecompleto"
        item-value="id"
        return-object
        no-filter
        clearable
        hide-details
        variant="outlined"
        density="compact"
        placeholder="Buscar proveedor..."
        prepend-inner-icon="mdi-magnify"
        class="comp__buscar"
        :loading="buscandoProveedor"
        :no-data-text="buscandoProveedor ? 'Buscando proveedores…' : 'No hay proveedores con ese texto'"
        aria-label="Buscar proveedor en el listado"
        @update:search="alEscribirProveedor"
        @update:menu="alAbrirProveedor"
        @update:model-value="alElegirProveedor"
      >
        <template #item="{ props: itemProps, item }">
          <v-list-item
            v-bind="itemProps"
            :subtitle="[item.correlativo, item.tipo_proveedor, item.documento].filter(Boolean).join(' · ')"
          />
        </template>
      </v-autocomplete>
      <v-btn
        color="primary"
        rounded
        elevation="0"
        prepend-icon="mdi-filter-outline"
        :loading="cargando"
        @click="abrirFiltros"
      >
        FILTRAR
      </v-btn>
      <v-chip
        v-for="chip in aplicados"
        :key="chip.campo"
        size="small"
        color="primary"
        variant="tonal"
        closable
        :close-label="`Quitar filtro ${chip.texto}`"
        @click:close="quitarFiltro(chip.campo)"
      >
        {{ chip.texto }}
      </v-chip>
      <v-btn
        v-if="aplicados.length || proveedorElegido"
        variant="text"
        size="small"
        prepend-icon="mdi-filter-remove-outline"
        @click="limpiar"
      >
        LIMPIAR FILTROS ({{ aplicados.length + (proveedorElegido ? 1 : 0) }})
      </v-btn>
      <v-spacer />
      <span class="comp__total">{{ total }} {{ total === 1 ? "comunicación" : "comunicaciones" }}</span>
    </div>

    <v-alert
      v-if="error"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-3"
      :text="error"
    />

    <v-card
      variant="outlined"
      class="comp__card"
    >
      <v-data-table-server
        :headers="headers"
        :items="registros"
        :items-length="total"
        :page="pagina"
        :items-per-page="porPagina"
        :items-per-page-options="[10, 25, 50, 100]"
        :loading="cargando"
        :mobile="smAndDown"
        item-value="id"
        density="comfortable"
        hover
        loading-text="Cargando comunicaciones…"
        no-data-text="No hay comunicaciones registradas con esos filtros."
        items-per-page-text="Filas por página:"
        page-text="{0}-{1} de {2}"
        class="comp__tabla"
        @update:options="alCambiarTabla"
      >
        <template #[`item.fecha`]="{ item }">
          <span class="text-no-wrap">{{ fechaHora(item.fecha) }}</span>
          <div class="comp__codigo">
            {{ item.codigo }}
          </div>
        </template>
        <template #[`item.proveedor`]="{ item }">
          <div class="font-weight-bold">
            {{ item.proveedor }}
          </div>
          <div class="comp__codigo">
            {{ [item.correlativo_proveedor, item.tipo_proveedor].filter(Boolean).join(" · ") }}
          </div>
        </template>
        <template #[`item.medio`]="{ item }">
          <v-chip
            size="small"
            variant="tonal"
            :color="medioDe(item.medio).color"
            :prepend-icon="medioDe(item.medio).icono"
          >
            {{ medioDe(item.medio).title }}
          </v-chip>
        </template>
        <template #[`item.contacto`]="{ item }">
          <div>{{ item.contacto || "—" }}</div>
          <div
            v-if="item.telefono"
            class="comp__codigo"
          >
            {{ item.telefono }}
          </div>
        </template>
        <template #[`item.comentario`]="{ item }">
          <span class="comp__comentario">{{ item.comentario }}</span>
        </template>
        <template #[`item.registrado_por`]="{ item }">
          {{ item.registrado_por || "—" }}
        </template>
        <template #[`item.acciones`]="{ item }">
          <div class="d-inline-flex ga-1">
            <v-btn
              v-if="puedeModificar"
              icon="mdi-pencil-outline"
              size="small"
              variant="tonal"
              color="primary"
              :aria-label="`Editar comunicación ${item.codigo}`"
              @click="editar(item)"
            />
            <v-btn
              v-if="puedeEliminar"
              icon="mdi-delete-outline"
              size="small"
              variant="tonal"
              color="error"
              :aria-label="`Eliminar comunicación ${item.codigo}`"
              @click="eliminar(item)"
            />
          </div>
        </template>
      </v-data-table-server>
    </v-card>

    <ComunicacionDialog
      v-model="dialogo"
      :comunicacion="editando"
      :can-create-provider="puedeCrearProveedor"
      @guardado="cargar"
    />
  </v-container>
</template>

<style scoped>
.comp {
  max-width: 1500px;
}
.comp__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
  margin-bottom: 16px;
}
.comp__head-icono {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: #e8effd;
  color: #1d4ed8;
}
.comp__head-texto {
  flex: 1 1 280px;
}
.comp__titulo {
  margin: 0;
  font-size: 1.4rem;
  font-weight: 700;
  color: #0f172a;
}
.comp__sub {
  margin: 2px 0 0;
  color: #64748b;
}
.comp__barra {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.comp__buscar {
  flex: 1 1 320px;
  max-width: 520px;
}
.comp__total {
  font-weight: 700;
  color: #1f3a5f;
}
.comp__par {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.comp__card {
  border-radius: 12px;
}
.comp__codigo {
  font-size: 0.8rem;
  color: #64748b;
}
.comp__comentario {
  white-space: pre-line;
  overflow-wrap: anywhere;
}
@media (max-width: 599px) {
  .comp__par {
    grid-template-columns: 1fr;
  }
}
</style>
