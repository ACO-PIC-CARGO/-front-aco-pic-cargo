<script setup lang="ts">
import { computed } from "vue";
import { storeToRefs } from "pinia";
import QuoteUpdateFields from "@/components/QuoteUpdateRequest/QuoteUpdateFields.vue";
import { stepDateTimeLabel } from "@/components/HouseFile/houseTrackingFormat";
import { useBranchTimeZoneStore } from "@/stores/branchTimeZone";
import type { QuoteUpdateRequestDetail, QuoteUpdateRequestForm } from "@/types/quoteUpdateRequest";

// Resumen de lo que Operaciones pidió actualizar (solo lectura).
const props = defineProps<{ detail: QuoteUpdateRequestDetail }>();
const open = defineModel<boolean>({ default: false });

const { timeZone } = storeToRefs(useBranchTimeZoneStore());

const requested = computed<QuoteUpdateRequestForm>(() => ({
  peso: props.detail.peso_solicitado,
  volumen: props.detail.volumen_solicitado,
  monto: props.detail.monto_solicitado,
  date_end_operaciones: props.detail.date_end_operaciones,
  comentario: props.detail.comentario ?? "",
  contenedores: props.detail.contenedores_solicitado ?? [],
}));
const original = computed(() => ({
  peso: props.detail.peso_original,
  volumen: props.detail.volumen_original,
  monto: props.detail.monto_original,
  valid_until: props.detail.date_end_original,
  contenedores: props.detail.contenedores_original,
}));
</script>

<template>
  <v-dialog
    v-model="open"
    max-width="980"
    scrollable
    content-class="aco-ui"
  >
    <v-card class="aco-card">
      <v-card-title class="d-flex align-center pt-4 px-6">
        <div>
          <div class="text-headline-small font-weight-bold">
            Solicitud de Actualización {{ detail.codigo }}
          </div>
          <div class="text-body-medium text-medium-emphasis">
            House {{ detail.code_house || "—" }} · Cotización {{ detail.nro_quote }}
          </div>
        </div>
        <v-spacer />
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="Cerrar"
          @click="open = false"
        />
      </v-card-title>
      <v-card-text class="px-6">
        <v-alert
          v-if="detail.actualizadoflag"
          type="success"
          variant="tonal"
          density="compact"
          class="mb-4"
          :text="`Solicitud atendida: el expediente usa la cotización ${detail.nro_quote_new ?? ''}.`"
        />
        <v-alert
          v-else-if="!detail.puede_actualizar"
          type="warning"
          variant="tonal"
          density="compact"
          class="mb-4"
          :text="detail.motivo ?? ''"
        />
        <v-alert
          v-else
          type="info"
          variant="tonal"
          density="compact"
          icon="mdi-information-outline"
          class="mb-4"
        >
          Al guardar se registra una cotización nueva con estos cambios y se asocia al House. Si cambias los datos de la carga o
          los costos, se actualizan los montos Pricing del correlativo 0001 del Control de Gastos; los montos de Operaciones y
          los demás correlativos no se modifican.
        </v-alert>
        <QuoteUpdateFields
          :model-value="requested"
          :original="original"
          :fcl="detail.esfclflag"
          readonly
        />
      </v-card-text>
      <v-divider />
      <v-card-actions class="px-6 py-3 d-flex flex-wrap ga-2">
        <v-btn
          color="primary"
          variant="flat"
          @click="open = false"
        >
          Entendido
        </v-btn>
        <v-spacer />
        <div class="text-right text-body-medium">
          <div>Solicitado por <strong>{{ detail.usuario_solicitud || "—" }}</strong></div>
          <div class="text-body-small text-medium-emphasis">
            {{ stepDateTimeLabel(detail.created_at, timeZone) }}
          </div>
        </div>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
