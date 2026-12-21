<script setup lang="ts">
import { computed, mergeProps, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useDisplay } from "vuetify";
import { sessionBranchId } from "@/utils/sesion";
import { infoDeAviso, useAlertaRegistro } from "@/composables/useAlertaRegistro";
import NuevaTareaDialog from "./NuevaTareaDialog.vue";
import TareaDetalleDialog from "./TareaDetalleDialog.vue";
import { ESTADOS, PRIORIDADES, TAREA_AVISO_EVENT, cuando, estadoSesion, listarTareas } from "./tareasApi";
import type { AvisoTarea, Bandeja, Tarea } from "./tareasApi";

// Botón "Mensajes" de la cabecera (antes un sobre solo, que no se entendía): solo las solicitudes abiertas (pendientes / en proceso); todo lo demás en "Ver historial".
// Solicitudes recibidas (asignadas) y enviadas. El contador son las recibidas abiertas
// (pendientes / en proceso) para recordarlas; lo sin leer se marca con el punto azul y el icono de alerta.
// El icono hereda el color de texto de la barra (la barra cambia de color según la pantalla).
type AvisoListener = (aviso: AvisoTarea) => void;
interface AvisoSource {
  on(event: string, listener: AvisoListener): unknown;
  off(event: string, listener: AvisoListener): unknown;
  on(event: "connect", listener: () => void): unknown;
  off(event: "connect", listener: () => void): unknown;
}
const props = defineProps<{ socket: AvisoSource }>();

const abierto = ref(false);
const bandeja = ref<Bandeja>("RECIBIDAS");
const router = useRouter();
// en celular solo el icono; en pantallas grandes, icono + "Mensajes"
const { smAndDown } = useDisplay();
const tareas = ref<Tarea[]>([]);
const cargando = ref(false);
const error = ref("");
const sinLeer = ref(0);
const recibidasAbiertas = ref(0);
const enviadasAbiertas = ref(0);
const puedeEnviar = ref(false);
const dialogNueva = ref(false);
const detalleId = ref<number | null>(null);
// aviso emergente al llegar algo nuevo
const toast = ref(false);
const toastTexto = ref("");
const toastTarea = ref<number | null>(null);
// Registro de alertas (GERENCIA): cada aviso de tarea mostrado (con su imagen) y el botón que se pulse
const toastAviso = ref<{ aviso: AvisoTarea; vez: number } | null>(null);
const toastRef = ref<{ contentEl?: HTMLElement | null } | null>(null);
useAlertaRegistro(
  computed(() => toastRef.value?.contentEl ?? null),
  computed(() =>
    toast.value && toastAviso.value
      ? { ...infoDeAviso(TAREA_AVISO_EVENT, "TAREA", toastAviso.value.aviso), instancia: toastAviso.value.vez }
      : null,
  ),
);

const etiquetaContador = computed(() => (recibidasAbiertas.value > 99 ? "99+" : String(recibidasAbiertas.value)));
const tituloBoton = computed(() => {
  const partes = [
    recibidasAbiertas.value ? `${recibidasAbiertas.value} por atender` : "",
    sinLeer.value ? `${sinLeer.value} con novedades sin leer` : "",
  ].filter(Boolean);
  return partes.length ? `Mensajes (solicitudes de tareas): ${partes.join(", ")}` : "Mensajes (solicitudes de tareas)";
});
// segunda línea del tooltip: cuántas hay por atender / sin leer
const detalleTip = computed(() =>
  [
    recibidasAbiertas.value ? `${recibidasAbiertas.value} por atender` : "",
    sinLeer.value ? `${sinLeer.value} sin leer` : "",
  ].filter(Boolean).join(" · "),
);

async function refrescarEstado() {
  const r = await estadoSesion();
  const [fila] = r.estadoflag ? r.data : [];
  if (!fila) return;
  sinLeer.value = fila.sin_leer ?? 0;
  recibidasAbiertas.value = fila.recibidas_abiertas ?? 0;
  enviadasAbiertas.value = fila.enviadas_abiertas ?? 0;
  puedeEnviar.value = !!fila.puede_enviar;
}

async function cargarLista() {
  cargando.value = true;
  error.value = "";
  const r = await listarTareas(bandeja.value, true);
  cargando.value = false;
  if (!r.estadoflag) {
    error.value = r.mensaje;
    tareas.value = [];
    return;
  }
  tareas.value = r.data.map((x) => x.tarea);
}

watch(bandeja, () => void cargarLista());
watch(abierto, (v) => {
  if (v) void Promise.all([cargarLista(), refrescarEstado()]);
});

function onAviso(aviso: AvisoTarea) {
  if (Number(aviso.branch_id) !== Number(sessionBranchId())) return;
  void refrescarEstado();
  if (abierto.value) void cargarLista();
  if (aviso.id && detalleId.value === aviso.id) return; // el detalle abierto se refresca solo
  const estado = aviso.estado ? ESTADOS[aviso.estado].titulo.toLowerCase() : "";
  toastTexto.value = aviso.accion === "CREADA"
    ? `${aviso.creador} te envió una solicitud: "${aviso.titulo}"`
    : `${aviso.ultimo_usuario ?? "Alguien"} cambió "${aviso.titulo}" a ${estado}`;
  toastTarea.value = aviso.id ?? null;
  toastAviso.value = { aviso, vez: (toastAviso.value?.vez ?? 0) + 1 };
  toast.value = true;
}
const onConnect = () => void refrescarEstado();

onMounted(() => {
  props.socket.on(TAREA_AVISO_EVENT, onAviso);
  props.socket.on("connect", onConnect);
  void refrescarEstado();
});
onBeforeUnmount(() => {
  props.socket.off(TAREA_AVISO_EVENT, onAviso);
  props.socket.off("connect", onConnect);
});

function ver(id: number) {
  abierto.value = false;
  toast.value = false;
  detalleId.value = id;
}
function nueva() {
  abierto.value = false;
  dialogNueva.value = true;
}
function alCrear() {
  bandeja.value = "ENVIADAS";
  void refrescarEstado();
}
function verHistorial() {
  abierto.value = false;
  // "Ver todos": todas las mías (asignadas y enviadas), con todos sus estados
  void router.push({ name: "tareasHistorial", query: { carpeta: "TODAS" } });
}
function alCerrarDetalle() {
  detalleId.value = null;
  void refrescarEstado();
  if (abierto.value) void cargarLista();
}
const personaDe = (t: Tarea) =>
  bandeja.value === "RECIBIDAS" ? `De: ${t.creador}` : `Para: ${t.destinatarios.map((d) => d.nombre).join(", ")}`;
const vencida = (t: Tarea) =>
  !!t.fecha_limite && ["PENDIENTE", "EN_PROCESO"].includes(t.estado) && t.fecha_limite < new Date().toISOString().slice(0, 10);
const fechaCorta = (f: string) => f.split("-").reverse().join("/");
</script>

<template>
  <v-menu
    v-model="abierto"
    :close-on-content-click="false"
    location="bottom end"
    offset="8"
  >
    <template #activator="{ props: activador }">
      <!-- al pasar el mouse: qué es este botón -->
      <v-tooltip
        location="bottom end"
        :disabled="abierto"
        content-class="tban__tip"
      >
        <template #activator="{ props: tip }">
          <!-- celular: solo el icono con contador -->
          <v-btn
            v-if="smAndDown"
            v-bind="mergeProps(activador, tip)"
            icon
            variant="text"
            class="tban__boton mx-1"
            :aria-label="tituloBoton"
          >
            <!-- rojo: hay novedades sin leer; amarillo: solo pendientes ya vistas -->
            <v-badge
              :model-value="recibidasAbiertas > 0 || sinLeer > 0"
              :content="recibidasAbiertas > 0 ? etiquetaContador : undefined"
              :dot="recibidasAbiertas === 0"
              :color="sinLeer > 0 ? 'error' : 'amber-darken-1'"
              :class="{ 'tban__badge--visto': sinLeer === 0 }"
              bordered
            >
              <v-icon>{{ sinLeer ? "mdi-message-alert-outline" : "mdi-message-text-outline" }}</v-icon>
            </v-badge>
          </v-btn>
          <!-- pantallas grandes: píldora azul "Mensajes" con contador a la derecha -->
          <v-btn
            v-else
            v-bind="mergeProps(activador, tip)"
            color="primary"
            variant="flat"
            rounded="pill"
            height="42"
            class="tban__boton tban__boton--pildora mx-2"
            :aria-label="tituloBoton"
          >
            <v-badge
              :model-value="recibidasAbiertas > 0 || sinLeer > 0"
              dot
              :color="sinLeer > 0 ? 'error' : 'amber-darken-1'"
              offset-x="-2"
              offset-y="-2"
            >
              <v-icon size="24">
                {{ sinLeer ? "mdi-message-alert-outline" : "mdi-message-text-outline" }}
              </v-icon>
            </v-badge>
            <span class="tban__etiqueta">Mensajes</span>
            <span
              v-if="recibidasAbiertas > 0"
              class="tban__contador"
              :class="sinLeer > 0 ? 'tban__contador--nuevo' : 'tban__contador--visto'"
            >{{ etiquetaContador }}</span>
          </v-btn>
        </template>
        <div class="tban__tip-fila">
          <v-icon size="16">
            mdi-information-outline
          </v-icon>
          <div>
            <div>Comunicación interna con tu equipo</div>
            <div
              v-if="detalleTip"
              class="tban__tip-detalle"
            >
              {{ detalleTip }}
            </div>
          </div>
        </div>
      </v-tooltip>
    </template>

    <v-card
      class="tban"
      elevation="5"
    >
      <header class="tban__cab">
        <v-icon
          size="22"
          color="primary"
        >
          mdi-clipboard-check-outline
        </v-icon>
        <span class="tban__titulo">Mensajes</span>
        <v-btn
          v-if="puedeEnviar"
          color="primary"
          variant="flat"
          size="small"
          prepend-icon="mdi-plus"
          @click="nueva"
        >
          Nueva solicitud
        </v-btn>
      </header>

      <v-tabs
        v-model="bandeja"
        density="compact"
        color="primary"
        grow
      >
        <v-tab value="RECIBIDAS">
          <v-icon start>
            mdi-inbox-arrow-down-outline
          </v-icon>Asignadas a mí{{ recibidasAbiertas ? ` (${recibidasAbiertas})` : "" }}
        </v-tab>
        <v-tab value="ENVIADAS">
          <v-icon start>
            mdi-send-outline
          </v-icon>Enviadas por mí{{ enviadasAbiertas ? ` (${enviadasAbiertas})` : "" }}
        </v-tab>
      </v-tabs>

      <div class="tban__cuerpo">
        <div
          v-if="cargando"
          class="tban__vacio"
        >
          <v-progress-circular
            indeterminate
            color="primary"
            size="24"
          />
          Cargando solicitudes...
        </div>
        <v-alert
          v-else-if="error"
          type="warning"
          variant="tonal"
          density="compact"
          class="ma-3"
        >
          {{ error }}
        </v-alert>
        <div
          v-else-if="!tareas.length"
          class="tban__vacio"
        >
          <v-icon
            size="36"
            color="grey-lighten-1"
          >
            mdi-email-open-outline
          </v-icon>
          {{ bandeja === "RECIBIDAS" ? "No tienes solicitudes por atender." : "No tienes solicitudes enviadas abiertas." }}
        </div>
        <v-virtual-scroll
          v-else
          :items="tareas"
          :height="Math.min(tareas.length, 5) * 92"
          item-key="id"
        >
          <template #default="{ item: t }">
            <button
              type="button"
              class="tban__item"
              :class="{ 'tban__item--nuevo': t.sin_leer }"
              :title="`${t.titulo} · ${personaDe(t)}`"
              @click="ver(t.id)"
            >
              <span
                class="tban__punto"
                :class="t.sin_leer ? 'tban__punto--nuevo' : ['PENDIENTE', 'EN_PROCESO'].includes(t.estado) ? 'tban__punto--visto' : ''"
                :aria-label="t.sin_leer ? 'Nueva, sin leer' : undefined"
              />
              <span class="tban__texto">
                <span class="tban__fila1">
                  <span class="tban__nombre">{{ t.titulo }}</span>
                  <span class="tban__cuando">{{ cuando(t.updated_at) }}</span>
                </span>
                <span class="tban__persona">{{ personaDe(t) }}</span>
                <span class="tban__chips">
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
                  <v-chip
                    v-if="t.fecha_limite"
                    :color="vencida(t) ? 'red-darken-1' : 'grey-darken-1'"
                    size="x-small"
                    variant="text"
                    prepend-icon="mdi-calendar-clock"
                  >
                    {{ vencida(t) ? "Venció el" : "Hasta el" }} {{ fechaCorta(t.fecha_limite) }}
                  </v-chip>
                </span>
              </span>
            </button>
          </template>
        </v-virtual-scroll>
      </div>
      <footer class="tban__pie">
        <v-btn
          variant="text"
          color="primary"
          prepend-icon="mdi-forum-outline"
          @click="verHistorial"
        >
          Ver todos los mensajes
        </v-btn>
      </footer>
    </v-card>
  </v-menu>

  <NuevaTareaDialog
    v-model="dialogNueva"
    @creada="alCrear"
  />
  <TareaDetalleDialog
    :id="detalleId"
    :socket="socket"
    @cerrar="alCerrarDetalle"
  />

  <v-snackbar
    ref="toastRef"
    v-model="toast"
    location="top right"
    timeout="8000"
    color="white"
    class="tban__toast"
  >
    <div class="d-flex align-center ga-2">
      <v-icon color="primary">
        mdi-email-alert-outline
      </v-icon>
      <span>{{ toastTexto }}</span>
    </div>
    <template #actions>
      <v-btn
        v-if="toastTarea"
        color="primary"
        variant="text"
        prepend-icon="mdi-eye-outline"
        @click="ver(toastTarea)"
      >
        Ver
      </v-btn>
      <v-btn
        variant="text"
        icon="mdi-close"
        aria-label="Cerrar aviso"
        @click="toast = false"
      />
    </template>
  </v-snackbar>
</template>

<style scoped>
/* sin color propio: toma el color de texto de la barra, que cambia según la pantalla */
.tban__boton { color: inherit; text-transform: none; letter-spacing: 0; }
.tban__etiqueta { margin-left: 10px; font-weight: 600; font-size: 0.95rem; }
.tban__boton--pildora { color: #fff; padding: 0 12px 0 16px; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25); }
.tban__contador {
  margin-left: 10px; min-width: 24px; height: 24px; padding: 0 7px; border-radius: 12px;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 0.8rem; font-weight: 700; line-height: 1;
}
.tban__contador--nuevo { background: #e53935; color: #fff; }
.tban__contador--visto { background: #ffb300; color: #3e2723; }
.tban__tip-fila { display: flex; gap: 8px; align-items: flex-start; max-width: 220px; }
.tban__tip-detalle { font-size: 0.78rem; opacity: 0.75; margin-top: 2px; }
.tban { width: 440px; max-width: calc(100vw - 24px); }
.tban__cab { display: flex; align-items: center; gap: 8px; padding: 12px 14px 8px; }
.tban__titulo { flex: 1; font-weight: 600; font-size: 1rem; }
.tban__pie { display: flex; justify-content: center; padding: 6px; border-top: 1px solid #eef0f3; }
.tban__cuerpo { min-height: 120px; }
.tban__vacio { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 28px 12px; color: #6b7280; text-align: center; }
.tban__item {
  display: flex; gap: 10px; width: 100%; height: 92px; padding: 10px 14px; text-align: left;
  border-bottom: 1px solid #eef0f3; background: #fff; cursor: pointer;
}
.tban__item:hover { background: #f5f7fb; }
.tban__item--nuevo { background: #fff4f4; }
.tban__punto { flex: none; width: 9px; height: 9px; margin-top: 6px; border-radius: 50%; }
.tban__punto--nuevo { background: #e53935; }
.tban__punto--visto { background: #ffb300; }
/* amarillo con número oscuro para que se lea */
.tban__badge--visto :deep(.v-badge__badge) { color: #3e2723; }
.tban__texto { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.tban__fila1 { display: flex; gap: 8px; align-items: baseline; }
.tban__nombre { flex: 1; font-weight: 600; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
.tban__item--nuevo .tban__nombre { color: #b71c1c; }
.tban__cuando { flex: none; font-size: 0.75rem; color: #6b7280; }
.tban__persona { font-size: 0.8rem; color: #4b5563; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tban__chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 2px; }
.tban__toast :deep(.v-snackbar__content) { color: #1f2937; }
</style>

<style>
/* tooltip del botón Mensajes (se teletransporta fuera del componente): tarjeta blanca */
.v-tooltip > .v-overlay__content.tban__tip {
  background: #fff; color: #1f2937; border-radius: 10px; padding: 10px 12px;
  font-size: 0.85rem; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18);
}
</style>
