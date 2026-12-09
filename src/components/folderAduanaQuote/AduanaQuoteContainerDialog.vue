<script setup lang="ts">
import { ref, useTemplateRef, watch } from "vue";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { QuoteContainer } from "@/types/aduanaQuote";
import { required, wholeFrom } from "./aduanaQuoteFieldRules";

const open = defineModel<boolean>({ required: true });

const store = useAduanaQuoteStore();
const form = useTemplateRef("form");
const draft = ref<QuoteContainer>({ container_id: null, quantity: null });
const containerRules = [
  ...required("Elige el tipo de contenedor."),
  (id: unknown) =>
    !store.cargo.containers.some((row) => String(row.container_id) === String(id)) ||
    "Este contenedor ya está en la lista. Elimínalo para cambiar su cantidad.",
];

watch(open, (isOpen) => {
  if (isOpen) draft.value = { container_id: null, quantity: null };
});

async function add() {
  if (!(await form.value?.validate())?.valid) return;
  store.cargo.containers = [...store.cargo.containers, draft.value];
  open.value = false;
}
</script>

<template>
  <v-dialog
    v-model="open"
    persistent
    max-width="460"
  >
    <v-form
      ref="form"
      @submit.prevent="add"
    >
      <v-card>
        <v-card-title>Añadir Contenedor</v-card-title>
        <v-card-text>
          <v-select
            v-model="draft.container_id"
            :items="store.containerTypes"
            item-title="name"
            item-value="id"
            label="Contenedor"
            :rules="containerRules"
          />
          <v-text-field
            v-model="draft.quantity"
            label="Cantidad"
            type="number"
            min="1"
            :rules="wholeFrom(1, 'Escribe una cantidad entera de 1 o más.')"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn
            type="submit"
            color="success"
          >
            Aceptar
          </v-btn>
          <v-btn
            color="red"
            @click="open = false"
          >
            Cancelar
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-form>
  </v-dialog>
</template>
