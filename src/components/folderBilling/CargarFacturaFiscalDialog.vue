<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useDisplay } from "vuetify";
import Swal from "sweetalert2";
import { useFilesStore } from "@/stores/files";
import { verArchivoEnModal } from "@/composables/useVisorArchivo";
import { CONNECTION_ERROR_MESSAGE, notifySuccess, request } from "@/utils/request";
import type { FacturaListado } from "@/types/billing";

// Lista de Facturas: cargar la factura fiscal de una factura (el soporte PDF o imagen es obligatorio)
const props = defineProps<{ modelValue: boolean; factura: FacturaListado | null }>();
const emit = defineEmits<{ "update:modelValue": [valor: boolean]; guardado: [] }>();

const { smAndDown } = useDisplay();
const filesStore = useFilesStore();

const abierto = computed({
  get: () => props.modelValue,
  set: (valor: boolean) => emit("update:modelValue", valor),
});
const subiendo = ref(false);
const guardando = ref(false);
const arrastrando = ref(false);
const archivo = ref<{ id: number; nombre: string; ruta: string } | null>(null);
const inputArchivo = ref<HTMLInputElement | null>(null);

watch(
  () => props.modelValue,
  (valor) => {
    if (valor) archivo.value = null;
  },
);

function formatoMonto(valor: number | string | null | undefined) {
  return Number(valor || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function seleccionarArchivo() {
  if (!subiendo.value) inputArchivo.value?.click();
}
async function alSoltar(event: DragEvent) {
  arrastrando.value = false;
  const elegido = event.dataTransfer?.files?.[0];
  if (elegido) await subirArchivo(elegido);
}
async function alElegir(event: Event) {
  const input = event.target as HTMLInputElement;
  const elegido = input.files?.[0];
  input.value = "";
  if (elegido) await subirArchivo(elegido);
}

async function subirArchivo(elegido: File) {
  if (!(elegido.type === "application/pdf" || elegido.type.startsWith("image/"))) {
    Swal.fire({ icon: "error", title: "Formato no válido", text: "Sube una imagen o un archivo PDF." });
    return;
  }
  subiendo.value = true;
  try {
    const error = await filesStore._uploadFile(elegido);
    if (error || !filesStore.payPath) {
      Swal.fire({ icon: "error", text: error || "No pudimos subir el archivo. Intenta de nuevo." });
      return;
    }
    archivo.value = { id: Number(filesStore.payPath), nombre: elegido.name, ruta: filesStore.datosPath?.ruta || "" };
  } finally {
    subiendo.value = false;
  }
}

async function guardar() {
  if (!props.factura) return;
  if (!archivo.value) {
    Swal.fire({ icon: "warning", text: "Sube el soporte de la factura fiscal." });
    return;
  }
  guardando.value = true;
  const response = await request({
    method: "put",
    url: import.meta.env.VITE_URL_MAIN + "factura_fiscal_cargar",
    data: { id: props.factura.id, id_path: archivo.value.id },
  });
  guardando.value = false;
  if (!response.estadoflag) {
    Swal.fire({
      icon: response.tipomensaje === "TMSGERR" ? "error" : "warning",
      text: response.mensaje || CONNECTION_ERROR_MESSAGE,
    });
    return;
  }
  abierto.value = false;
  notifySuccess(response.mensaje);
  emit("guardado");
}
</script>

<template>
  <v-dialog
    v-model="abierto"
    max-width="600"
    :fullscreen="smAndDown"
    persistent
    scrollable
  >
    <v-card
      v-if="factura"
      class="ffis"
      :class="{ 'ffis--full': smAndDown }"
    >
      <div class="ffis__head">
        <div class="ffis__icon">
          <v-icon size="32">
            mdi-file-document-check-outline
          </v-icon>
        </div>
        <div class="ffis__titles">
          <h3>CARGAR FACTURA FISCAL</h3>
          <span>ADJUNTA LA FACTURA FISCAL EMITIDA PARA ESTA FACTURA.</span>
        </div>
        <v-btn
          icon
          variant="text"
          size="small"
          class="ffis__close"
          aria-label="Cerrar"
          :disabled="guardando"
          @click="abierto = false"
        >
          <v-icon>mdi-close</v-icon>
        </v-btn>
      </div>

      <div class="ffis__body">
        <div class="ffis__info">
          <div class="ffis__row">
            <v-icon class="ffis__row-icon">
              mdi-receipt-text-outline
            </v-icon>
            <span class="ffis__label">FACTURA:</span>
            <span class="ffis__value">{{ factura.correlativo }}</span>
          </div>
          <div class="ffis__row">
            <v-icon class="ffis__row-icon">
              mdi-folder-outline
            </v-icon>
            <span class="ffis__label">EXPEDIENTE:</span>
            <span class="ffis__value">{{ factura.code_master || factura.nro_master || "—" }}</span>
          </div>
          <div class="ffis__row">
            <v-icon class="ffis__row-icon">
              mdi-account-outline
            </v-icon>
            <span class="ffis__label">CLIENTE:</span>
            <span class="ffis__value">{{ factura.cliente }}</span>
          </div>
          <div class="ffis__row">
            <v-icon class="ffis__row-icon">
              mdi-cash-multiple
            </v-icon>
            <span class="ffis__label">TOTAL:</span>
            <span class="ffis__value">{{ formatoMonto(factura.total) }} {{ factura.symbol }}</span>
          </div>
        </div>

        <span class="ffis__section">SOPORTE DE LA FACTURA FISCAL <span class="ffis__req">*</span></span>
        <div
          v-if="!archivo"
          class="ffis__drop"
          :class="{ 'ffis__drop--over': arrastrando }"
          role="button"
          tabindex="0"
          aria-label="Cargar el archivo de la factura fiscal"
          @click="seleccionarArchivo"
          @keydown.enter.prevent="seleccionarArchivo"
          @keydown.space.prevent="seleccionarArchivo"
          @dragover.prevent="arrastrando = true"
          @dragleave.prevent="arrastrando = false"
          @drop.prevent="alSoltar"
        >
          <template v-if="!subiendo">
            <v-icon
              size="40"
              color="#0b5fd6"
            >
              mdi-cloud-upload
            </v-icon>
            <strong>CARGAR EL ARCHIVO AQUÍ</strong>
            <span>Arrastra y suelta el archivo o haz clic para seleccionar (PDF, JPG o PNG)</span>
          </template>
          <template v-else>
            <v-progress-circular
              indeterminate
              color="primary"
            />
            <span>Subiendo archivo...</span>
          </template>
          <input
            ref="inputArchivo"
            type="file"
            accept="image/*,application/pdf"
            hidden
            @change="alElegir"
          >
        </div>
        <div
          v-if="!archivo && !subiendo"
          class="ffis__error"
        >
          Dato Requerido
        </div>
        <div
          v-if="archivo"
          class="ffis__file"
        >
          <v-icon color="success">
            mdi-check-circle-outline
          </v-icon>
          <span class="ffis__filename"><b>Archivo cargado:</b> {{ archivo.nombre }}</span>
          <v-btn
            v-if="archivo.ruta"
            icon="mdi-eye-outline"
            variant="text"
            size="small"
            color="primary"
            title="Ver archivo"
            aria-label="Ver archivo"
            @click="verArchivoEnModal(archivo.ruta, archivo.nombre)"
          />
          <v-btn
            icon="mdi-close-circle"
            variant="text"
            size="small"
            color="red"
            title="Quitar archivo"
            aria-label="Quitar archivo"
            @click="archivo = null"
          />
        </div>
      </div>

      <div class="ffis__actions">
        <v-btn
          class="ffis__btn ffis__btn--cancel"
          variant="outlined"
          :disabled="guardando"
          @click="abierto = false"
        >
          CANCELAR
        </v-btn>
        <v-btn
          class="ffis__btn"
          color="#178a1e"
          variant="flat"
          prepend-icon="mdi-content-save-outline"
          :loading="guardando"
          :disabled="!archivo || subiendo"
          @click="guardar"
        >
          GUARDAR FACTURA FISCAL
        </v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.ffis {
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 48px);
  border-radius: 22px !important;
  overflow: hidden;
  color: #0a1f44;
}
.ffis--full {
  max-height: none;
  border-radius: 0 !important;
}
.ffis__head {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px 22px 8px;
}
.ffis__icon {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 54px;
  height: 54px;
  border-radius: 14px;
  background: #dcebfd;
  color: #0b5fd6;
}
.ffis__titles {
  flex: 1 1 auto;
  min-width: 0;
  padding-left: 14px;
  border-left: 2px solid #0b5fd6;
}
.ffis__titles h3 {
  margin: 0;
  font-size: 21px;
  font-weight: 900;
  line-height: 1.15;
}
.ffis__titles span {
  font-size: 12px;
  font-weight: 600;
  color: #3b4a63;
}
.ffis__close {
  align-self: flex-start;
}
.ffis__body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 6px 22px 4px;
}
.ffis__info {
  padding: 6px 14px;
  border-radius: 12px;
  background: #dcebfd;
}
.ffis__row {
  display: grid;
  grid-template-columns: 26px 110px 1fr;
  align-items: center;
  gap: 6px;
  padding: 4px 0;
}
.ffis__row + .ffis__row {
  border-top: 1px solid #a9c6ee;
}
.ffis__row-icon {
  color: #0b5fd6 !important;
}
.ffis__label {
  font-size: 13px;
  font-weight: 700;
  color: #1e2c44;
}
.ffis__value {
  font-size: 15px;
  font-weight: 900;
  overflow-wrap: anywhere;
}
.ffis__section {
  display: block;
  margin: 14px 0 4px;
  font-size: 13px;
  font-weight: 800;
}
.ffis__req,
.ffis__error {
  color: #e53935;
}
.ffis__error {
  margin: 4px 0 0 4px;
  font-size: 12px;
}
.ffis__drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 112px;
  padding: 12px;
  border: 2px dashed #e53935;
  border-radius: 14px;
  background: #f1f7ff;
  color: #3b4a63;
  font-size: 13px;
  text-align: center;
  cursor: pointer;
}
.ffis__drop strong {
  font-size: 15px;
  font-weight: 900;
  color: #0a2a6b;
}
.ffis__drop:hover,
.ffis__drop:focus-visible,
.ffis__drop--over {
  outline: none;
  border-color: #0b5fd6;
  background: #e2eefd;
}
.ffis__file {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border: 1px solid #a5d6a7;
  border-radius: 12px;
  background: #e8f5e9;
}
.ffis__filename {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.ffis__actions {
  display: grid;
  grid-template-columns: 1fr 1.4fr;
  gap: 12px;
  padding: 14px 22px 18px;
}
.ffis__btn {
  min-height: 44px;
  border-radius: 10px !important;
  font-weight: 800;
  letter-spacing: 0;
}
.ffis__btn--cancel {
  border-color: #c9d3e1 !important;
  color: #0a1f44 !important;
}
@media (max-width: 600px) {
  .ffis__row {
    grid-template-columns: 26px 1fr;
  }
  .ffis__value {
    grid-column: 2;
  }
  .ffis__actions {
    grid-template-columns: 1fr;
  }
}
</style>
