<script setup lang="ts">
import { useTemplateRef } from "vue";
import AduanaQuoteCargoFields from "./AduanaQuoteCargoFields.vue";
import AduanaQuoteMainFields from "./AduanaQuoteMainFields.vue";
import AduanaQuoteRouteFields from "./AduanaQuoteRouteFields.vue";
import AduanaQuoteServices from "./AduanaQuoteServices.vue";

const emit = defineEmits<{ continue: [] }>();
const form = useTemplateRef("form");

const validate = async () => (await form.value?.validate())?.valid ?? false;

async function next() {
  if (await validate()) emit("continue");
}

defineExpose({ validate });
</script>

<template>
  <v-form
    ref="form"
    @submit.prevent="next"
  >
    <v-row>
      <v-col
        cols="12"
        lg="6"
      >
        <AduanaQuoteMainFields />
      </v-col>
      <v-col
        cols="12"
        lg="6"
      >
        <AduanaQuoteRouteFields />
      </v-col>
      <v-col cols="12">
        <AduanaQuoteCargoFields />
      </v-col>
      <v-col cols="12">
        <AduanaQuoteServices />
      </v-col>
    </v-row>
    <div class="d-flex justify-end mt-4">
      <v-btn
        type="submit"
        color="primary"
        append-icon="mdi-arrow-right"
      >
        Continuar
      </v-btn>
    </div>
  </v-form>
</template>
