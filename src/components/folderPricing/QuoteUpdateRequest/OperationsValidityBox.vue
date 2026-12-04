<script setup lang="ts">
import { computed } from "vue";
import { calendarDateLabel } from "@/components/HouseFile/houseTrackingFormat";
import { useQuoteUpdateRequestStore } from "@/stores/quoteUpdateRequest";
import { notifySuccess } from "@/utils/request";
import type { OpcionCosto } from "@/types/cotizacion";

// Solicitud de Operaciones: vigencia que vio el cliente, la que pidió Operaciones y el botón que la aplica a la opción.
const props = defineProps<{ option: OpcionCosto }>();

const store = useQuoteUpdateRequestStore();
const requested = computed(() => store.current?.date_end_operaciones ?? null);
const applied = computed(() => !!requested.value && props.option.date_end === requested.value);

function apply() {
  if (!requested.value) return;
  // eslint-disable-next-line vue/no-mutating-props -- the option is the pricing store's own object, edited in place like the date field.
  props.option.date_end = requested.value;
  notifySuccess(`Vigencia al ${calendarDateLabel(requested.value)}. Pulsa «Guardar» para registrar la cotización.`);
}
</script>

<template>
  <div class="ops-validity">
    <div class="ops-validity__box ops-validity__box--client">
      <div class="ops-validity__label">
        Vigencia de la Cotización (Cliente)
        <v-tooltip
          text="Fecha de vigencia con la que se envió la cotización al cliente."
          location="top"
        >
          <template #activator="{ props: tooltip }">
            <v-icon
              v-bind="tooltip"
              icon="mdi-information"
              size="16"
              color="primary"
            />
          </template>
        </v-tooltip>
      </div>
      <div class="ops-validity__value">
        {{ calendarDateLabel(store.current?.date_end_original) }}
      </div>
    </div>
    <div class="ops-validity__box ops-validity__box--operations">
      <div class="ops-validity__label ops-validity__label--operations">
        Vigencia para Operaciones
        <v-tooltip
          text="Vigencia que pidió Operaciones para continuar con el envío."
          location="top"
        >
          <template #activator="{ props: tooltip }">
            <v-icon
              v-bind="tooltip"
              icon="mdi-information"
              size="16"
              color="primary"
            />
          </template>
        </v-tooltip>
      </div>
      <div class="ops-validity__value">
        {{ calendarDateLabel(requested) }}
      </div>
    </div>
    <v-btn
      color="primary"
      variant="flat"
      size="x-large"
      :prepend-icon="applied ? 'mdi-check' : 'mdi-sync'"
      :disabled="!requested || applied"
      class="ops-validity__action"
      @click="apply"
    >
      <span class="ops-validity__action-text">
        {{ applied ? "Vigencia aplicada" : "Actualizar vigencia para Operaciones" }}
      </span>
    </v-btn>
  </div>
</template>

<style scoped>
.ops-validity {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 12px;
  padding: 12px;
  border: 1px solid #0d6fc4;
  border-radius: 10px;
}

.ops-validity__box {
  flex: 1 1 200px;
  padding: 8px 16px;
  border-radius: 6px;
}

.ops-validity__box--client {
  background: #eef1f5;
}

.ops-validity__box--operations {
  background: #e8f1fb;
}

.ops-validity__label {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: #4a5263;
}

.ops-validity__label--operations {
  color: #0d6fc4;
}

.ops-validity__value {
  font-size: 22px;
  font-weight: 700;
}

.ops-validity__action {
  flex: 0 1 220px;
  height: auto !important;
  min-height: 56px;
}

.ops-validity__action-text {
  white-space: normal;
  line-height: 1.2;
  text-align: center;
}
</style>
