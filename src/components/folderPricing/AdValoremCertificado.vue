<script setup lang="ts">
import { computed, ref, watchEffect } from "vue";
import Swal from "sweetalert2";
import { usePricingStore } from "@/stores/pricing";
import { useFilesStore } from "@/stores/files";
import { abrirArchivo } from "@/composables/useVisorArchivo";
import type { AdValoremCotizacion } from "@/types/cotizacion";
import { aduanaNotice } from "@/utils/aduanaNotice";

// Pricing paso 2 (Costos de la cotización): ¿exonera el Ad Valorem con Certificado de Origen?
// "No" deja seguir; "Sí" pide la partida arancelaria y la captura de SUNAT donde se validó (se guarda con la cotización).
withDefaults(defineProps<{ readonly?: boolean }>(), { readonly: false });
/** The answer of another module, which it keeps; without it, the one of the Pricing store. */
const modelo = defineModel<AdValoremCotizacion>();

const MAX_MB = 5;
const pricingStore = usePricingStore();
const filesStore = useFilesStore();
const subiendo = ref(false);
const inputArchivo = ref<HTMLInputElement | null>(null);

// una cotización nueva (o recién cargada) arranca sin responder
watchEffect(() => {
  if (!modelo.value && !pricingStore.datosPrincipales.advalorem) {
    pricingStore.datosPrincipales.advalorem = { exonera: null, partida: "", captura: null };
  }
});
const datos = computed(() => modelo.value ?? (pricingStore.datosPrincipales.advalorem as AdValoremCotizacion));
const opciones = [
  { title: "Sí", value: true },
  { title: "No", value: false },
];
const reglaPartida = (valor: string) => !!String(valor ?? "").trim() || "Indica la partida arancelaria";

/** Only Aduanas passes its own answer, so its notices take the look of its screens. */
function avisar(icon: "warning" | "error", text: string, title?: string) {
  if (modelo.value) void aduanaNotice(icon === "error" ? "failure" : "notice", { title: title ?? "No pudimos subir la captura", text });
  else void Swal.fire({ icon, title, text });
}

function elegirArchivo() {
  if (!subiendo.value) inputArchivo.value?.click();
}
async function alElegir(event: Event) {
  const input = event.target as HTMLInputElement;
  const archivo = input.files?.[0];
  input.value = "";
  if (!archivo) return;
  if (!(archivo.type === "application/pdf" || ["image/jpeg", "image/png"].includes(archivo.type))) {
    avisar("warning", "Sube la captura en JPG, PNG o PDF.", "Formato no válido");
    return;
  }
  if (archivo.size > MAX_MB * 1024 * 1024) {
    avisar("warning", `La captura no puede pasar de ${MAX_MB} MB.`, "Archivo muy pesado");
    return;
  }
  subiendo.value = true;
  try {
    const error = await filesStore._uploadFile(archivo);
    if (error || !filesStore.payPath) {
      avisar("error", error || "No pudimos subir la captura. Intenta de nuevo.");
      return;
    }
    datos.value.captura = { id: Number(filesStore.payPath), ruta: filesStore.datosPath?.ruta || "", name: archivo.name };
  } finally {
    subiendo.value = false;
  }
}
function alCambiarExonera(valor: boolean | null) {
  datos.value.exonera = valor;
  if (valor === false) {
    datos.value.partida = "";
    datos.value.captura = null;
  }
}
</script>

<template>
  <div
    class="adv"
    :class="{ 'adv--si': datos.exonera === true }"
  >
    <div class="adv__head">
      <span class="adv__icon"><v-icon size="26">mdi-file-certificate-outline</v-icon></span>
      <div class="adv__pregunta">
        Exonera el Ad Valorem con Certificado de Origen <span class="adv__req">*</span>
      </div>
      <span
        v-if="readonly"
        class="adv__respuesta"
        :class="datos.exonera === true ? 'adv__respuesta--si' : datos.exonera === false ? 'adv__respuesta--no' : 'adv__respuesta--sin'"
      >{{ datos.exonera === true ? "Sí" : datos.exonera === false ? "No" : "Sin responder" }}</span>
      <v-select
        v-else
        :model-value="datos.exonera"
        :items="opciones"
        placeholder="Elige Sí o No"
        density="compact"
        variant="outlined"
        hide-details="auto"
        class="adv__select"
        :readonly="readonly"
        :rules="readonly ? [] : [(v: unknown) => v === true || v === false || 'Elige Sí o No']"
        @update:model-value="alCambiarExonera"
      />
    </div>
    <div
      v-if="datos.exonera === true"
      class="adv__body"
    >
      <div class="adv__campo">
        <label class="adv__label">Indicar Partida Arancelaria <span class="adv__req">*</span></label>
        <v-text-field
          v-model="datos.partida"
          placeholder="Ej. 8471.30.00.00"
          density="compact"
          variant="outlined"
          maxlength="30"
          hide-details="auto"
          :readonly="readonly"
          :rules="readonly ? [] : [reglaPartida]"
        />
      </div>
      <div class="adv__sep" />
      <div class="adv__campo">
        <label class="adv__label">Anexar captura de SUNAT (donde se validó) <span class="adv__req">*</span></label>
        <div class="adv__archivo">
          <template v-if="datos.captura">
            <v-icon
              size="18"
              color="success"
            >
              mdi-file-check-outline
            </v-icon>
            <span
              class="adv__nombre"
              :title="datos.captura.name"
            >{{ datos.captura.name }}</span>
            <v-btn
              v-if="datos.captura.ruta"
              icon="mdi-eye-outline"
              variant="text"
              size="small"
              color="primary"
              title="Ver captura"
              aria-label="Ver captura"
              @click="abrirArchivo(datos.captura.ruta, datos.captura.name)"
            />
            <v-btn
              v-if="!readonly"
              icon="mdi-close"
              variant="text"
              size="small"
              title="Quitar captura"
              aria-label="Quitar captura"
              @click="datos.captura = null"
            />
          </template>
          <template v-else-if="!readonly">
            <v-btn
              color="primary"
              variant="tonal"
              prepend-icon="mdi-cloud-upload-outline"
              class="adv__subir"
              :loading="subiendo"
              @click="elegirArchivo"
            >
              {{ subiendo ? "Subiendo captura…" : "Subir captura" }}
            </v-btn>
            <span class="adv__hint">Formato: JPG, PNG o PDF · Máx. {{ MAX_MB }} MB</span>
          </template>
          <span
            v-else
            class="adv__hint"
          >Sin captura</span>
          <input
            ref="inputArchivo"
            type="file"
            accept=".jpg,.jpeg,.png,.pdf"
            hidden
            @change="alElegir"
          >
        </div>
        <div
          v-if="!datos.captura && !readonly"
          class="adv__falta"
        >
          La captura de SUNAT es obligatoria.
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.adv {
  margin-bottom: 16px;
  border: 1px solid #b9d3f7;
  border-radius: 12px;
  background: #f4f8ff;
  overflow: hidden;
}
.adv__head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: linear-gradient(90deg, #e3eeff, #f4f8ff);
}
.adv__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  flex: 0 0 42px;
  color: #1a4fb4;
  background: #ffffff;
  border-radius: 10px;
}
.adv__pregunta {
  flex: 1;
  font-weight: 700;
  font-size: 16px;
  color: #123a86;
}
.adv__select {
  flex: 0 0 200px;
}
.adv__select :deep(.v-field) {
  background: #ffffff;
}
.adv__respuesta {
  padding: 4px 14px;
  font-weight: 700;
  border-radius: 999px;
}
.adv__respuesta--si {
  color: #1b5e20;
  background: #e3f4e4;
}
.adv__respuesta--no {
  color: #12306b;
  background: #ffffff;
}
.adv__respuesta--sin {
  color: #5b6577;
  background: #eef1f6;
}
.adv__body {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  padding: 14px 16px 16px;
  background: #ffffff;
}
.adv__campo {
  flex: 1 1 260px;
  min-width: 0;
}
.adv__sep {
  width: 1px;
  background: #dbe5f5;
}
.adv__label {
  display: block;
  margin-bottom: 6px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2a44;
}
.adv__req {
  color: #d32f2f;
}
.adv__archivo {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 40px;
}
.adv__nombre {
  overflow-wrap: anywhere;
  font-weight: 600;
}
.adv__subir {
  text-transform: none;
  letter-spacing: 0;
}
.adv__hint {
  font-size: 12px;
  color: #5b6577;
}
.adv__falta {
  margin-top: 4px;
  font-size: 12px;
  color: #d32f2f;
}
@media (max-width: 700px) {
  .adv__head {
    flex-wrap: wrap;
  }
  .adv__select {
    flex: 1 1 100%;
  }
  .adv__sep {
    display: none;
  }
}
</style>
