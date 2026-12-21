<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useDisplay } from "vuetify";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import NuevaTareaDialog from "@/components/Tareas/NuevaTareaDialog.vue";
import TareaDetalle from "@/components/Tareas/TareaDetalle.vue";
import {
  ESTADOS, PRIORIDADES, SOCKET_AVISOS, TAREA_AVISO_EVENT, buscarHistorial, conteosHistorial, cuando, estadoSesion,
} from "@/components/Tareas/tareasApi";
import type { AvisoSource, AvisoTarea, Carpeta, EstadoTarea, FiltrosHistorial, Prioridad, Tarea } from "@/components/Tareas/tareasApi";

// Mensajes (historial de solicitudes de tareas), tipo correo; se abre en "Todas": atajos (carpetas) a la izquierda, búsqueda y filtros arriba,
// pestañas por estado, lista paginada al centro y vista previa a la derecha. Cada usuario ve las suyas (asignadas y
// enviadas); el Usuario Master (perfil 01) además "Toda la sucursal", en solo lectura sobre las que no son suyas.
const route = useRoute();
const { mdAndDown } = useDisplay();
type SocketAvisos = AvisoSource & { connected?: boolean };
const sinSocket: SocketAvisos = { on: () => undefined, off: () => undefined };
const socket = inject<SocketAvisos>(SOCKET_AVISOS, sinSocket);

// "Todas" primero y por defecto: si dice Todos, se ve todo (asignadas y enviadas)
const CARPETAS: { valor: Carpeta; titulo: string; icono: string; subtitulo: string }[] = [
  { valor: "TODAS", titulo: "Todas", icono: "mdi-forum-outline",
    subtitulo: "Todas tus solicitudes: las que te pidieron y las que pediste" },
  { valor: "RECIBIDAS", titulo: "Asignadas a mí", icono: "mdi-account-arrow-left-outline",
    subtitulo: "Las solicitudes que te pidieron y su historial" },
  { valor: "ENVIADAS", titulo: "Enviadas por mí", icono: "mdi-send-outline",
    subtitulo: "Las solicitudes que pediste y cómo avanzan" },
  { valor: "SUCURSAL", titulo: "Toda la sucursal", icono: "mdi-office-building-outline",
    subtitulo: "Todas las solicitudes de la sucursal (solo lectura en las que no son tuyas)" },
];
// pestañas: "Todos" + cada estado
const PESTANAS: { valor: EstadoTarea | null; titulo: string; icono: string }[] = [
  { valor: null, titulo: "Todos", icono: "mdi-view-grid-outline" },
  { valor: "PENDIENTE", titulo: "Pendientes", icono: "mdi-bell-outline" },
  { valor: "EN_PROCESO", titulo: "En proceso", icono: "mdi-clock-outline" },
  { valor: "FINALIZADO", titulo: "Finalizado", icono: "mdi-check-circle-outline" },
  { valor: "RECHAZADO", titulo: "Rechazado", icono: "mdi-close-circle-outline" },
  { valor: "ANULADO", titulo: "Anulado", icono: "mdi-cancel" },
];
const POR_PAGINA = [10, 25, 50, 100];
const carpetaInicial = (): Carpeta => {
  const c = String(route.query.carpeta ?? "");
  return (["RECIBIDAS", "ENVIADAS", "TODAS"] as string[]).includes(c) ? (c as Carpeta) : "TODAS";
};

const filtros = ref<FiltrosHistorial>({
  carpeta: carpetaInicial(), estado: null, prioridad: null, desde: null, hasta: null, q: "", pagina: 1, por_pagina: 25,
});
const busqueda = ref("");
const tareas = ref<Tarea[]>([]);
const total = ref(0);
const cargando = ref(false);
const error = ref("");
const seleccionada = ref<number | null>(null);
const ampliada = ref(false);
const esMaster = ref(false);
const puedeEnviar = ref(false);
const dialogNueva = ref(false);
const conectado = ref(!!socket.connected);
type Conteo = { bandeja: string; estado: EstadoTarea; cantidad: number; sin_leer: number };
const conteos = ref<Conteo[]>([]);

const carpetas = computed(() => CARPETAS.filter((c) => c.valor !== "SUCURSAL" || esMaster.value));
const carpetaActual = computed(() => CARPETAS.find((c) => c.valor === filtros.value.carpeta)!);
// las de una carpeta: TODAS = asignadas + enviadas
const deCarpeta = (c: Carpeta) =>
  conteos.value.filter((x) => (c === "TODAS" ? x.bandeja !== "SUCURSAL" : x.bandeja === c));
const suma = (lista: Conteo[], campo: "cantidad" | "sin_leer") => lista.reduce((n, x) => n + x[campo], 0);
const abiertasDe = (c: Carpeta) => suma(deCarpeta(c).filter((x) => x.estado === "PENDIENTE" || x.estado === "EN_PROCESO"), "cantidad");
const nuevasDe = (c: Carpeta) => suma(deCarpeta(c), "sin_leer");
const cuantasEn = (e: EstadoTarea | null) =>
  suma(deCarpeta(filtros.value.carpeta).filter((x) => e === null || x.estado === e), "cantidad");

const errorFechas = computed(() =>
  filtros.value.desde && filtros.value.hasta && filtros.value.desde > filtros.value.hasta
    ? "La fecha \"desde\" no puede ser posterior a \"hasta\"." : "");
const fechaCorta = (f: string) => f.split("-").reverse().join("/");
const textoFechas = computed(() => {
  const { desde, hasta } = filtros.value;
  if (desde && hasta) return `${fechaCorta(desde)} – ${fechaCorta(hasta)}`;
  if (desde) return `Desde ${fechaCorta(desde)}`;
  if (hasta) return `Hasta ${fechaCorta(hasta)}`;
  return "Rango de fechas";
});
const textoFiltros = computed(() =>
  filtros.value.prioridad ? `Prioridad ${PRIORIDADES[filtros.value.prioridad].titulo.toLowerCase()}` : "Filtros");
const hayFiltros = computed(() =>
  !!(filtros.value.estado || filtros.value.prioridad || filtros.value.desde || filtros.value.hasta || filtros.value.q));
const paginas = computed(() => Math.max(1, Math.ceil(total.value / filtros.value.por_pagina)));
const rango = computed(() => {
  if (!total.value) return "";
  const ini = (filtros.value.pagina - 1) * filtros.value.por_pagina + 1;
  return `${ini}–${Math.min(ini + tareas.value.length - 1, total.value)} de ${total.value}`;
});
// botones de página visibles: hasta 5 alrededor de la actual
const botonesPagina = computed(() => {
  const n = paginas.value;
  const actual = filtros.value.pagina;
  const ini = Math.max(1, Math.min(actual - 2, n - 4));
  return Array.from({ length: Math.min(5, n) }, (_, i) => ini + i);
});

let pedido = 0;
async function buscar() {
  if (errorFechas.value) return;
  const mio = ++pedido;
  cargando.value = true;
  error.value = "";
  const r = await buscarHistorial(filtros.value);
  if (mio !== pedido) return; // llegó una búsqueda más nueva
  cargando.value = false;
  if (!r.estadoflag) {
    error.value = r.mensaje;
    tareas.value = [];
    total.value = 0;
    return;
  }
  tareas.value = r.data.map((x) => x.tarea);
  total.value = r.data[0]?.total ?? 0;
  // la página quedó vacía (p. ej. se cerró la última): volver a la anterior
  if (!tareas.value.length && filtros.value.pagina > 1) filtros.value.pagina = paginas.value;
}
async function cargarConteos() {
  const [c, s] = await Promise.all([conteosHistorial(), estadoSesion()]);
  if (c.estadoflag) conteos.value = c.data;
  const fila = s.estadoflag ? s.data[0] : undefined;
  esMaster.value = !!fila?.es_master;
  puedeEnviar.value = !!fila?.puede_enviar;
}
const refrescar = () => Promise.all([buscar(), cargarConteos()]);

// cambiar un filtro vuelve a la página 1; cambiar de página solo busca
watch(() => [filtros.value.carpeta, filtros.value.estado, filtros.value.prioridad, filtros.value.desde,
  filtros.value.hasta, filtros.value.q, filtros.value.por_pagina], () => {
  if (filtros.value.pagina !== 1) filtros.value.pagina = 1;
  else void buscar();
});
watch(() => filtros.value.pagina, () => void buscar());
// el texto busca al dejar de escribir
let espera: ReturnType<typeof setTimeout> | undefined;
watch(busqueda, (v) => {
  clearTimeout(espera);
  espera = setTimeout(() => { filtros.value.q = (v ?? "").trim(); }, 400);
});

function elegirCarpeta(c: Carpeta) {
  filtros.value.carpeta = c;
  filtros.value.estado = null;
  seleccionada.value = null;
}
function limpiarFiltros() {
  busqueda.value = "";
  Object.assign(filtros.value, { estado: null, prioridad: null, desde: null, hasta: null, q: "" });
}
function alCrear() {
  elegirCarpeta("ENVIADAS");
  void refrescar();
}

// un aviso por socket (nueva solicitud o cambio): actualizar lista y conteos
function onAviso(_aviso: AvisoTarea) {
  void refrescar();
}
const onConectar = () => { conectado.value = true; };
const onDesconectar = () => { conectado.value = false; };
const eventos = socket as unknown as { on(e: string, f: () => void): unknown; off(e: string, f: () => void): unknown };
onMounted(() => {
  socket.on(TAREA_AVISO_EVENT, onAviso);
  eventos.on("connect", onConectar);
  eventos.on("disconnect", onDesconectar);
  void refrescar();
});
onBeforeUnmount(() => {
  socket.off(TAREA_AVISO_EVENT, onAviso);
  eventos.off("connect", onConectar);
  eventos.off("disconnect", onDesconectar);
  clearTimeout(espera);
});

const personaDe = (t: Tarea) => {
  const para = t.destinatarios.map((d) => d.nombre).join(", ");
  if (filtros.value.carpeta === "SUCURSAL" || filtros.value.carpeta === "TODAS") return `${t.creador} → ${para}`;
  return filtros.value.carpeta === "RECIBIDAS" ? t.creador : `Para: ${para}`;
};
const iniciales = (nombre: string) =>
  nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?";
const abierta = (t: Tarea) => t.estado === "PENDIENTE" || t.estado === "EN_PROCESO";
const vencida = (t: Tarea) => !!t.fecha_limite && abierta(t) && t.fecha_limite < new Date().toISOString().slice(0, 10);
const opcionesPrioridad = (Object.keys(PRIORIDADES) as Prioridad[]).map((p) => ({ value: p, title: PRIORIDADES[p].titulo }));
const textoVacio = computed(() => {
  if (hayFiltros.value) return { titulo: "No hay solicitudes con esos filtros", sub: "Cambia la búsqueda o quita los filtros." };
  if (filtros.value.carpeta === "TODAS") return { titulo: "Todavía no tienes solicitudes", sub: "Las que te pidan y las que pidas aparecerán aquí." };
  if (filtros.value.carpeta === "RECIBIDAS") return { titulo: "No hay solicitudes en esta carpeta", sub: "Cuando te pidan algo, aparecerá aquí." };
  return { titulo: "No hay solicitudes en esta carpeta", sub: "Cuando solicites algo, aparecerá aquí para que puedas dar seguimiento." };
});
</script>

<template>
  <div class="mc">
    <!-- atajos -->
    <aside
      v-if="!mdAndDown || seleccionada === null"
      class="mc__lado"
    >
      <p class="mc__atajos-tit">
        Mensajes
      </p>
      <nav class="mc__atajos">
        <button
          v-for="c in carpetas"
          :key="c.valor"
          type="button"
          class="mc__atajo"
          :class="{ 'mc__atajo--on': filtros.carpeta === c.valor }"
          @click="elegirCarpeta(c.valor)"
        >
          <v-icon size="20">
            {{ c.icono }}
          </v-icon>
          <span class="mc__atajo-txt">{{ c.titulo }}</span>
          <span
            v-if="nuevasDe(c.valor)"
            class="mc__num mc__num--nuevo"
            :title="`${nuevasDe(c.valor)} con novedades sin leer`"
          >{{ nuevasDe(c.valor) }}</span>
          <span
            v-else-if="abiertasDe(c.valor)"
            class="mc__num mc__num--abierta"
            :title="`${abiertasDe(c.valor)} pendientes o en proceso, ya vistas`"
          >{{ abiertasDe(c.valor) }}</span>
        </button>
      </nav>
      <div class="mc__leyenda">
        <span><i class="mc__punto mc__punto--nuevo" /> Nueva o con novedades</span>
        <span><i class="mc__punto mc__punto--abierta" /> Pendiente, ya vista</span>
      </div>
      <div class="mc__conexion">
        <i
          class="mc__punto"
          :class="conectado ? 'mc__punto--ok' : 'mc__punto--off'"
        />
        {{ conectado ? "Conectado" : "Sin conexión: los avisos llegarán al reconectar" }}
      </div>
    </aside>

    <div class="mc__main">
      <!-- barra superior: búsqueda, fechas y filtros -->
      <div
        v-if="!mdAndDown || seleccionada === null"
        class="mc__top"
      >
        <v-text-field
          v-model="busqueda"
          placeholder="Buscar por código, título, descripción, persona o comentario..."
          prepend-inner-icon="mdi-magnify"
          variant="solo"
          flat
          rounded="xl"
          hide-details
          clearable
          class="mc__buscar"
        />
        <v-menu
          :close-on-content-click="false"
          location="bottom end"
        >
          <template #activator="{ props: act }">
            <button
              type="button"
              v-bind="act"
              class="mc__pill-btn"
              :class="{ 'mc__pill-btn--on': filtros.desde || filtros.hasta }"
            >
              <v-icon size="20">
                mdi-calendar-month-outline
              </v-icon>
              {{ textoFechas }}
              <v-icon size="18">
                mdi-chevron-down
              </v-icon>
            </button>
          </template>
          <v-card
            class="mc__pop"
            rounded="lg"
          >
            <p class="mc__pop-tit">
              Fecha de creación
            </p>
            <FormatFecha
              v-model="filtros.desde"
              label="Desde"
              density="compact"
              clearable
              :error-messages="errorFechas"
            />
            <FormatFecha
              v-model="filtros.hasta"
              label="Hasta"
              density="compact"
              clearable
            />
            <v-btn
              v-if="filtros.desde || filtros.hasta"
              variant="text"
              size="small"
              @click="filtros.desde = null; filtros.hasta = null"
            >
              Quitar fechas
            </v-btn>
          </v-card>
        </v-menu>
        <v-menu
          :close-on-content-click="false"
          location="bottom end"
        >
          <template #activator="{ props: act }">
            <button
              type="button"
              v-bind="act"
              class="mc__pill-btn"
              :class="{ 'mc__pill-btn--on': filtros.prioridad }"
            >
              <v-icon size="20">
                mdi-filter-outline
              </v-icon>
              {{ textoFiltros }}
              <v-icon size="18">
                mdi-chevron-down
              </v-icon>
            </button>
          </template>
          <v-card
            class="mc__pop"
            rounded="lg"
          >
            <p class="mc__pop-tit">
              Prioridad
            </p>
            <v-select
              v-model="filtros.prioridad"
              :items="opcionesPrioridad"
              placeholder="Todas las prioridades"
              variant="outlined"
              density="compact"
              hide-details
              clearable
            />
            <v-btn
              v-if="hayFiltros"
              variant="text"
              size="small"
              prepend-icon="mdi-filter-remove-outline"
              class="mt-2"
              @click="limpiarFiltros"
            >
              Quitar todos los filtros
            </v-btn>
          </v-card>
        </v-menu>
        <v-btn
          v-if="puedeEnviar"
          color="#1a6bff"
          variant="flat"
          height="48"
          prepend-icon="mdi-plus"
          class="mc__nueva"
          @click="dialogNueva = true"
        >
          Nueva solicitud
        </v-btn>
      </div>

      <!-- encabezado de la carpeta -->
      <header
        v-if="!mdAndDown || seleccionada === null"
        class="mc__cab"
      >
        <div class="mc__cab-icono">
          <v-icon
            size="38"
            color="#1a6bff"
          >
            {{ carpetaActual.icono }}
          </v-icon>
        </div>
        <div>
          <h1 class="mc__titulo">
            {{ carpetaActual.titulo }}
          </h1>
          <p class="mc__subtitulo">
            {{ carpetaActual.subtitulo }}
          </p>
        </div>
      </header>

      <!-- pestañas por estado -->
      <div
        v-if="!mdAndDown || seleccionada === null"
        class="mc__tabs"
        role="tablist"
      >
        <button
          v-for="p in PESTANAS"
          :key="p.titulo"
          type="button"
          role="tab"
          class="mc__tab"
          :class="{ 'mc__tab--on': filtros.estado === p.valor }"
          :aria-selected="filtros.estado === p.valor"
          @click="filtros.estado = p.valor"
        >
          <v-icon size="18">
            {{ p.icono }}
          </v-icon>
          {{ p.titulo }} ({{ cuantasEn(p.valor) }})
        </button>
      </div>

      <div class="mc__cuerpo">
        <!-- lista -->
        <section
          v-if="!mdAndDown || seleccionada === null"
          class="mc__card mc__lista"
        >
          <v-progress-linear
            :active="cargando"
            indeterminate
            color="#1a6bff"
            height="3"
          />
          <div class="mc__filas">
            <div
              v-if="cargando && !tareas.length"
              class="mc__vacio"
            >
              <v-progress-circular
                indeterminate
                color="#1a6bff"
                size="32"
              />
              Buscando solicitudes...
            </div>
            <v-alert
              v-else-if="error"
              type="warning"
              variant="tonal"
              class="ma-4"
            >
              {{ error }}
            </v-alert>
            <div
              v-else-if="!tareas.length"
              class="mc__vacio"
            >
              <div class="mc__ilustracion">
                <v-icon
                  size="96"
                  color="#3b82f6"
                >
                  mdi-folder-open
                </v-icon>
                <v-icon
                  size="44"
                  color="#93c5fd"
                  class="mc__ilustracion-doc"
                >
                  mdi-file-document-outline
                </v-icon>
              </div>
              <p class="mc__vacio-tit">
                {{ textoVacio.titulo }}
              </p>
              <p class="mc__vacio-sub">
                {{ textoVacio.sub }}
              </p>
              <v-btn
                v-if="hayFiltros"
                variant="tonal"
                color="#1a6bff"
                prepend-icon="mdi-filter-remove-outline"
                @click="limpiarFiltros"
              >
                Quitar filtros
              </v-btn>
              <v-btn
                v-else-if="puedeEnviar"
                color="#1a6bff"
                variant="flat"
                size="large"
                prepend-icon="mdi-plus"
                @click="dialogNueva = true"
              >
                Nueva solicitud
              </v-btn>
            </div>
            <template v-else>
              <button
                v-for="t in tareas"
                :key="t.id"
                type="button"
                class="mc__fila"
                :class="{ 'mc__fila--nueva': t.sin_leer, 'mc__fila--on': seleccionada === t.id }"
                :title="`${t.codigo} · ${t.titulo}`"
                @click="seleccionada = t.id"
              >
                <span
                  class="mc__avatar"
                  :class="t.sin_leer ? 'mc__avatar--nuevo' : abierta(t) ? 'mc__avatar--abierta' : ''"
                >{{ iniciales(filtros.carpeta === "ENVIADAS" ? (t.destinatarios[0]?.nombre ?? "") : t.creador) }}</span>
                <span class="mc__fila-texto">
                  <span class="mc__fila-l1">
                    <span class="mc__persona">{{ personaDe(t) }}</span>
                    <span class="mc__fecha">{{ cuando(t.updated_at) }}</span>
                  </span>
                  <span class="mc__asunto">
                    <b>{{ t.titulo }}</b>
                    <span
                      v-if="t.ultimo_comentario"
                      class="mc__resumen"
                    > — {{ t.ultimo_comentario }}</span>
                  </span>
                  <span class="mc__chips">
                    <v-chip
                      :color="ESTADOS[t.estado].color"
                      size="x-small"
                      variant="tonal"
                      :prepend-icon="ESTADOS[t.estado].icono"
                    >
                      {{ ESTADOS[t.estado].titulo }}{{ t.avance !== null ? ` · ${t.avance}%` : "" }}
                    </v-chip>
                    <v-chip
                      :color="PRIORIDADES[t.prioridad].color"
                      size="x-small"
                      variant="outlined"
                    >
                      Prioridad {{ PRIORIDADES[t.prioridad].titulo.toLowerCase() }}
                    </v-chip>
                    <span
                      v-if="t.fecha_limite"
                      class="mc__limite"
                      :class="{ 'mc__limite--vencida': vencida(t) }"
                    >
                      <v-icon size="14">mdi-calendar-clock</v-icon>
                      {{ vencida(t) ? "Venció el" : "Hasta el" }} {{ fechaCorta(t.fecha_limite) }}
                    </span>
                    <span class="mc__codigo">{{ t.codigo }}</span>
                  </span>
                </span>
              </button>
            </template>
          </div>

          <footer class="mc__pie">
            <span>Mostrar:</span>
            <v-select
              v-model="filtros.por_pagina"
              :items="POR_PAGINA"
              variant="outlined"
              density="compact"
              hide-details
              class="mc__porpagina"
            />
            <span>por página</span>
            <span class="mc__rango">{{ rango }}</span>
            <v-spacer />
            <button
              type="button"
              class="mc__pag"
              aria-label="Página anterior"
              :disabled="cargando || filtros.pagina <= 1"
              @click="filtros.pagina--"
            >
              <v-icon size="18">
                mdi-chevron-left
              </v-icon>
            </button>
            <button
              v-for="n in botonesPagina"
              :key="n"
              type="button"
              class="mc__pag"
              :class="{ 'mc__pag--on': n === filtros.pagina }"
              :aria-current="n === filtros.pagina ? 'page' : undefined"
              :disabled="cargando"
              @click="filtros.pagina = n"
            >
              {{ n }}
            </button>
            <button
              type="button"
              class="mc__pag"
              aria-label="Página siguiente"
              :disabled="cargando || filtros.pagina >= paginas"
              @click="filtros.pagina++"
            >
              <v-icon size="18">
                mdi-chevron-right
              </v-icon>
            </button>
          </footer>
        </section>

        <!-- vista previa -->
        <section
          v-if="!mdAndDown || seleccionada !== null"
          class="mc__card mc__previa"
        >
          <header class="mc__previa-cab">
            <v-btn
              v-if="mdAndDown"
              icon="mdi-arrow-left"
              variant="text"
              size="small"
              aria-label="Volver a la lista"
              @click="seleccionada = null"
            />
            <v-icon size="22">
              mdi-eye-outline
            </v-icon>
            <span class="mc__previa-tit">Vista previa</span>
            <v-spacer />
            <button
              type="button"
              class="mc__icono-btn"
              title="Ver en pantalla completa"
              aria-label="Ver en pantalla completa"
              :disabled="seleccionada === null"
              @click="ampliada = true"
            >
              <v-icon size="20">
                mdi-arrow-expand
              </v-icon>
            </button>
          </header>
          <div class="mc__previa-cuerpo">
            <TareaDetalle
              v-if="seleccionada !== null && !ampliada"
              :id="seleccionada"
              :socket="socket"
              @cerrar="seleccionada = null"
              @cambio="refrescar"
            />
            <div
              v-else-if="seleccionada === null"
              class="mc__vacio"
            >
              <div class="mc__ilustracion mc__ilustracion--nube">
                <v-icon
                  size="84"
                  color="#cbd5e1"
                >
                  mdi-file-document-outline
                </v-icon>
                <v-icon
                  size="46"
                  color="#1a6bff"
                  class="mc__ilustracion-lupa"
                >
                  mdi-magnify
                </v-icon>
              </div>
              <p class="mc__vacio-tit">
                Selecciona una solicitud
              </p>
              <p class="mc__vacio-sub">
                para ver su detalle e historial
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>

    <v-dialog
      v-model="ampliada"
      fullscreen
      transition="dialog-bottom-transition"
    >
      <v-card>
        <TareaDetalle
          v-if="ampliada && seleccionada !== null"
          :id="seleccionada"
          :socket="socket"
          @cerrar="ampliada = false"
          @cambio="refrescar"
        />
      </v-card>
    </v-dialog>

    <NuevaTareaDialog
      v-model="dialogNueva"
      @creada="alCrear"
    />
  </div>
</template>

<style scoped>
.mc {
  --mc-azul: #1a6bff;
  --mc-fondo: #f3f6fb;
  display: grid; grid-template-columns: 230px minmax(0, 1fr);
  min-height: calc(100vh - 64px); background: var(--mc-fondo);
}
/* atajos (columna azul oscuro) */
.mc__lado {
  display: flex; flex-direction: column; gap: 6px; padding: 22px 14px 16px; align-self: stretch;
  background: linear-gradient(180deg, #0f1d3d 0%, #132650 70%, #18306a 100%); color: #e5ecff;
}
.mc__nueva { text-transform: none; font-weight: 700; letter-spacing: 0; border-radius: 14px; padding: 0 20px; }
.mc__atajos-tit { margin: 0 0 4px 8px; font-size: 0.8rem; font-weight: 700; color: #fff; }
.mc__atajos { display: flex; flex-direction: column; gap: 2px; }
.mc__atajo {
  display: flex; align-items: center; gap: 12px; padding: 9px 10px; border-radius: 10px;
  color: #d6e0f5; font-size: 0.9rem; text-align: left;
}
.mc__atajo:hover { background: rgba(255, 255, 255, 0.07); }
.mc__atajo--on { background: var(--mc-azul); color: #fff; font-weight: 600; }
.mc__atajo-txt { flex: 1; }
.mc__num { min-width: 22px; height: 22px; padding: 0 6px; border-radius: 11px; font-size: 0.75rem; font-weight: 700; line-height: 22px; text-align: center; }
.mc__num--nuevo { background: #e53935; color: #fff; }
.mc__num--abierta { background: #ffb300; color: #3e2723; }
.mc__leyenda { display: flex; flex-direction: column; gap: 6px; margin-top: auto; padding: 16px 8px 8px; font-size: 0.75rem; color: #b8c5e3; }
.mc__conexion {
  display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 10px;
  background: rgba(255, 255, 255, 0.06); font-size: 0.82rem; color: #fff;
}
.mc__punto { display: inline-block; flex: none; width: 10px; height: 10px; border-radius: 50%; margin-right: 4px; }
.mc__punto--nuevo { background: #e53935; }
.mc__punto--abierta { background: #ffb300; }
.mc__punto--ok { background: #22c55e; }
.mc__punto--off { background: #9ca3af; }

/* contenido */
.mc__main { display: flex; flex-direction: column; min-width: 0; padding: 20px 24px; gap: 16px; }
.mc__top { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
.mc__buscar { flex: 1 1 320px; max-width: 800px; }
.mc__buscar :deep(.v-field) { box-shadow: 0 1px 3px rgba(15, 29, 61, 0.08); background: #fff; }
.mc__pill-btn {
  display: inline-flex; align-items: center; gap: 8px; height: 48px; padding: 0 18px; border-radius: 14px;
  background: #fff; box-shadow: 0 1px 3px rgba(15, 29, 61, 0.08); color: #1f2937; font-size: 0.92rem; white-space: nowrap;
}
.mc__pill-btn--on { color: var(--mc-azul); font-weight: 600; box-shadow: 0 0 0 2px #cfe0ff; }
.mc__pop { display: flex; flex-direction: column; gap: 8px; width: 290px; padding: 14px; }
.mc__pop-tit { margin: 0; font-size: 0.8rem; font-weight: 700; color: #4b5563; text-transform: uppercase; letter-spacing: 0.04em; }
.mc__cab { display: flex; align-items: center; gap: 18px; }
.mc__cab-icono { display: grid; place-items: center; width: 76px; height: 76px; border-radius: 18px; background: #e3ecfb; }
.mc__titulo { margin: 0; font-size: 1.9rem; font-weight: 800; color: #0f172a; line-height: 1.2; }
.mc__subtitulo { margin: 2px 0 0; color: #4b5563; }
.mc__tabs { display: flex; flex-wrap: wrap; gap: 8px; }
.mc__tab {
  display: inline-flex; align-items: center; gap: 8px; padding: 9px 16px; border-radius: 999px;
  background: #fff; color: #1f2937; font-size: 0.88rem; box-shadow: 0 1px 2px rgba(15, 29, 61, 0.06);
}
.mc__tab:hover { background: #eef3fd; }
.mc__tab--on { background: var(--mc-azul); color: #fff; font-weight: 700; box-shadow: 0 6px 0 -3px var(--mc-azul); }
.mc__cuerpo { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 20px; flex: 1; min-height: 520px; }
.mc__card { display: flex; flex-direction: column; min-height: 0; background: #fff; border-radius: 16px; box-shadow: 0 2px 10px rgba(15, 29, 61, 0.06); overflow: hidden; }
.mc__filas { flex: 1; overflow-y: auto; max-height: calc(100vh - 380px); min-height: 380px; }

/* filas tipo correo */
.mc__fila {
  display: flex; gap: 14px; width: 100%; padding: 14px 18px; border-bottom: 1px solid #eef1f6;
  text-align: left; background: #fff;
}
.mc__fila:hover { background: #f6f9ff; }
.mc__fila--on { background: #e8f0fe; }
.mc__avatar {
  display: grid; place-items: center; flex: none; width: 40px; height: 40px; border-radius: 50%;
  background: #e5e7eb; color: #374151; font-size: 0.85rem; font-weight: 700; box-shadow: 0 0 0 3px #fff, 0 0 0 5px transparent;
}
.mc__avatar--nuevo { background: #fde2e1; color: #b71c1c; box-shadow: 0 0 0 3px #fff, 0 0 0 5px #e53935; }
.mc__avatar--abierta { background: #fff3cd; color: #7a4f00; box-shadow: 0 0 0 3px #fff, 0 0 0 5px #ffb300; }
.mc__fila-texto { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; }
.mc__fila-l1 { display: flex; gap: 10px; align-items: baseline; }
.mc__persona { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: #374151; font-size: 0.88rem; }
.mc__fecha { flex: none; font-size: 0.78rem; color: #6b7280; }
.mc__fila--nueva .mc__persona, .mc__fila--nueva .mc__fecha { font-weight: 700; color: #111827; }
.mc__asunto { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: #6b7280; font-size: 0.9rem; }
.mc__asunto b { color: #111827; font-weight: 600; }
.mc__fila--nueva .mc__asunto b { font-weight: 800; }
.mc__chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 2px; }
.mc__limite { display: inline-flex; align-items: center; gap: 3px; font-size: 0.75rem; color: #6b7280; }
.mc__limite--vencida { color: #c62828; font-weight: 600; }
.mc__codigo { margin-left: auto; font-size: 0.72rem; color: #9ca3af; }

/* pie con paginación */
.mc__pie { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 12px 18px; border-top: 1px solid #eef1f6; color: #1f2937; font-size: 0.92rem; }
.mc__porpagina { flex: 0 0 96px; }
.mc__rango { margin-left: 8px; font-size: 0.82rem; color: #6b7280; }
.mc__pag {
  display: grid; place-items: center; min-width: 38px; height: 38px; padding: 0 6px; border-radius: 50%;
  background: #f1f4f9; color: #374151; font-weight: 600;
}
.mc__pag:hover:not(:disabled) { background: #e3ecfb; }
.mc__pag:disabled { opacity: 0.45; cursor: default; }
.mc__pag--on { background: var(--mc-azul); color: #fff; }

/* vista previa */
.mc__previa-cab { display: flex; align-items: center; gap: 10px; padding: 14px 18px; background: #f8fafd; border-bottom: 1px solid #eef1f6; }
.mc__previa-tit { font-size: 1.05rem; font-weight: 700; color: #0f172a; }
.mc__icono-btn { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 10px; color: #1f2937; }
.mc__icono-btn:hover:not(:disabled) { background: #eef3fd; }
.mc__icono-btn:disabled { opacity: 0.35; cursor: default; }
.mc__previa-cuerpo { flex: 1; overflow-y: auto; max-height: calc(100vh - 330px); }

/* estados vacíos */
.mc__vacio { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; height: 100%; min-height: 360px; padding: 32px 20px; text-align: center; color: #4b5563; }
.mc__ilustracion { position: relative; display: grid; place-items: center; width: 190px; height: 190px; border-radius: 50%; background: radial-gradient(circle, #e6efff 0%, #f1f6ff 70%, transparent 71%); }
.mc__ilustracion-doc { position: absolute; top: 38px; right: 44px; transform: rotate(12deg); }
.mc__ilustracion--nube { width: 220px; height: 170px; border-radius: 90px; background: #eef3fb; }
.mc__ilustracion-lupa { position: absolute; right: 58px; bottom: 30px; }
.mc__vacio-tit { margin: 8px 0 0; font-size: 1.2rem; font-weight: 800; color: #0f172a; }
.mc__vacio-sub { margin: 0 0 8px; max-width: 420px; color: #4b5563; }

@media (max-width: 1279px) {
  .mc { grid-template-columns: 1fr; }
  .mc__lado { flex-direction: column; padding: 14px; }
  .mc__atajos { flex-direction: row; flex-wrap: wrap; }
  .mc__leyenda { flex-direction: row; gap: 16px; margin-top: 8px; }
  .mc__main { padding: 14px; }
  .mc__cuerpo { grid-template-columns: 1fr; }
  .mc__filas, .mc__previa-cuerpo { max-height: none; }
}
</style>
