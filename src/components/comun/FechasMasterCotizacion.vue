<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import Swal from "sweetalert2";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import { hasFailed, notifySuccess, request } from "@/utils/request";

/** Fechas ETD y ETA del expediente máster en la cabecera de una cotización aprobada (Pricing o Aduanas). */
const props = defineProps<{ tipo: "pricing" | "aduana"; quoteId: string | number; editable: boolean }>();

interface FechasMaster {
  code_master: string;
  fecha_etd: string | null;
  fecha_eta: string | null;
  cerrado: boolean;
}

const url = computed(
  () => `${import.meta.env.VITE_URL_MAIN}${props.tipo === "pricing" ? "" : "aduana_"}quote_master_fechas/${props.quoteId}`,
);
const guardadas = ref<FechasMaster | null>(null);
const etd = ref<string | null>(null);
const eta = ref<string | null>(null);
const guardando = shallowRef(false);

const soloVer = computed(() => !props.editable || Boolean(guardadas.value?.cerrado));
const cambio = computed(
  () => (etd.value ?? null) !== (guardadas.value?.fecha_etd ?? null) || (eta.value ?? null) !== (guardadas.value?.fecha_eta ?? null),
);
const errorEta = computed(() => (etd.value && eta.value && eta.value < etd.value ? "La ETA no puede ser anterior a la ETD." : ""));

async function cargar() {
  const respuesta = await request<FechasMaster>({ method: "get", url: url.value });
  if (hasFailed(respuesta)) Swal.fire({ icon: "error", title: "No pudimos cargar las fechas ETD y ETA", text: respuesta.mensaje });
  guardadas.value = respuesta.estadoflag ? (respuesta.data[0] ?? null) : null;
  etd.value = guardadas.value?.fecha_etd ?? null;
  eta.value = guardadas.value?.fecha_eta ?? null;
}

async function guardar() {
  guardando.value = true;
  const respuesta = await request({ method: "put", url: url.value, data: { fecha_etd: etd.value, fecha_eta: eta.value } });
  if (respuesta.estadoflag) {
    notifySuccess(respuesta.mensaje);
    await cargar();
  } else {
    Swal.fire({ icon: "warning", title: "No se guardaron las fechas", text: respuesta.mensaje });
  }
  guardando.value = false;
}

onMounted(cargar);
watch(url, cargar);
</script>

<template>
  <section
    v-if="guardadas"
    class="fechas-master"
    aria-label="Fechas ETD y ETA del expediente"
  >
    <FormatFecha
      v-model="etd"
      class="fechas-master__campo"
      label="Fecha ETD (salida)"
      prepend-inner-icon="mdi-ferry"
      outlined
      density="compact"
      hide-details="auto"
      :clearable="!soloVer"
      :verflag="soloVer"
    />
    <FormatFecha
      v-model="eta"
      class="fechas-master__campo"
      label="Fecha ETA (llegada)"
      prepend-inner-icon="mdi-anchor"
      outlined
      density="compact"
      hide-details="auto"
      :clearable="!soloVer"
      :verflag="soloVer"
      :min="etd || undefined"
      :error-messages="errorEta"
    />
    <v-btn
      v-if="!soloVer"
      color="primary"
      class="text-none"
      prepend-icon="mdi-content-save-outline"
      :disabled="!cambio || Boolean(errorEta)"
      :loading="guardando"
      @click="guardar"
    >
      Guardar fechas
    </v-btn>
    <span
      v-else-if="guardadas.cerrado"
      class="text-body-small text-medium-emphasis"
    >
      Expediente cerrado: las fechas no se pueden cambiar.
    </span>
  </section>
</template>

<style scoped>
.fechas-master {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: center;
  gap: 12px;
  margin: 12px 0;
}
.fechas-master__campo {
  flex: 0 1 250px;
  min-width: 220px;
}
</style>
