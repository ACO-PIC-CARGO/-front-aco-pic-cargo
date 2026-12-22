<script setup lang="ts">
import { nextTick, shallowRef, useTemplateRef } from "vue";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { aduanaNotice, type AduanaNotice } from "@/utils/aduanaNotice";
import AduanaQuoteCargoFields from "./AduanaQuoteCargoFields.vue";
import AduanaQuoteMainFields from "./AduanaQuoteMainFields.vue";
import AduanaQuoteConcepts from "./AduanaQuoteConcepts.vue";
import { cargoProblem } from "./aduanaQuoteRules";

defineProps<{ unified: boolean }>();
const emit = defineEmits<{ continue: [] }>();

const store = useAduanaQuoteStore();
const mainFields = useTemplateRef("mainFields");
const cargoFields = useTemplateRef("cargoFields");
const servicesFields = useTemplateRef("servicesFields");
const showsCargo = shallowRef(store.saved !== null);
const showsServices = shallowRef(store.saved !== null);

/** What keeps this step from being complete, or null; it opens every section so the marked fields can be seen. */
async function findProblem(): Promise<AduanaNotice | null> {
  showsCargo.value = true;
  showsServices.value = true;
  await nextTick();
  const answers = await Promise.all([
    mainFields.value?.validate(),
    cargoFields.value?.validate(),
    servicesFields.value?.validate(),
  ]);
  if (!answers.every(Boolean)) {
    return { title: "Revisa los datos de la carga", text: "Hay campos sin completar o con un valor que no es válido." };
  }
  return cargoProblem(store.cargo, store.fcl);
}

async function next() {
  const problem = await findProblem();
  if (problem) aduanaNotice("notice", problem);
  else emit("continue");
}

defineExpose({ findProblem });
</script>

<template>
  <v-row class="my-1">
    <v-col
      cols="12"
      md="6"
      class="pt-0"
    >
      <AduanaQuoteMainFields
        ref="mainFields"
        :done="showsCargo"
        :unified="unified"
        @continue="showsCargo = true"
      />
    </v-col>
    <v-col
      cols="12"
      md="6"
      class="my-0 py-0"
    >
      <AduanaQuoteCargoFields
        v-if="showsCargo"
        ref="cargoFields"
        :done="showsServices"
        @continue="showsServices = true"
      />
    </v-col>
    <v-col
      v-if="showsServices"
      cols="12"
    >
      <AduanaQuoteConcepts ref="servicesFields" />
      <div
        v-if="!store.saved?.is_complete && !store.readonly"
        class="d-flex justify-end mt-4"
      >
        <v-btn
          color="primary"
          size="large"
          prepend-icon="mdi-arrow-right-bold"
          @click="next"
        >
          Continuar
        </v-btn>
      </div>
    </v-col>
  </v-row>
</template>
