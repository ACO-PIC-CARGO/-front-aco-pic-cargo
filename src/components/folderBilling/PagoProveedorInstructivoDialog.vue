<script setup lang="ts">
import { computed } from "vue";
import { useDisplay } from "vuetify";
import PagoProveedorInstructivoDetalle from "./PagoProveedorInstructivoDetalle.vue";
import type { PagoProveedorInstructivo } from "@/composables/usePagoProveedorInstructivo";

// Detalle (solo lectura) del pago al proveedor del instructivo de Pricing (paso 6.3), con el mismo
// diseño del formulario. Archivos con el ojo: pestaña nueva en web y modal en celular / tablet.
const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    pagos: PagoProveedorInstructivo[];
    cargando?: boolean;
    // "Solicitar" del Pago a Proveedor de una aprobación: pie con Cancelar / Solicitar Pago
    solicitar?: boolean;
    solicitando?: boolean;
    // "Captura de los datos bancarios": solo la sección de datos bancarios del proveedor
    soloDatosBancarios?: boolean;
  }>(),
  { cargando: false, solicitar: false, solicitando: false, soloDatosBancarios: false },
);
const emit = defineEmits<{ "update:modelValue": [valor: boolean]; solicitar: [] }>();

const { smAndDown } = useDisplay();
const abierto = computed({
  get: () => props.modelValue,
  set: (valor: boolean) => emit("update:modelValue", valor),
});
const proveedor = computed(() => props.pagos[0]?.proveedor ?? "");
</script>

<template>
  <v-dialog
    v-model="abierto"
    :fullscreen="smAndDown"
    max-width="720"
    scrollable
  >
    <v-card class="ppi">
      <div class="ppi__head">
        <span class="ppi__head-icon"><v-icon size="22">mdi-bank-transfer-out</v-icon></span>
        <div class="ppi__head-text">
          <span class="ppi__head-title">{{ soloDatosBancarios ? "Datos bancarios del proveedor" : "Pago al proveedor (instructivo)" }}</span>
          <span
            v-if="proveedor"
            class="ppi__head-sub"
          >{{ proveedor }}</span>
        </div>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="Cerrar"
          @click="abierto = false"
        />
      </div>

      <v-card-text class="ppi__body">
        <PagoProveedorInstructivoDetalle
          :pagos="pagos"
          :cargando="cargando"
          :solo-datos-bancarios="soloDatosBancarios"
        />
      </v-card-text>

      <div
        v-if="solicitar"
        class="ppi__foot"
      >
        <v-btn
          variant="outlined"
          class="ppi__foot-btn"
          :disabled="solicitando"
          @click="abierto = false"
        >
          Cancelar
        </v-btn>
        <v-btn
          color="primary"
          variant="flat"
          prepend-icon="mdi-send-outline"
          class="ppi__foot-btn"
          :loading="solicitando"
          :disabled="cargando || !pagos.length"
          @click="emit('solicitar')"
        >
          Solicitar Pago
        </v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.ppi {
  background: #f5f8fd !important;
}
.ppi__head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 12px 12px 16px;
  background: #ffffff;
  border-bottom: 1px solid #dbe5f5;
}
.ppi__head-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  color: #1f73e8;
  background: #eaf2ff;
  border-radius: 10px;
}
.ppi__head-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.ppi__head-title {
  font-size: 16px;
  font-weight: 800;
  color: #0a1f44;
}
.ppi__head-sub {
  overflow: hidden;
  font-size: 12px;
  color: #4b5563;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ppi__foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 16px;
  background: #ffffff;
  border-top: 1px solid #dbe5f5;
}
.ppi__foot-btn {
  min-width: 140px;
  font-weight: 700;
  text-transform: none;
  letter-spacing: 0;
}
.ppi__body {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px !important;
}
.ppi__empty {
  display: flex;
  justify-content: center;
  padding: 24px 8px;
  color: #4b5563;
}
.ppi__card {
  flex-shrink: 0;
  overflow: hidden;
  background: #eef4ff;
  border: 1px solid #c9dcfb;
  border-radius: 14px;
}
.ppi__cliente {
  margin: 10px 10px 0;
  padding: 10px 14px 4px;
  background: #ffffff;
  border: 1px solid #dbe5f5;
  border-left: 3px solid #1f73e8;
  border-radius: 12px;
}
.ppi__cliente-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 6px;
}
.ppi__cliente-q {
  font-size: 15px;
  font-weight: 700;
  color: #0a1f44;
}
.ppi__tag {
  padding: 1px 8px;
  font-size: 13px;
  color: #ffffff;
  background: #1f73e8;
  border-radius: 6px;
}
.ppi__sino {
  flex: 0 0 auto;
  min-width: 56px;
  padding: 4px 12px;
  font-size: 14px;
  font-weight: 700;
  text-align: center;
  border-radius: 8px;
}
.ppi__sino--si {
  color: #1b7a34;
  background: #e3f5e6;
  border: 1px solid #c3e8c9;
}
.ppi__sino--no {
  color: #c62828;
  background: #fdecec;
  border: 1px solid #f6c9c9;
}
.ppi__card-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
}
.ppi__title {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  padding-left: 10px;
  border-left: 2px solid #1f73e8;
}
.ppi__title-main {
  font-size: 15px;
  font-weight: 700;
  color: #1f73e8;
}
.ppi__title-sub {
  font-size: 12px;
  color: #4b5563;
}
.ppi__brand {
  display: inline-flex;
  padding: 6px 10px;
  color: #1f73e8;
  background: #ffffff;
  border: 1px solid #c9dcfb;
  border-radius: 10px;
}
.ppi__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  padding: 0 14px 10px;
  font-size: 12px;
  color: #4b5563;
}
.ppi__form {
  margin: 0 10px 10px;
  padding: 4px 14px;
  background: #ffffff;
  border: 1px solid #dbe5f5;
  border-radius: 12px;
}
.ppi__field {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 10px 0;
}
.ppi__field + .ppi__field {
  border-top: 1px solid #eef2f7;
}
.ppi__field-icon {
  display: inline-flex;
  flex: 0 0 40px;
  align-items: center;
  justify-content: center;
  height: 40px;
  color: #1f73e8;
  background: #eaf2ff;
  border-radius: 10px;
}
.ppi__field-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.ppi__field-label {
  font-size: 14px;
  font-weight: 700;
  color: #1f2a44;
}
.ppi__value {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 4px 4px 4px 12px;
  font-size: 14px;
  color: #1f2a44;
  word-break: break-word;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
}
.ppi__value-text {
  flex: 1;
  min-width: 0;
}
.ppi__copy {
  flex: 0 0 auto;
}
.ppi__value--empty {
  color: #6b7280;
}
.ppi__file {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 2px 4px 2px 12px;
  background: #e3f5e6;
  border: 1px solid #c3e8c9;
  border-radius: 8px;
}
.ppi__file-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 13px;
  color: #1f2a44;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (max-width: 599.98px) {
  .ppi__foot {
    flex-direction: column-reverse;
  }
  .ppi__foot-btn {
    width: 100%;
  }
  .ppi__body {
    padding: 12px !important;
  }
  .ppi__card-head {
    flex-wrap: wrap;
  }
  .ppi__form {
    margin: 0 6px 8px;
    padding: 2px 10px;
  }
  .ppi__field-icon {
    flex-basis: 34px;
    height: 34px;
  }
}
</style>
