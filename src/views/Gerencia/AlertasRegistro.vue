<script setup lang="ts">
// GERENCIA > REPORTES > ALERTAS ENVIADAS: a quién se le envió cada aviso emergente, si lo vio (con la imagen de lo
// que le apareció en pantalla) y qué botón pulsó. Sirve para responder "no me llegó la notificación".
// MIS ALERTAS (soloMias): la misma pantalla con las del usuario que inició sesión (lo limita el servidor).
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { useDisplay } from "vuetify";
import moment from "moment";
import axios from "@/api/http";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import PanelFiltros from "@/components/filtros/PanelFiltros.vue";
import { request, rowsOf } from "@/utils/request";

interface Registro {
  id: number;
  codigo: string;
  fecha: string;
  id_user: number | null;
  usuario: string;
  evento: string;
  tipo: string;
  clave: string | null;
  titulo: string | null;
  momento: "ENVIADO" | "MOSTRADO" | "ACCION";
  accion: string | null;
  conectadoflag: boolean | null;
  tiene_captura: boolean;
  total: number | string;
}
interface UsuarioAlerta {
  id_user: number;
  nombre: string;
  registros: number | string;
}

const { soloMias = false } = defineProps<{ soloMias?: boolean }>();

const url = (path: string) => import.meta.env.VITE_URL_MAIN + path;
const base = computed(() => url(soloMias ? "mis_alertas" : "alertas_registro"));
const { smAndDown, xs } = useDisplay();

const TIPOS = [
  { title: "Cotización (Pricing)", value: "COTIZACION" },
  { title: "Cotización de Aduanas", value: "COTIZACION_ADUANA" },
  { title: "Pagos, ingresos y expedientes", value: "SOPORTE_PAGO" },
  { title: "Tareas / mensajes", value: "TAREA" },
  { title: "Cotización del bot", value: "COTIZACION_BOT" },
  { title: "Cotización de la calculadora", value: "COTIZACION_CALCULADORA" },
];
const MOMENTOS = [
  { title: "Enviado", value: "ENVIADO", color: "blue-grey", icono: "mdi-send-outline", ayuda: "El sistema mandó el aviso" },
  { title: "Mostrado", value: "MOSTRADO", color: "primary", icono: "mdi-monitor-eye", ayuda: "Le apareció en pantalla" },
  { title: "Acción", value: "ACCION", color: "success", icono: "mdi-gesture-tap", ayuda: "Pulsó un botón del aviso" },
];
// "2026-12-21 10:46:24" -> "21/12/2026 10:46:24" (una sola línea)
const fechaHora = (texto: string | null | undefined) => {
  const fecha = moment(texto ?? "", ["YYYY-MM-DD HH:mm:ss", "YYYY-MM-DD HH:mm", "DD/MM/YYYY HH:mm"], true);
  return fecha.isValid() ? fecha.format("DD/MM/YYYY HH:mm:ss") : (texto ?? "—");
};
const tipoTexto = (tipo: string) => TIPOS.find((item) => item.value === tipo)?.title ?? tipo;
const momentoDe = (momento: string) => MOMENTOS.find((item) => item.value === momento) ?? { title: momento, value: momento, color: "grey", icono: "mdi-bell-outline", ayuda: "" };

const filtrosIniciales = () => ({
  id_user: null as number | null,
  desde: moment().subtract(7, "days").format("YYYY-MM-DD") as string | null,
  hasta: moment().format("YYYY-MM-DD") as string | null,
  tipo: null as string | null,
  momento: null as string | null,
  busqueda: "",
});
// filtros aplicados (los de la tabla) y borrador del panel lateral (se aplica al pulsar Aceptar)
const filtros = reactive(filtrosIniciales());
const borrador = reactive(filtrosIniciales());
const panelAbierto = ref(false);
const errorFechas = computed(() =>
  borrador.desde && borrador.hasta && borrador.desde > borrador.hasta ? "Desde no puede ser mayor que Hasta" : "",
);
watch(panelAbierto, (abierto) => {
  if (abierto) Object.assign(borrador, filtros);
});

// lo filtrado, a la vista junto al botón (cada chip se puede quitar)
type CampoFiltro = "id_user" | "fechas" | "tipo" | "momento" | "busqueda";
const fechaCorta = (fecha: string | null) => (fecha ? moment(fecha).format("DD/MM/YYYY") : "…");
const aplicados = computed(() => {
  const chips: { campo: CampoFiltro; texto: string }[] = [];
  if (filtros.id_user) {
    const persona = usuarios.value.find((usuario) => usuario.id_user === filtros.id_user)?.nombre ?? `Usuario ${filtros.id_user}`;
    chips.push({ campo: "id_user", texto: `Persona: ${persona}` });
  }
  if (filtros.desde || filtros.hasta) chips.push({ campo: "fechas", texto: `Fechas: ${fechaCorta(filtros.desde)} – ${fechaCorta(filtros.hasta)}` });
  if (filtros.tipo) chips.push({ campo: "tipo", texto: `Tipo: ${tipoTexto(filtros.tipo)}` });
  if (filtros.momento) chips.push({ campo: "momento", texto: `Momento: ${momentoDe(filtros.momento).title}` });
  if (filtros.busqueda.trim()) chips.push({ campo: "busqueda", texto: `Texto: ${filtros.busqueda.trim()}` });
  return chips;
});
function quitarFiltro(campo: CampoFiltro) {
  if (campo === "fechas") Object.assign(filtros, { desde: null, hasta: null });
  else if (campo === "busqueda") filtros.busqueda = "";
  else filtros[campo] = null;
  buscar();
}

// personas: búsqueda en el servidor (escala a miles de usuarios)
const usuarios = ref<UsuarioAlerta[]>([]);
const buscandoUsuarios = ref(false);
let temporizadorUsuarios: ReturnType<typeof setTimeout> | undefined;
async function buscarUsuarios(texto: string | null) {
  buscandoUsuarios.value = true;
  try {
    const respuesta = await request<UsuarioAlerta>({ method: "get", url: url("alertas_registro/usuarios"), params: { busqueda: texto || undefined } });
    const seleccionado = usuarios.value.find((usuario) => usuario.id_user === (borrador.id_user ?? filtros.id_user));
    const filas = rowsOf(respuesta);
    usuarios.value = seleccionado && !filas.some((fila) => fila.id_user === seleccionado.id_user) ? [seleccionado, ...filas] : filas;
  } finally {
    buscandoUsuarios.value = false;
  }
}
function alEscribirUsuario(texto: string | null) {
  clearTimeout(temporizadorUsuarios);
  temporizadorUsuarios = setTimeout(() => void buscarUsuarios(texto), 300);
}

// tabla paginada en el servidor
const registros = ref<Registro[]>([]);
const total = ref(0);
const cargando = ref(false);
const mensajeError = ref("");
const pagina = ref(1);
const porPagina = ref(25);

const columnas = computed(() => TODAS_LAS_COLUMNAS.filter((columna) => !soloMias || columna.key !== "usuario"));
const TODAS_LAS_COLUMNAS = [
  { title: "Fecha y hora", key: "fecha", sortable: false, width: 170 },
  { title: "Usuario", key: "usuario", sortable: false },
  { title: "Tipo de aviso", key: "tipo", sortable: false },
  { title: "Aviso", key: "titulo", sortable: false },
  { title: "Momento", key: "momento", sortable: false, width: 120 },
  { title: "Acción", key: "accion", sortable: false },
  { title: "Conectado", key: "conectadoflag", sortable: false, align: "center" as const, width: 100 },
  { title: "Imagen", key: "imagen", sortable: false, align: "center" as const, width: 80 },
];

async function cargar() {
  if (errorFechas.value) return;
  cargando.value = true;
  mensajeError.value = "";
  try {
    const respuesta = await request<Registro>({
      method: "get",
      url: base.value,
      params: {
        id_user: filtros.id_user || undefined,
        desde: filtros.desde || undefined,
        hasta: filtros.hasta || undefined,
        tipo: filtros.tipo || undefined,
        momento: filtros.momento || undefined,
        busqueda: filtros.busqueda.trim() || undefined,
        limite: porPagina.value,
        pagina: pagina.value,
      },
    });
    // "no hay registros" (TMSGINF) ya lo dice la tabla; aquí solo los errores
    if (respuesta.estadoflag === false && respuesta.tipomensaje !== "TMSGINF") {
      mensajeError.value = respuesta.mensaje || "No se pudo cargar el registro.";
    }
    registros.value = rowsOf(respuesta);
    total.value = Number(registros.value[0]?.total ?? 0);
  } finally {
    cargando.value = false;
  }
}
function buscar() {
  if (pagina.value === 1) void cargar();
  else pagina.value = 1;
}
function aceptarFiltros() {
  if (errorFechas.value) return;
  Object.assign(filtros, borrador);
  panelAbierto.value = false;
  buscar();
}
function limpiar() {
  Object.assign(borrador, filtrosIniciales());
  Object.assign(filtros, filtrosIniciales());
  buscar();
}
function alCambiarTabla(opciones: { page: number; itemsPerPage: number }) {
  pagina.value = opciones.page;
  porPagina.value = opciones.itemsPerPage;
  void cargar();
}

// imagen del aviso tal como le apareció al usuario + todo lo que se le notificó (la imagen solo muestra lo visible:
// en una lista de 20 cotizaciones, la tabla de abajo trae las 20)
const imagen = reactive({
  abierta: false,
  cargando: false,
  url: "",
  error: "",
  registro: null as Registro | null,
  datos: null as Record<string, unknown> | null,
});
const COLUMNAS_DETALLE = [
  { titulo: "Cotización / código", claves: ["nro_cotizacion", "quote_code", "quote", "codigo", "expediente"] },
  { titulo: "Cliente", claves: ["cliente", "client_name", "nombrecliente", "consignatario"] },
  { titulo: "Teléfono", claves: ["telefono", "client_phone"] },
  { titulo: "Tipo", claves: ["tipo", "shipment_name", "embarque"] },
  { titulo: "Proveedor", claves: ["proveedor"] },
  { titulo: "Monto", claves: ["monto"] },
  { titulo: "Moneda", claves: ["moneda"] },
  { titulo: "Peso", claves: ["peso", "weight"] },
  { titulo: "Volumen", claves: ["volumen", "volume"] },
  { titulo: "Vendedor", claves: ["nombrevendedor_chatwoot", "vendedor", "created_by_name"] },
  { titulo: "Fecha", claves: ["fecha_registro", "created_at", "fechapago"] },
  { titulo: "Detalle", claves: ["titulo", "mensaje"] },
];
const valorDe = (fila: Record<string, unknown>, claves: string[]) => {
  const valor = claves.map((clave) => fila[clave]).find((v) => v !== null && v !== undefined && v !== "" && typeof v !== "object");
  return valor === undefined ? "" : String(valor);
};
const filasDetalle = computed<Record<string, unknown>[]>(() => {
  const datos = imagen.datos;
  if (!datos) return [];
  return Array.isArray(datos.lista) ? (datos.lista as Record<string, unknown>[]) : [datos];
});
const columnasDetalle = computed(() =>
  COLUMNAS_DETALLE.filter((columna) => filasDetalle.value.some((fila) => valorDe(fila, columna.claves))),
);
async function verImagen(registro: Registro) {
  liberarImagen();
  Object.assign(imagen, { abierta: true, cargando: true, error: "", registro, datos: null });
  try {
    const detalle = rowsOf(
      await request<{ datos: Record<string, unknown> | null; tiene_captura: boolean }>({
        method: "get",
        url: `${base.value}/${registro.id}/detalle`,
      }),
    )[0];
    imagen.datos = detalle?.datos ?? null;
    if (registro.tiene_captura) {
      try {
        const { data } = await axios.get<Blob>(`${base.value}/${registro.id}/captura`, { responseType: "blob" });
        imagen.url = URL.createObjectURL(data);
      } catch {
        imagen.error = "La imagen de este aviso ya no está disponible.";
      }
    }
  } finally {
    imagen.cargando = false;
  }
}
function liberarImagen() {
  if (imagen.url) URL.revokeObjectURL(imagen.url);
  imagen.url = "";
}
watch(
  () => imagen.abierta,
  (abierta) => {
    if (!abierta) liberarImagen();
  },
);

// de ALERTAS ENVIADAS a MIS ALERTAS (o al revés) la pantalla se reutiliza: se vacía y se carga la que corresponde
watch(() => soloMias, () => {
  registros.value = [];
  total.value = 0;
  imagen.abierta = false;
  limpiar();
  if (!soloMias) void buscarUsuarios(null);
});

onMounted(() => {
  if (!soloMias) void buscarUsuarios(null);
});
onBeforeUnmount(() => {
  clearTimeout(temporizadorUsuarios);
  liberarImagen();
});
</script>

<template>
  <v-container
    fluid
    class="alr pa-2 pa-md-4"
  >
    <header class="alr__head">
      <v-icon
        size="32"
        color="primary"
      >
        mdi-bell-check-outline
      </v-icon>
      <div>
        <h1 class="alr__titulo">
          {{ soloMias ? "Mis alertas" : "Alertas enviadas" }}
        </h1>
        <p class="alr__sub">
          {{ soloMias
            ? "Los avisos que te llegaron, los que te aparecieron en pantalla (con la imagen) y qué botón pulsaste."
            : "A quién se le envió cada aviso, si le apareció en pantalla (con la imagen) y qué botón pulsó." }}
        </p>
      </div>
    </header>

    <!-- filtros: panel lateral a la derecha, igual que en las demás pantallas -->
    <v-navigation-drawer
      v-model="panelAbierto"
      location="right"
      :width="xs ? 340 : 460"
      temporary
    >
      <PanelFiltros
        :titulo="soloMias ? 'MIS ALERTAS' : 'ALERTAS ENVIADAS'"
        icono="mdi-bell-check-outline"
        :cargando="cargando"
        @aceptar="aceptarFiltros"
        @limpiar="limpiar"
        @cerrar="panelAbierto = false"
      >
        <v-autocomplete
          v-if="!soloMias"
          v-model="borrador.id_user"
          :items="usuarios"
          item-title="nombre"
          item-value="id_user"
          label="Persona"
          placeholder="Escribe para buscar"
          variant="outlined"
          density="comfortable"
          class="fm__campo"
          clearable
          no-filter
          :loading="buscandoUsuarios"
          no-data-text="No hay personas con ese nombre"
          prepend-inner-icon="mdi-account-search-outline"
          @update:search="alEscribirUsuario"
        />
        <div class="alr__par">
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
        <v-select
          v-model="borrador.tipo"
          :items="TIPOS"
          label="Tipo de aviso"
          prepend-inner-icon="mdi-bell-outline"
          variant="outlined"
          density="comfortable"
          class="fm__campo"
          clearable
        />
        <v-select
          v-model="borrador.momento"
          :items="MOMENTOS"
          label="Momento"
          prepend-inner-icon="mdi-timeline-clock-outline"
          variant="outlined"
          density="comfortable"
          class="fm__campo"
          clearable
        >
          <template #item="{ props: itemProps, item }">
            <v-list-item
              v-bind="itemProps"
              :subtitle="item.ayuda"
              :prepend-icon="item.icono"
            />
          </template>
        </v-select>
        <v-text-field
          v-model="borrador.busqueda"
          label="Buscar en el aviso, acción o código"
          prepend-inner-icon="mdi-magnify"
          variant="outlined"
          density="comfortable"
          class="fm__campo"
          clearable
          @keyup.enter="aceptarFiltros"
        />
      </PanelFiltros>
    </v-navigation-drawer>

    <div class="alr__barra mb-3">
      <v-btn
        color="primary"
        rounded
        elevation="0"
        prepend-icon="mdi-filter-outline"
        :loading="cargando"
        @click="panelAbierto = true"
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
      <span
        v-if="!aplicados.length"
        class="alr__sin-filtros"
      >Sin filtros: todas las alertas</span>
    </div>

    <v-alert
      v-if="mensajeError"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      {{ mensajeError }}
    </v-alert>

    <v-card variant="outlined">
      <v-data-table-server
        :headers="columnas"
        :items="registros"
        :items-length="total"
        :page="pagina"
        :items-per-page="porPagina"
        :items-per-page-options="[25, 50, 100]"
        :loading="cargando"
        loading-text="Cargando alertas…"
        no-data-text="No hay alertas con estos filtros"
        items-per-page-text="Filas por página"
        page-text="{0}-{1} de {2}"
        :mobile="smAndDown"
        density="compact"
        hover
        @update:options="alCambiarTabla"
      >
        <template #[`item.fecha`]="{ item }">
          <span class="alr__fecha">{{ fechaHora(item.fecha) }}</span>
        </template>
        <template #[`item.usuario`]="{ item }">
          <span :class="{ 'alr__todos': !item.id_user }">{{ item.usuario }}</span>
        </template>
        <template #[`item.tipo`]="{ item }">
          {{ tipoTexto(item.tipo) }}
        </template>
        <template #[`item.titulo`]="{ item }">
          <span class="alr__aviso">{{ item.titulo || "—" }}</span>
        </template>
        <template #[`item.momento`]="{ item }">
          <v-chip
            size="small"
            :color="momentoDe(item.momento).color"
            :prepend-icon="momentoDe(item.momento).icono"
            variant="tonal"
          >
            {{ momentoDe(item.momento).title }}
          </v-chip>
        </template>
        <template #[`item.accion`]="{ item }">
          {{ item.accion || "—" }}
        </template>
        <template #[`item.conectadoflag`]="{ item }">
          <template v-if="item.momento === 'ENVIADO' && item.conectadoflag !== null">
            <v-icon
              :color="item.conectadoflag ? 'success' : 'grey'"
              size="20"
            >
              {{ item.conectadoflag ? "mdi-lan-connect" : "mdi-lan-disconnect" }}
            </v-icon>
            <span class="alr__conectado">{{ item.conectadoflag ? "Sí" : "No" }}</span>
          </template>
          <span v-else>—</span>
        </template>
        <template #[`item.imagen`]="{ item }">
          <v-tooltip
            :text="item.tiene_captura ? 'Ver lo que le apareció en pantalla y todo lo que se le notificó' : 'Ver lo que se le notificó'"
            location="top"
          >
            <template #activator="{ props: tip }">
              <v-btn
                v-bind="tip"
                icon="mdi-eye-outline"
                size="small"
                variant="text"
                color="primary"
                aria-label="Ver imagen del aviso"
                @click="verImagen(item)"
              />
            </template>
          </v-tooltip>
        </template>
      </v-data-table-server>
    </v-card>

    <v-dialog
      v-model="imagen.abierta"
      max-width="1000"
      :fullscreen="smAndDown"
    >
      <v-card>
        <v-card-title class="d-flex align-center ga-2">
          <v-icon color="primary">
            mdi-monitor-eye
          </v-icon>
          <span class="alr__img-titulo">{{ soloMias ? "Lo que te apareció" : `Lo que le apareció a ${imagen.registro?.usuario ?? ""}` }}</span>
          <v-spacer />
          <v-btn
            icon="mdi-close"
            variant="text"
            aria-label="Cerrar"
            @click="imagen.abierta = false"
          />
        </v-card-title>
        <v-card-subtitle class="alr__img-sub">
          {{ fechaHora(imagen.registro?.fecha) }} · {{ tipoTexto(imagen.registro?.tipo ?? "") }}
          <template v-if="imagen.registro?.accion">
            · Pulsó: {{ imagen.registro.accion }}
          </template>
        </v-card-subtitle>
        <v-card-text class="alr__img-cuerpo">
          <div
            v-if="imagen.cargando"
            class="alr__img-estado"
          >
            <v-progress-circular
              indeterminate
              color="primary"
            />
            <span>Cargando lo que se le notificó…</span>
          </div>
          <v-alert
            v-else-if="imagen.error"
            type="info"
            variant="tonal"
          >
            {{ imagen.error }}
          </v-alert>
          <img
            v-else-if="imagen.url"
            :src="imagen.url"
            alt="Imagen del aviso tal como le apareció al usuario"
            class="alr__img"
          >

          <!-- todo lo que se le notificó (la imagen solo muestra lo que cabía en pantalla) -->
          <section
            v-if="!imagen.cargando && filasDetalle.length"
            class="alr__detalle"
          >
            <h3 class="alr__detalle-titulo">
              <v-icon size="20">
                mdi-format-list-bulleted
              </v-icon>
              Lo que se le notificó
              <span class="alr__detalle-cuenta">({{ filasDetalle.length }} {{ filasDetalle.length === 1 ? "elemento" : "elementos" }})</span>
            </h3>
            <v-table
              v-if="columnasDetalle.length"
              density="compact"
              class="alr__detalle-tabla"
            >
              <thead>
                <tr>
                  <th>#</th>
                  <th
                    v-for="columna in columnasDetalle"
                    :key="columna.titulo"
                  >
                    {{ columna.titulo }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(fila, indice) in filasDetalle"
                  :key="indice"
                >
                  <td>{{ indice + 1 }}</td>
                  <td
                    v-for="columna in columnasDetalle"
                    :key="columna.titulo"
                  >
                    {{ valorDe(fila, columna.claves) || "—" }}
                  </td>
                </tr>
              </tbody>
            </v-table>
            <pre
              v-else
              class="alr__detalle-json"
            >{{ JSON.stringify(imagen.datos, null, 2) }}</pre>
          </section>
          <p
            v-else-if="!imagen.cargando && !imagen.url && !imagen.error"
            class="alr__sub"
          >
            Este registro no guardó el contenido del aviso.
          </p>
        </v-card-text>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<style scoped>
.alr__head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.alr__titulo {
  font-size: 1.35rem;
  font-weight: 700;
  line-height: 1.2;
  margin: 0;
}
.alr__sub {
  margin: 2px 0 0;
  color: #64748b;
  font-size: 0.875rem;
}
.alr__barra {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.alr__sin-filtros {
  color: #64748b;
  font-size: 0.875rem;
}
.alr__par {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 14px;
}
@media (max-width: 600px) {
  .alr__par {
    grid-template-columns: 1fr;
  }
}
.alr__fecha {
  white-space: nowrap;
}
.alr__todos {
  font-style: italic;
  color: #64748b;
}
.alr__aviso {
  white-space: normal;
  word-break: break-word;
}
.alr__conectado {
  margin-left: 4px;
  font-size: 0.8rem;
}
.alr__img-titulo {
  white-space: normal;
  font-size: 1.05rem;
}
.alr__img-sub {
  white-space: normal;
}
.alr__detalle {
  width: 100%;
  margin-top: 16px;
}
.alr__detalle-titulo {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
  font-size: 1rem;
  font-weight: 700;
  color: #0f172a;
}
.alr__detalle-cuenta {
  font-weight: 500;
  color: #64748b;
}
.alr__detalle-tabla {
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  overflow: auto;
}
.alr__detalle-tabla th {
  font-weight: 700 !important;
  white-space: nowrap;
  background: #f8fafc;
}
.alr__detalle-json {
  max-height: 360px;
  overflow: auto;
  padding: 12px;
  border-radius: 10px;
  background: #fff;
  font-size: 0.8rem;
  white-space: pre-wrap;
  word-break: break-word;
}
.alr__img-cuerpo {
  flex-direction: column;
  align-items: center;
  display: flex;
  justify-content: center;
  background: #f1f5f9;
  min-height: 200px;
}
.alr__img-estado {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: #64748b;
}
.alr__img {
  max-width: 100%;
  height: auto;
  border-radius: 8px;
  box-shadow: 0 4px 16px rgb(0 0 0 / 15%);
}
</style>
