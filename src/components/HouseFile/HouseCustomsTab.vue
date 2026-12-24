<script setup lang="ts">
import { ref } from "vue";
import HouseCustomsDocuments from "./HouseCustomsDocuments.vue";
import HouseCustomsEmail from "./HouseCustomsEmail.vue";
import type { CustomsDocument, CustomsPlaceholders } from "./houseCustomsApi";

// House > tab "Documentos de Aduana": tabla de documentos y, abajo, el correo a la sucursal de aduana.
defineProps<{ houseId: number; canEdit: boolean; placeholders: CustomsPlaceholders }>();

const documents = ref<CustomsDocument[]>([]);
const selected = ref<number[]>([]);
</script>

<template>
  <div class="d-flex flex-column ga-4">
    <HouseCustomsDocuments
      v-model:selected="selected"
      :house-id="houseId"
      :can-edit="canEdit"
      @loaded="documents = $event"
    />
    <HouseCustomsEmail
      v-model:selected="selected"
      :house-id="houseId"
      :can-edit="canEdit"
      :documents="documents"
      :placeholders="placeholders"
    />
  </div>
</template>
