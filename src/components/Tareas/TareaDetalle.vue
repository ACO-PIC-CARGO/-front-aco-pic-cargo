<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Swal from "sweetalert2";
import { notifySuccess } from "@/utils/request";
import { ESTADOS, PRIORIDADES, TAREA_AVISO_EVENT, abrirTarea, cambiarEstado, cuando, subirAdjunto } from "./tareasApi";
import type { AvisoTarea, CambioEstado, DetalleTarea } from "./tareasApi";

// Detalle de una solicitud: datos, avance, historial (cada paso con su comentario) y los cambios de estado
// que puede hacer el usuario. Destinatario: Responder / Volver a escribir comentario / Finalizar / Rechazar.
// Creador: Anular. Al volver a escribir un comentario, el mismo formulario permite finalizar la solicitud.
// Se usa dentro del diálogo del sobre y como panel de lectura en el historial (pantalla tipo correo).
type AvisoListener = (aviso: AvisoTarea) => void;
interface AvisoSource {
  on(event: string, listener: AvisoListener): unknown;
  off(event: string, listener: AvisoListener): unknown;
}
const props = defineProps<{ id: number | null; socket: AvisoSource }>();
const emit = defineEmits<{ cerrar: []; cambio: []; ocupado: [boolean] }>();

// boton: el de la lista de acciones; enviar: el que guarda en el formulario (si no, el mismo "boton")
type Accion = {
  estado: CambioEstado["estado"];
  titulo: string;
  boton: string;
  enviar?: string;
  icono: string;
  color: string;
  ayuda: string;
  // el formulario ofrece también "Finalizar" con el mismo comentario
  puedeFinalizar?: boolean;
};
const ACCIONES: Record<string, Accion> = {
  iniciar: { estado: "EN_PROCESO", titulo: "Responder", boton: "Responder", enviar: "Enviar respuesta", icono: "mdi-reply-outline",
    color: "blue-darken-1", ayuda: "Cuenta cómo vas a empezar o qué necesitas." },
  avance: { estado: "EN_PROCESO", titulo: "Volver a escribir comentario", boton: "Volver a escribir comentario", enviar: "Enviar respuesta",
    icono: "mdi-comment-edit-outline", color: "blue-darken-1", ayuda: "Cuenta qué avanzaste; la solicitud sigue En proceso.",
    puedeFinalizar: true },
  finalizar: { estado: "FINALIZADO", titulo: "Finalizar", boton: "Finalizar", icono: "mdi-check-circle-outline", color: "green-darken-1",
    ayuda: "Cuenta qué se hizo. La solicitud queda cerrada." },
  rechazar: { estado: "RECHAZADO", titulo: "Rechazar", boton: "Rechazar", icono: "mdi-close-circle-outline", color: "red-darken-1",
    ayuda: "Explica por qué no se puede hacer. La solicitud queda cerrada." },
  anular: { estado: "ANULADO", titulo: "Anular solicitud", boton: "Anular", icono: "mdi-cancel", color: "grey-darken-1",
    ayuda: "Explica por qué ya no hace falta. La solicitud queda cerrada." },
};

const detalle = ref<DetalleTarea | null>(null);
const cargando = ref(false);
const error = ref("");

const accion = ref<Accion | null>(null);
const comentario = ref("");
const usarAvance = ref(false);
const avance = ref(0);
const archivo = ref<File | null>(null);
const intento = ref(false);
const guardando = ref(false);
const pasoGuardar = ref("");
watch(guardando, (v) => emit("ocupado", v));

const tarea = computed(() => detalle.value?.tarea ?? null);
const abiertaT = computed(() => !!tarea.value && ["PENDIENTE", "EN_PROCESO"].includes(tarea.value.estado));
const acciones = computed<Accion[]>(() => {
  const t = tarea.value;
  if (!t || !abiertaT.value) return [];
  const lista: Accion[] = [];
  if (t.soy_destinatario && t.estado === "PENDIENTE") lista.push(ACCIONES.iniciar!, ACCIONES.rechazar!);
  if (t.soy_destinatario && t.estado === "EN_PROCESO") lista.push(ACCIONES.avance!, ACCIONES.finalizar!, ACCIONES.rechazar!);
  if (t.soy_creador) lista.push(ACCIONES.anular!);
  return lista;
});
// el avance (%) solo se pide al trabajar la tarea
const pideAvance = computed(() => accion.value?.estado === "EN_PROCESO");
const errorComentario = computed(() => (intento.value && !comentario.value.trim() ? "Escribe un comentario para este paso." : ""));

async function cargar(silencioso = false) {
  if (props.id === null) return;
  if (!silencioso) cargando.value = true;
  error.value = "";
  const r = await abrirTarea(props.id);
  cargando.value = false;
  if (!r.estadoflag || !r.data[0]) {
    error.value = r.mensaje || "No pudimos abrir la solicitud.";
    detalle.value = null;
    return;
  }
  detalle.value = r.data[0];
}

watch(() => props.id, (id) => {
  detalle.value = null;
  accion.value = null;
  if (id !== null) void cargar();
}, { immediate: true });

// si otro usuario la cambia mientras está abierta, se actualiza sola
function onAviso(aviso: AvisoTarea) {
  if (props.id !== null && aviso.id === props.id && !guardando.value) void cargar(true);
}
onMounted(() => props.socket.on(TAREA_AVISO_EVENT, onAviso));
onBeforeUnmount(() => props.socket.off(TAREA_AVISO_EVENT, onAviso));

function elegir(a: Accion) {
  accion.value = a;
  comentario.value = "";
  archivo.value = null;
  intento.value = false;
  usarAvance.value = tarea.value?.avance !== null && tarea.value?.avance !== undefined;
  avance.value = tarea.value?.avance ?? 0;
}

// a: la acción a guardar (por defecto la del formulario; "Finalizar" desde el formulario de comentario)
async function confirmar(a: Accion | null = accion.value) {
  intento.value = true;
  const t = tarea.value;
  if (!t || !a || !comentario.value.trim() || guardando.value) return;
  guardando.value = true;
  let idPath: number | null = null;
  if (archivo.value) {
    pasoGuardar.value = "Subiendo el archivo adjunto...";
    const subida = await subirAdjunto(archivo.value);
    if (!subida.id) {
      guardando.value = false;
      void Swal.fire({ icon: "warning", title: "No se guardó el cambio", text: subida.mensaje ?? "" });
      return;
    }
    idPath = subida.id;
  }
  pasoGuardar.value = "Guardando...";
  const r = await cambiarEstado(t.id, {
    estado: a.estado,
    comentario: comentario.value.trim(),
    avance: a.estado === "EN_PROCESO" && usarAvance.value ? avance.value : null,
    id_path: idPath,
  });
  guardando.value = false;
  if (!r.estadoflag) {
    void Swal.fire({ icon: "warning", title: "No se guardó el cambio", text: r.mensaje });
    await cargar(true);
    return;
  }
  accion.value = null;
  void notifySuccess(r.mensaje || "Cambio guardado.");
  emit("cambio");
  await cargar(true);
}

function cerrar() {
  if (guardando.value) return;
  emit("cerrar");
}

const fechaCorta = (f: string) => f.split("-").reverse().join("/");
const textoPaso = (p: DetalleTarea["historial"][number]) => {
  if (!p.estado_anterior) return "creó la solicitud";
  if (p.estado_anterior === p.estado_nuevo) return "registró un avance";
  return `la pasó a ${ESTADOS[p.estado_nuevo].titulo}`;
};
</script>

<template>
  <div class="tdet">
    <div>
      <header class="tdet__cab">
        <v-icon color="primary">
          mdi-clipboard-text-outline
        </v-icon>
        <span class="tdet__titulo">{{ tarea ? tarea.titulo : "Solicitud de tarea" }}</span>
        <v-spacer />
        <span
          v-if="tarea"
          class="tdet__codigo"
        >{{ tarea.codigo }}</span>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="Cerrar"
          :disabled="guardando"
          @click="cerrar"
        />
      </header>

      <div class="tdet__cuerpo">
        <div
          v-if="cargando"
          class="tdet__cargando"
        >
          <v-progress-circular
            indeterminate
            color="primary"
            size="24"
          />
          Abriendo la solicitud...
        </div>
        <v-alert
          v-else-if="error"
          type="warning"
          variant="tonal"
        >
          {{ error }}
        </v-alert>

        <template v-else-if="detalle && tarea">
          <div class="tdet__chips">
            <v-chip
              :color="ESTADOS[tarea.estado].color"
              variant="flat"
              size="small"
              :prepend-icon="ESTADOS[tarea.estado].icono"
            >
              {{ ESTADOS[tarea.estado].titulo }}
            </v-chip>
            <v-chip
              :color="PRIORIDADES[tarea.prioridad].color"
              variant="outlined"
              size="small"
            >
              Prioridad {{ PRIORIDADES[tarea.prioridad].titulo.toLowerCase() }}
            </v-chip>
            <v-chip
              v-if="tarea.fecha_limite"
              variant="text"
              size="small"
              prepend-icon="mdi-calendar-clock"
            >
              Fecha límite: {{ fechaCorta(tarea.fecha_limite) }}
            </v-chip>
          </div>

          <dl class="tdet__datos">
            <dt>Enviada por</dt>
            <dd>{{ tarea.creador }} · {{ cuando(tarea.created_at) }}</dd>
            <dt>Para</dt>
            <dd>{{ tarea.destinatarios.map((d) => d.nombre).join(", ") }}</dd>
          </dl>

          <div
            v-if="tarea.avance !== null"
            class="tdet__avance"
          >
            <span>Avance</span>
            <v-progress-linear
              :model-value="tarea.avance"
              :color="ESTADOS[tarea.estado].color"
              height="14"
              rounded
            >
              <strong class="tdet__pct">{{ tarea.avance }}%</strong>
            </v-progress-linear>
          </div>

          <h4 class="tdet__sub">
            Descripción
          </h4>
          <p class="tdet__desc">
            {{ detalle.descripcion }}
          </p>
          <v-btn
            v-if="detalle.adjunto"
            :href="detalle.adjunto.ruta"
            target="_blank"
            rel="noopener"
            variant="tonal"
            size="small"
            prepend-icon="mdi-eye-outline"
            class="mb-2"
          >
            Ver adjunto: {{ detalle.adjunto.nombre }}
          </v-btn>

          <!-- acciones que puede hacer este usuario -->
          <div
            v-if="acciones.length && !accion"
            class="tdet__acciones"
          >
            <v-btn
              v-for="a in acciones"
              :key="a.titulo"
              :color="a.color"
              :variant="a.estado === 'RECHAZADO' || a.estado === 'ANULADO' ? 'outlined' : 'flat'"
              :prepend-icon="a.icono"
              @click="elegir(a)"
            >
              {{ a.boton }}
            </v-btn>
          </div>

          <v-card
            v-if="accion"
            variant="outlined"
            class="tdet__form"
          >
            <v-card-title class="d-flex align-center ga-2 text-body-large font-weight-bold">
              <v-icon :color="accion.color">
                {{ accion.icono }}
              </v-icon>
              {{ accion.titulo }}
            </v-card-title>
            <v-card-text>
              <v-textarea
                v-model="comentario"
                label="Comentario *"
                :placeholder="accion.ayuda"
                variant="outlined"
                rows="3"
                auto-grow
                counter="4000"
                maxlength="4000"
                autofocus
                :disabled="guardando"
                :error-messages="errorComentario"
              />
              <template v-if="pideAvance">
                <v-checkbox
                  v-model="usarAvance"
                  label="Indicar el avance (%) — opcional"
                  density="compact"
                  hide-details
                  :disabled="guardando"
                />
                <v-slider
                  v-if="usarAvance"
                  v-model="avance"
                  :min="0"
                  :max="100"
                  :step="5"
                  color="blue-darken-1"
                  thumb-label="always"
                  class="mt-6"
                  :disabled="guardando"
                >
                  <template #append>
                    <strong>{{ avance }}%</strong>
                  </template>
                </v-slider>
              </template>
              <v-file-input
                v-model="archivo"
                label="Archivo adjunto (opcional)"
                variant="outlined"
                density="compact"
                prepend-icon=""
                prepend-inner-icon="mdi-paperclip"
                show-size
                class="mt-2"
                :disabled="guardando"
              />
            </v-card-text>
            <v-card-actions class="tdet__form-acciones">
              <span
                v-if="guardando"
                class="tdet__paso"
              >{{ pasoGuardar }}</span>
              <v-spacer />
              <v-btn
                variant="text"
                :disabled="guardando"
                @click="accion = null"
              >
                Cancelar
              </v-btn>
              <v-btn
                v-if="accion.puedeFinalizar"
                color="green-darken-1"
                variant="outlined"
                prepend-icon="mdi-check-circle-outline"
                :disabled="guardando"
                @click="confirmar(ACCIONES.finalizar!)"
              >
                Enviar respuesta y finalizar
              </v-btn>
              <v-btn
                :color="accion.color"
                variant="flat"
                :prepend-icon="accion.icono"
                :loading="guardando"
                @click="confirmar()"
              >
                {{ accion.enviar ?? accion.boton }}
              </v-btn>
            </v-card-actions>
          </v-card>

          <h4 class="tdet__sub mt-4">
            Historial
          </h4>
          <v-timeline
            side="end"
            density="compact"
            align="start"
            truncate-line="both"
          >
            <v-timeline-item
              v-for="p in [...detalle.historial].reverse()"
              :key="p.id"
              :dot-color="ESTADOS[p.estado_nuevo].color"
              :icon="ESTADOS[p.estado_nuevo].icono"
              size="small"
            >
              <div class="tdet__paso-cab">
                <strong>{{ p.usuario }}</strong> {{ textoPaso(p) }}
                <span class="tdet__cuando">{{ cuando(p.created_at) }}</span>
              </div>
              <div
                v-if="p.avance !== null"
                class="tdet__paso-avance"
              >
                Avance: {{ p.avance }}%
              </div>
              <p
                v-if="p.comentario"
                class="tdet__comentario"
              >
                {{ p.comentario }}
              </p>
              <v-btn
                v-if="p.adjunto && p.estado_anterior"
                :href="p.adjunto.ruta"
                target="_blank"
                rel="noopener"
                variant="text"
                size="small"
                prepend-icon="mdi-eye-outline"
              >
                Ver adjunto: {{ p.adjunto.nombre }}
              </v-btn>
            </v-timeline-item>
          </v-timeline>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tdet__cab { display: flex; align-items: center; gap: 8px; padding: 16px 16px 8px 24px; font-size: 1.15rem; font-weight: 500; }
.tdet__cuerpo { padding: 8px 24px 20px; }
.tdet__titulo { white-space: normal; overflow-wrap: anywhere; line-height: 1.3; }
.tdet__codigo { font-size: 0.8rem; color: #6b7280; font-weight: 500; }
.tdet__cargando { display: flex; align-items: center; gap: 10px; padding: 24px 0; color: #4b5563; }
.tdet__chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.tdet__datos { display: grid; grid-template-columns: max-content 1fr; gap: 4px 12px; margin-bottom: 12px; font-size: 0.9rem; }
.tdet__datos dt { color: #6b7280; }
.tdet__avance { display: grid; grid-template-columns: max-content 1fr; gap: 12px; align-items: center; margin-bottom: 12px; font-size: 0.9rem; color: #6b7280; }
.tdet__pct { font-size: 0.7rem; color: #fff; }
.tdet__sub { font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.04em; color: #6b7280; margin-bottom: 4px; }
.tdet__desc { white-space: pre-wrap; overflow-wrap: anywhere; margin-bottom: 8px; }
.tdet__acciones { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
.tdet__form { margin: 12px 0; border-color: #c7d2fe; }
.tdet__paso { font-size: 0.85rem; color: #4b5563; }
.tdet__paso-cab { font-size: 0.9rem; }
.tdet__cuando { margin-left: 6px; font-size: 0.75rem; color: #6b7280; }
.tdet__paso-avance { font-size: 0.8rem; color: #1e6fd9; font-weight: 600; }
.tdet__comentario { margin: 2px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; color: #374151; }
.tdet__form-acciones {
  flex-wrap: wrap;
  gap: 8px;
}
.tdet__form-acciones > .v-btn {
  margin-inline-start: 0 !important;
}
</style>
