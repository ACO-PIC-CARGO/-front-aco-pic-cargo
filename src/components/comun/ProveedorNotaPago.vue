<script setup lang="ts">
// "Notas para pagos" del proveedor: aviso que sale solo en la solicitud de pago y en el listado móvil.
import { computed, watch } from "vue";
import { useNotasPagoProveedor } from "@/composables/useNotasPagoProveedor";

const props = withDefaults(defineProps<{ idProveedor: number | string | null | undefined; compacto?: boolean }>(), {
  compacto: false,
});

const { asegurar, notaDe } = useNotasPagoProveedor();
watch(
  () => props.idProveedor,
  (id) => {
    if (id) void asegurar([id]);
  },
  { immediate: true },
);
const nota = computed(() => (props.idProveedor ? notaDe(props.idProveedor) : ""));
</script>

<template>
  <div
    v-if="nota"
    class="notapago"
    :class="{ 'notapago--compacto': compacto }"
    role="note"
  >
    <v-icon
      class="notapago__icono"
      :size="compacto ? 16 : 20"
    >
      mdi-note-alert-outline
    </v-icon>
    <div class="notapago__texto">
      <b>Notas para pagos</b>
      <span>{{ nota }}</span>
    </div>
  </div>
</template>

<style scoped>
.notapago {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid #fcd34d;
  border-left: 4px solid #f59e0b;
  border-radius: 8px;
  background: #fffbeb;
  color: #78350f;
  font-size: 0.875rem;
  line-height: 1.35;
  text-align: left;
  white-space: normal !important;
}
.notapago--compacto {
  padding: 6px 8px;
  font-size: 0.75rem;
}
.notapago__icono {
  flex-shrink: 0;
  margin-top: 1px;
  color: #d97706;
}
.notapago__texto {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.notapago__texto span {
  white-space: pre-line;
  overflow-wrap: anywhere;
}
</style>
