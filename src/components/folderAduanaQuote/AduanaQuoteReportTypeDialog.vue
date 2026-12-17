<script setup lang="ts">
import { shallowRef, useTemplateRef, watch } from "vue";
import { REPORT_TYPES, type ReportType } from "./aduanaQuotePreview";

const { open } = defineProps<{ open: boolean }>();
const emit = defineEmits<{ choose: [type: ReportType]; cancel: [] }>();

const form = useTemplateRef("form");
const type = shallowRef<ReportType | null>(null);

watch(
  () => open,
  (opened) => {
    if (opened) type.value = null;
  },
);

async function accept() {
  if (!(await form.value?.validate())?.valid || !type.value) return;
  emit("choose", type.value);
}
</script>

<template>
  <v-dialog
    :model-value="open"
    max-width="40%"
    @update:model-value="(shown) => shown || emit('cancel')"
  >
    <v-card class="py-5">
      <v-card-title>SELECCIÓN DE TIPO DE REPORTE PARA LA PREVISUALIZACIÓN</v-card-title>
      <v-card-text>
        <v-form ref="form">
          <v-radio-group
            v-model="type"
            :rules="[(value) => !!value || 'Elige el tipo de reporte']"
          >
            <v-radio
              v-for="item in REPORT_TYPES"
              :key="item.value"
              :label="item.label"
              :color="item.color"
              :value="item.value"
            />
          </v-radio-group>
        </v-form>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn
          color="primary"
          variant="text"
          @click="accept"
        >
          Aceptar
        </v-btn>
        <v-btn
          color="red"
          variant="text"
          @click="emit('cancel')"
        >
          Cancelar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
