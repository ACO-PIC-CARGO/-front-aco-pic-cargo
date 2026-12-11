<script setup lang="ts">
// Botón "Ver nota para pago": solo se activa si el proveedor tiene "Notas para pagos" en su ficha
// y abre un modal con la nota.
import { computed, ref, watch } from "vue";
import { useNotasPagoProveedor } from "@/composables/useNotasPagoProveedor";

const props = defineProps<{ idProveedor: number | string | null | undefined; proveedor?: string | null }>();

const { asegurar, notaDe } = useNotasPagoProveedor();
watch(
  () => props.idProveedor,
  (id) => {
    if (id) void asegurar([id]);
  },
  { immediate: true },
);
const nota = computed(() => (props.idProveedor ? notaDe(props.idProveedor) : ""));
const abierto = ref(false);
</script>

<template>
  <v-btn
    class="notapagobtn"
    :class="{ 'notapagobtn--activo': nota }"
    :variant="nota ? 'flat' : 'text'"
    size="small"
    :color="nota ? '#d97706' : undefined"
    prepend-icon="mdi-note-alert-outline"
    :disabled="!nota"
    :title="nota ? 'Ver nota para pago' : 'Este proveedor no tiene nota para pago'"
    @click="abierto = true"
  >
    Ver nota para pago
  </v-btn>

  <v-dialog
    v-model="abierto"
    max-width="560"
  >
    <v-card class="notapagodlg">
      <div class="notapagodlg__head">
        <v-icon
          size="26"
          class="notapagodlg__icono"
        >
          mdi-note-alert-outline
        </v-icon>
        <div class="notapagodlg__titulos">
          <h3>Nota para pago</h3>
          <span v-if="proveedor">{{ proveedor }}</span>
        </div>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="Cerrar"
          @click="abierto = false"
        />
      </div>
      <v-card-text class="notapagodlg__texto">
        {{ nota }}
      </v-card-text>
      <v-card-actions class="justify-end">
        <v-btn
          variant="flat"
          color="primary"
          @click="abierto = false"
        >
          Cerrar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.notapagobtn {
  text-transform: none;
  letter-spacing: normal;
  font-weight: 700;
  font-size: 0.8rem;
}
.notapagobtn--activo {
  color: #fff !important;
  box-shadow: 0 2px 6px rgba(217, 119, 6, 0.45);
}
.notapagobtn:disabled,
.notapagobtn.v-btn--disabled {
  opacity: 0.45;
}
.notapagodlg__head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 16px 12px;
  border-bottom: 1px solid #fde68a;
  background: #fffbeb;
}
.notapagodlg__icono {
  color: #d97706;
}
.notapagodlg__titulos {
  flex: 1;
  min-width: 0;
}
.notapagodlg__titulos h3 {
  margin: 0;
  color: #78350f;
  font-size: 1.05rem;
}
.notapagodlg__titulos span {
  color: #92400e;
  font-size: 0.85rem;
  overflow-wrap: anywhere;
}
.notapagodlg__texto {
  padding-top: 16px !important;
  color: #14264e;
  font-size: 0.95rem;
  line-height: 1.5;
  white-space: pre-line;
  overflow-wrap: anywhere;
}
</style>
