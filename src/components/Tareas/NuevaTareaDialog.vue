<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Swal from "sweetalert2";
import { notifySuccess } from "@/utils/request";
import SelectArbol from "@/components/Configuracion/SelectArbol.vue";
import type { GrupoLista } from "@/components/Configuracion/ListaDestinatarios.vue";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import { PRIORIDADES, crearTarea, listarUsuarios, subirAdjunto } from "./tareasApi";
import type { Prioridad, UsuarioTarea } from "./tareasApi";

// Nueva solicitud de tarea: a quién (árbol Rol › Usuario), título, descripción, prioridad,
// fecha límite y adjunto opcionales.
// Hoy se envía a una sola persona; para varias, quitar :multiple="false" del combo (BD y API ya aceptan varios).
const abierto = defineModel<boolean>({ required: true });
const emit = defineEmits<{ creada: [] }>();

const usuarios = ref<UsuarioTarea[]>([]);
const cargando = ref(false);
const errorCarga = ref("");
const enviando = ref(false);
const pasoEnvio = ref("");

const destinos = ref<number[]>([]);
const titulo = ref("");
const descripcion = ref("");
const prioridad = ref<Prioridad>("MEDIA");
const fechaLimite = ref<string | null>(null);
const archivo = ref<File | null>(null);
const intento = ref(false);

const hoy = () => new Date().toISOString().slice(0, 10);
const errores = computed(() => ({
  destinos: destinos.value.length ? "" : "Elige a quién le envías la solicitud.",
  titulo: titulo.value.trim() ? "" : "Escribe un título.",
  descripcion: descripcion.value.trim() ? "" : "Describe la tarea.",
  fecha: fechaLimite.value && fechaLimite.value < hoy() ? "La fecha límite no puede ser anterior a hoy." : "",
}));
const valido = computed(() => Object.values(errores.value).every((e) => !e));
const mostrar = (campo: keyof typeof errores.value) => (intento.value ? errores.value[campo] : "");

// "Juanito Pérez (juanito@empresa.com)"; un usuario con varios roles sale en cada uno
const grupos = computed<GrupoLista[]>(() => {
  const mapa = new Map<string, GrupoLista>();
  const grupo = (key: string, title: string) => {
    if (!mapa.has(key)) mapa.set(key, { key, title, items: [] });
    return mapa.get(key)!;
  };
  for (const u of usuarios.value) {
    const item = { value: u.id_user, title: `${u.nombre}${u.email ? ` (${u.email})` : ""}`, subtitle: u.usuario };
    if (!u.roles.length) grupo("~sin-rol", "Sin rol").items.push(item);
    for (const r of u.roles) grupo(`r${r.id_position}`, r.nombre).items.push(item);
  }
  return [...mapa.values()].sort((a, b) =>
    a.key.startsWith("~") === b.key.startsWith("~") ? a.title.localeCompare(b.title) : a.key.startsWith("~") ? 1 : -1);
});

async function cargarUsuarios() {
  cargando.value = true;
  errorCarga.value = "";
  const r = await listarUsuarios();
  cargando.value = false;
  if (!r.estadoflag) {
    errorCarga.value = r.mensaje;
    return;
  }
  usuarios.value = r.data;
}

function limpiar() {
  destinos.value = [];
  titulo.value = "";
  descripcion.value = "";
  prioridad.value = "MEDIA";
  fechaLimite.value = null;
  archivo.value = null;
  intento.value = false;
}

watch(abierto, (v) => {
  if (!v) return;
  limpiar();
  void cargarUsuarios();
});

async function enviar() {
  intento.value = true;
  if (!valido.value || enviando.value) return;
  enviando.value = true;
  let idPath: number | null = null;
  if (archivo.value) {
    pasoEnvio.value = "Subiendo el archivo adjunto...";
    const subida = await subirAdjunto(archivo.value);
    if (!subida.id) {
      enviando.value = false;
      void Swal.fire({ icon: "warning", title: "No se envió la solicitud", text: subida.mensaje ?? "" });
      return;
    }
    idPath = subida.id;
  }
  pasoEnvio.value = "Enviando la solicitud...";
  const r = await crearTarea({
    titulo: titulo.value.trim(),
    descripcion: descripcion.value.trim(),
    destinos: destinos.value,
    prioridad: prioridad.value,
    fecha_limite: fechaLimite.value || null,
    id_path: idPath,
  });
  enviando.value = false;
  if (!r.estadoflag) {
    void Swal.fire({ icon: "warning", title: "No se envió la solicitud", text: r.mensaje });
    return;
  }
  abierto.value = false;
  emit("creada");
  void notifySuccess(r.mensaje || "Solicitud enviada.");
}
</script>

<template>
  <v-dialog
    v-model="abierto"
    max-width="640"
    :persistent="enviando"
    scrollable
  >
    <v-card>
      <v-card-title class="d-flex align-center ga-2 pt-4">
        <v-icon color="primary">
          mdi-clipboard-plus-outline
        </v-icon>
        Nueva solicitud de tarea
        <v-spacer />
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="Cerrar"
          :disabled="enviando"
          @click="abierto = false"
        />
      </v-card-title>

      <v-card-text>
        <div
          v-if="cargando"
          class="ntar__cargando"
        >
          <v-progress-circular
            indeterminate
            color="primary"
            size="24"
          />
          Cargando los usuarios de la sucursal...
        </div>
        <v-alert
          v-else-if="errorCarga"
          type="warning"
          variant="tonal"
        >
          {{ errorCarga }}
          <template #append>
            <v-btn
              variant="text"
              color="primary"
              @click="cargarUsuarios"
            >
              Reintentar
            </v-btn>
          </template>
        </v-alert>

        <template v-else>
          <label class="ntar__label">¿A quién se la envías? *</label>
          <SelectArbol
            v-model="destinos"
            :grupos="grupos"
            :multiple="false"
            :disabled="enviando"
            placeholder="Busca por rol, nombre o correo..."
            icon="mdi-account-arrow-right-outline"
            buscar-placeholder="Buscar rol, usuario o correo..."
            sin-resultados="No hay usuarios con ese texto en la sucursal"
            nombre-plural="usuarios elegidos"
          />
          <p
            v-if="mostrar('destinos')"
            class="ntar__error"
          >
            {{ mostrar("destinos") }}
          </p>

          <v-text-field
            v-model="titulo"
            label="Título *"
            placeholder="Ej.: Revisar las facturas de noviembre"
            variant="outlined"
            density="comfortable"
            counter="150"
            maxlength="150"
            class="mt-4"
            :disabled="enviando"
            :error-messages="mostrar('titulo')"
          />
          <v-textarea
            v-model="descripcion"
            label="Descripción de la tarea *"
            placeholder="Qué hay que hacer, con qué datos y cualquier detalle útil"
            variant="outlined"
            density="comfortable"
            rows="4"
            auto-grow
            counter="4000"
            maxlength="4000"
            :disabled="enviando"
            :error-messages="mostrar('descripcion')"
          />

          <div class="ntar__fila">
            <div>
              <label class="ntar__label">Prioridad</label>
              <v-btn-toggle
                v-model="prioridad"
                mandatory
                density="comfortable"
                variant="outlined"
                divided
                :disabled="enviando"
              >
                <v-btn
                  v-for="(p, codigo) in PRIORIDADES"
                  :key="codigo"
                  :value="codigo"
                  :color="p.color"
                >
                  {{ p.titulo }}
                </v-btn>
              </v-btn-toggle>
            </div>
            <div class="ntar__fecha">
              <label class="ntar__label">Fecha límite (opcional)</label>
              <FormatFecha
                v-model="fechaLimite"
                label="Sin fecha límite"
                density="comfortable"
                prepend-inner-icon="mdi-calendar-clock"
                clearable
                :min="hoy()"
                :disabled="enviando"
                :error-messages="mostrar('fecha')"
              />
            </div>
          </div>

          <v-file-input
            v-model="archivo"
            label="Archivo adjunto (opcional)"
            variant="outlined"
            density="comfortable"
            prepend-icon=""
            prepend-inner-icon="mdi-paperclip"
            show-size
            hint="PDF, imagen o documento de hasta 10 MB"
            persistent-hint
            class="mt-2"
            :disabled="enviando"
          />
        </template>
      </v-card-text>

      <v-card-actions class="px-6 pb-4">
        <span
          v-if="enviando"
          class="ntar__paso"
        >{{ pasoEnvio }}</span>
        <v-spacer />
        <v-btn
          variant="text"
          :disabled="enviando"
          @click="abierto = false"
        >
          Cancelar
        </v-btn>
        <v-btn
          color="primary"
          variant="flat"
          prepend-icon="mdi-send-outline"
          :loading="enviando"
          :disabled="cargando || !!errorCarga"
          @click="enviar"
        >
          Enviar solicitud
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.ntar__cargando { display: flex; align-items: center; gap: 10px; padding: 24px 0; color: #4b5563; }
.ntar__label { display: block; margin-bottom: 6px; font-size: 0.85rem; font-weight: 600; color: #374151; }
.ntar__error { margin: 4px 0 0 12px; font-size: 0.75rem; color: rgb(var(--v-theme-error)); }
.ntar__fila { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
.ntar__fecha { flex: 1; min-width: 220px; }
.ntar__paso { font-size: 0.85rem; color: #4b5563; }
</style>
