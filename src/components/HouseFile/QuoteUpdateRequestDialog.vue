<script setup lang="ts">
import { ref, watch } from "vue";
import QuoteUpdateFields from "@/components/QuoteUpdateRequest/QuoteUpdateFields.vue";
import { useQuoteUpdateRequestStore } from "@/stores/quoteUpdateRequest";
import type { QuoteUpdateHouseState, QuoteUpdateRequestForm } from "@/types/quoteUpdateRequest";

const props = defineProps<{ houseId: number; state: QuoteUpdateHouseState }>();
const open = defineModel<boolean>({ default: false });
const emit = defineEmits<{ sent: [] }>();

const store = useQuoteUpdateRequestStore();
const formRef = ref<{ validate: () => Promise<{ valid: boolean }> } | null>(null);
const sending = ref(false);
const error = ref("");
const form = ref<QuoteUpdateRequestForm>(emptyForm());

function emptyForm(): QuoteUpdateRequestForm {
  return {
    peso: props.state.es_fcl ? null : props.state.peso,
    volumen: props.state.es_fcl ? null : props.state.volumen,
    monto: props.state.monto,
    date_end_operaciones: null,
    comentario: "",
    contenedores: (props.state.contenedores ?? []).map((line) => ({ ...line })),
  };
}

watch(open, (isOpen) => {
  if (!isOpen) return;
  form.value = emptyForm();
  error.value = "";
});

async function send() {
  if (!(await formRef.value!.validate()).valid) return;
  if (props.state.es_fcl && !form.value.contenedores.some((line) => Number(line.cantidad) > 0)) return;
  sending.value = true;
  error.value = (await store.createRequest(props.houseId, form.value)) ?? "";
  sending.value = false;
  if (error.value) return;
  open.value = false;
  emit("sent");
}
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
        <span class="text-headline-small font-weight-bold">Solicitar Actualización a Pricing</span>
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
          type="info"
          variant="tonal"
          density="compact"
          icon="mdi-information-outline"
          class="mb-4"
        >
          Pricing actualizará la tarifa de la cotización {{ state.nro_quote }} para que puedas continuar con el envío.
          Solo se actualiza el correlativo 0001 del Control de Gastos (montos Pricing); los montos de Operaciones y los demás
          correlativos no se modifican.
        </v-alert>
        <v-form
          ref="formRef"
          @submit.prevent="send"
        >
          <QuoteUpdateFields
            v-model="form"
            :original="{
              peso: state.peso,
              volumen: state.volumen,
              monto: state.monto,
              valid_until: state.valid_until,
              contenedores: state.contenedores,
            }"
            :min-valid-until="state.valid_until"
            :fcl="state.es_fcl"
          />
        </v-form>
        <v-alert
          v-if="error"
          type="warning"
          variant="tonal"
          density="compact"
          class="mt-2"
          :text="error"
        />
      </v-card-text>
      <v-divider />
      <v-card-actions class="px-6 py-4">
        <v-spacer />
        <v-btn
          variant="outlined"
          color="primary"
          @click="open = false"
        >
          Cancelar
        </v-btn>
        <v-btn
          color="primary"
          variant="flat"
          :loading="sending"
          @click="send"
        >
          Enviar a Pricing
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
