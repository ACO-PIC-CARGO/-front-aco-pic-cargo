<script setup lang="ts">
import { computed, ref } from "vue";
import TareaDetalle from "./TareaDetalle.vue";
import type { AvisoTarea } from "./tareasApi";

// Detalle de una solicitud en un diálogo (desde el sobre de la cabecera)
type AvisoListener = (aviso: AvisoTarea) => void;
interface AvisoSource {
  on(event: string, listener: AvisoListener): unknown;
  off(event: string, listener: AvisoListener): unknown;
}
const props = defineProps<{ id: number | null; socket: AvisoSource }>();
const emit = defineEmits<{ cerrar: [] }>();

const ocupado = ref(false);
const abierto = computed({
  get: () => props.id !== null,
  set: (v) => {
    if (!v && !ocupado.value) emit("cerrar");
  },
});
</script>

<template>
  <v-dialog
    v-model="abierto"
    max-width="720"
    :persistent="ocupado"
    scrollable
  >
    <v-card>
      <v-card-text class="pa-0">
        <TareaDetalle
          :id="id"
          :socket="socket"
          @cerrar="abierto = false"
          @ocupado="ocupado = $event"
        />
      </v-card-text>
    </v-card>
  </v-dialog>
</template>
