<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useAppStore } from "@/stores/app";
import type { Pais } from "@/types/catalogos";
import TelefonoPrefijo from "./TelefonoPrefijo.vue";
import { digitosPrefijo, separarTelefono } from "./telefonoPais";

// A phone number with its country code: a fixed box (flag + "+86") beside the local number.
// v-model is the full number as saved, "+86 17665472626". The code is not editable: it comes from
// `paisDefecto`, the entity's country, or from the saved number when it already carries another one.
const props = withDefaults(
  defineProps<{ paisDefecto?: number | string | null; label?: string; rules?: ((v: unknown) => boolean | string)[] }>(),
  { paisDefecto: null, label: "Número *", rules: () => [] },
);
const model = defineModel<string | undefined>();

const appStore = useAppStore();
const paises = computed(() => (appStore.itemsPais as Pais[]).filter((pais) => digitosPrefijo(pais.phoneprefix)));
const paisPorDefecto = computed(() => paises.value.find((pais) => pais.id == props.paisDefecto));

const pais = ref<Pais>();
const numeroLocal = ref("");

function completo() {
  const local = numeroLocal.value.replace(/[\s-]/g, "");
  if (!local) return "";
  return pais.value ? `+${digitosPrefijo(pais.value.phoneprefix)} ${local}` : local;
}

// Split the saved value into country + local number, unless it is the value this input just emitted.
function cargar() {
  if ((model.value ?? "") === completo() && numeroLocal.value) return;
  const partes = separarTelefono(model.value, paises.value, paisPorDefecto.value);
  pais.value = partes.pais;
  numeroLocal.value = partes.local;
}
watch([model, paises, paisPorDefecto], cargar, { immediate: true });

// A new number follows the entity's country while nothing has been typed yet.
watch(paisPorDefecto, (nuevo) => {
  if (!numeroLocal.value) pais.value = nuevo;
});

function emitir() {
  // A pasted international number ("+86 176…") keeps its own code.
  if (numeroLocal.value.trim().startsWith("+")) {
    const partes = separarTelefono(numeroLocal.value, paises.value, paisPorDefecto.value);
    if (partes.pais) {
      pais.value = partes.pais;
      numeroLocal.value = partes.local;
    }
  }
  model.value = completo();
}

const soloDigitos = (v: unknown) => !v || /^[\d\s-]+$/.test(String(v).trim()) || "Solo números";
</script>

<template>
  <div class="tel-pais">
    <TelefonoPrefijo
      :pais="pais"
      grande
      class="tel-pais__pais"
    />
    <v-text-field
      v-model="numeroLocal"
      class="tel-pais__numero"
      :label="label"
      density="compact"
      variant="outlined"
      inputmode="tel"
      :rules="[...rules, soloDigitos]"
      @update:model-value="emitir"
    />
  </div>
</template>

<style scoped>
.tel-pais {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}
.tel-pais__pais {
  flex: 0 0 auto;
}
.tel-pais__numero {
  flex: 1 1 auto;
  min-width: 0;
}
</style>
