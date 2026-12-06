<script setup lang="ts">
import { reactive, watch } from "vue";
import { storeToRefs } from "pinia";
import FormatFecha from "@/components/comun/FormatFecha.vue";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { useAppStore } from "@/stores/app";
import type { AduanaQuotePanelFilters } from "@/types/aduanaQuote";

/** Pricing's "Filtrar Cotización" side panel for the Aduanas list, without its reports. */
const props = defineProps<{ filters: AduanaQuotePanelFilters; from: string | null; to: string | null; dated: boolean }>();
const open = defineModel<boolean>({ required: true });
const emit = defineEmits<{ apply: [filters: AduanaQuotePanelFilters, from: string | null, to: string | null]; clear: [] }>();

const appStore = useAppStore();
const { marketing, statuses, people, modalities, shipments, incoterms } = storeToRefs(useAduanaQuoteStore());
const draft = reactive({ ...props.filters, from: props.from, to: props.to });

watch(open, (isOpen) => {
  if (isOpen) Object.assign(draft, props.filters, { from: props.from, to: props.to });
});

function apply() {
  const { from, to, ...filters } = draft;
  emit("apply", filters, from, to);
  open.value = false;
}

function clear() {
  emit("clear");
  open.value = false;
}
</script>

<template>
  <v-navigation-drawer
    v-model="open"
    location="right"
    temporary
    width="600"
  >
    <v-card
      flat
      class="pa-4"
    >
      <v-card-title class="d-flex align-center pa-0 mb-4">
        Filtrar Cotización
        <v-spacer />
        <v-btn
          icon
          variant="text"
          aria-label="Cerrar"
          @click="open = false"
        >
          <v-icon>mdi-close</v-icon>
        </v-btn>
      </v-card-title>
      <v-row density="compact">
        <v-col
          cols="12"
          sm="6"
        >
          <v-autocomplete
            v-model="draft.client_id"
            label="Cliente"
            :items="appStore.clientes"
            item-title="namelong"
            item-value="id"
            variant="underlined"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          sm="6"
        >
          <v-autocomplete
            v-model="draft.marketing_id"
            label="Tipo de Marketing"
            :items="marketing"
            item-title="name"
            item-value="id"
            variant="underlined"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          sm="6"
        >
          <v-autocomplete
            v-model="draft.status_id"
            label="Estado de la Cotización"
            :items="statuses"
            item-title="name"
            item-value="id"
            variant="underlined"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          sm="6"
        >
          <v-autocomplete
            v-model="draft.pricing_user_id"
            label="Pricing."
            :items="people"
            item-title="nombrecompleto"
            item-value="id"
            variant="underlined"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          sm="6"
        >
          <v-autocomplete
            v-model="draft.seller_id"
            label="Ejecutivo."
            :items="people"
            item-title="nombrecompleto"
            item-value="id"
            variant="underlined"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          sm="6"
        >
          <v-autocomplete
            v-model="draft.modality_id"
            label="Sentido"
            :items="modalities"
            item-title="name"
            item-value="id"
            variant="underlined"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          sm="6"
        >
          <v-autocomplete
            v-model="draft.shipment_id"
            label="Carga"
            :items="shipments"
            item-title="embarque"
            item-value="id"
            variant="underlined"
            clearable
          />
        </v-col>
        <v-col
          cols="12"
          sm="6"
        >
          <v-autocomplete
            v-model="draft.incoterm_id"
            label="Incoterm"
            :items="incoterms"
            item-title="name"
            item-value="id"
            variant="underlined"
            clearable
          />
        </v-col>
      </v-row>
      <template v-if="dated">
        <v-divider class="my-3" />
        <p class="text-body-medium font-weight-bold mb-2">
          Filtro Fechas:
        </p>
        <v-row density="compact">
          <v-col
            cols="12"
            sm="6"
          >
            <FormatFecha
              v-model="draft.from"
              label="Fecha Creación Desde"
              clearable
            />
          </v-col>
          <v-col
            cols="12"
            sm="6"
          >
            <FormatFecha
              v-model="draft.to"
              label="Fecha Creación Hasta"
              clearable
            />
          </v-col>
        </v-row>
      </template>
      <v-card-actions class="justify-end px-0 mt-4">
        <v-btn
          color="success"
          variant="elevated"
          prepend-icon="mdi-filter"
          @click="apply"
        >
          Filtrar
        </v-btn>
        <v-btn
          variant="outlined"
          prepend-icon="mdi-filter-remove"
          @click="clear"
        >
          Limpiar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-navigation-drawer>
</template>
