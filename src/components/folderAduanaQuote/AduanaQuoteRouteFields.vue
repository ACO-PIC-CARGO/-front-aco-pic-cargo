<script setup lang="ts">
import { computed, onMounted, watch } from "vue";
import { storeToRefs } from "pinia";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { useShipmentSubtypeStore } from "@/stores/shipmentSubtype";
import { serverSearchText } from "@/utils/serverSearch";

type PortKind = "origin" | "destination";

const store = useAduanaQuoteStore();
const subtypeStore = useShipmentSubtypeStore();
const { header, setup, modalities, shipments, incoterms, portsOrigin, portsDestination } = storeToRefs(store);
const subtypes = computed(() => subtypeStore.ofShipment(header.value.shipment_id));
const showsSupplier = computed(() =>
  incoterms.value.some((item) => String(item.id) === String(header.value.incoterm_id) && item.name === "EXW"),
);
const required = (message: string) => [(value: unknown) => (value !== null && value !== undefined && value !== "") || message];
const timers: Partial<Record<PortKind, ReturnType<typeof setTimeout>>> = {};

function searchPorts(kind: PortKind, text: string | null) {
  const search = serverSearchText(text, kind === "origin" ? portsOrigin.value : portsDestination.value, (port) => port.name);
  if (!search) return;
  clearTimeout(timers[kind]);
  timers[kind] = setTimeout(() => store.loadPorts(kind, search), 300);
}

watch(
  () => header.value.shipment_id,
  (shipmentId) => {
    header.value.shipment_subtype_id = subtypeStore.individualOf(shipmentId)?.id ?? null;
    header.value.port_origin_id = null;
    header.value.port_destination_id = null;
    store.loadPorts("origin", null);
    store.loadPorts("destination", null);
  },
);

onMounted(() => subtypeStore.load());
</script>

<template>
  <v-card
    variant="outlined"
    class="pa-4 h-100"
  >
    <div class="text-title-small mb-3">
      Ruta y régimen
    </div>
    <v-row density="compact">
      <v-col
        cols="12"
        sm="6"
      >
        <v-select
          v-model="header.modality_id"
          :items="modalities"
          item-title="name"
          item-value="id"
          label="Sentido"
          :rules="required('Elige el sentido.')"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
      >
        <v-select
          v-model="header.shipment_id"
          :items="shipments"
          item-title="embarque"
          item-value="id"
          label="Tipo de embarque"
          :rules="required('Elige el tipo de embarque.')"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        v-if="subtypes.length"
        cols="12"
        sm="6"
      >
        <v-select
          v-model="header.shipment_subtype_id"
          :items="subtypes"
          item-title="name"
          item-value="id"
          label="Sub tipo de embarque"
          :rules="required('Elige el sub tipo de embarque.')"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
      >
        <v-autocomplete
          v-model="header.incoterm_id"
          :items="incoterms"
          item-title="name"
          item-value="id"
          label="Incoterm"
          hint="Informativo: no cambia los servicios ni los costos."
          persistent-hint
          :rules="required('Elige el incoterm.')"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
      >
        <v-select
          v-model="header.regime_id"
          :items="setup.regimes"
          item-title="name"
          item-value="id"
          label="Régimen aduanero"
          :rules="required('Elige el régimen.')"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
      >
        <v-autocomplete
          v-model="header.port_origin_id"
          :items="portsOrigin"
          item-title="name"
          item-value="id_port"
          label="Puerto de origen"
          :disabled="!header.shipment_id"
          no-data-text="Escribe para buscar el puerto."
          :rules="required('Elige el puerto de origen.')"
          variant="outlined"
          density="compact"
          @update:search="searchPorts('origin', $event)"
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
      >
        <v-autocomplete
          v-model="header.port_destination_id"
          :items="portsDestination"
          item-title="name"
          item-value="id_port"
          label="Puerto de destino"
          :disabled="!header.shipment_id"
          no-data-text="Escribe para buscar el puerto."
          :rules="required('Elige el puerto de destino.')"
          variant="outlined"
          density="compact"
          @update:search="searchPorts('destination', $event)"
        />
      </v-col>
      <template v-if="showsSupplier">
        <v-col
          cols="12"
          sm="6"
        >
          <v-text-field
            v-model="header.supplier_name"
            label="Nombre del proveedor"
            counter="150"
            maxlength="150"
            variant="outlined"
            density="compact"
          />
        </v-col>
        <v-col
          cols="12"
          sm="6"
        >
          <v-text-field
            v-model="header.supplier_phone"
            label="Teléfono del proveedor"
            counter="50"
            maxlength="50"
            variant="outlined"
            density="compact"
          />
        </v-col>
        <v-col cols="12">
          <v-text-field
            v-model="header.supplier_address"
            label="Dirección del proveedor"
            counter="250"
            maxlength="250"
            variant="outlined"
            density="compact"
          />
        </v-col>
      </template>
    </v-row>
  </v-card>
</template>
