<script setup lang="ts">
import { shallowRef } from "vue";
import { storeToRefs } from "pinia";
import ClientPickerDialog from "@/components/comun/ClientPickerDialog.vue";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { ClienteListado } from "@/types/entidades";

const store = useAduanaQuoteStore();
const { header, marketing, statuses, people, priorities } = storeToRefs(store);
const pickingClient = shallowRef(false);
const required = (message: string) => [(value: unknown) => (value !== null && value !== undefined && value !== "") || message];

function chooseClient(client: ClienteListado) {
  header.value.client_id = client.id;
  header.value.client_name = client.nombrecompleto ?? "";
  header.value.client_phone = client.phone ?? "";
}
</script>

<template>
  <v-card
    variant="outlined"
    class="pa-4 h-100"
  >
    <div class="text-title-small mb-3">
      Datos principales
    </div>
    <v-row density="compact">
      <v-col
        cols="12"
        sm="6"
      >
        <v-autocomplete
          v-model="header.marketing_id"
          :items="marketing"
          item-title="name"
          item-value="id"
          label="Tipo de marketing"
          :rules="required('Elige el tipo de marketing.')"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
      >
        <v-autocomplete
          v-model="header.status_id"
          :items="statuses"
          item-title="name"
          item-value="id"
          label="Estado de la cotización"
          :rules="required('Elige el estado de la cotización.')"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
      >
        <v-autocomplete
          v-model="header.seller_id"
          :items="people"
          item-title="nombrecompleto"
          item-value="id"
          label="Ejecutivo"
          :rules="required('Elige el ejecutivo.')"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
      >
        <v-autocomplete
          v-model="header.pricing_user_id"
          :items="people"
          item-title="nombrecompleto"
          item-value="id"
          label="Pricing (opcional)"
          clearable
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
      >
        <v-select
          v-model="header.priority_id"
          :items="priorities"
          item-title="name"
          item-value="id"
          label="Prioridad (opcional)"
          clearable
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
      >
        <v-switch
          v-model="header.dangerous_goods"
          label="Mercancía peligrosa"
          color="warning"
          hide-details
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="8"
      >
        <v-text-field
          :model-value="header.client_name"
          label="Cliente"
          placeholder="Busca y elige el cliente"
          append-inner-icon="mdi-account-search"
          readonly
          :rules="required('Elige el cliente.')"
          variant="outlined"
          density="compact"
          @click="pickingClient = true"
          @click:append-inner="pickingClient = true"
        />
      </v-col>
      <v-col
        cols="12"
        sm="4"
      >
        <v-text-field
          :model-value="header.client_phone"
          label="Teléfono"
          readonly
          variant="outlined"
          density="compact"
        />
      </v-col>
    </v-row>
    <ClientPickerDialog
      v-model="pickingClient"
      @select="chooseClient"
    />
  </v-card>
</template>
