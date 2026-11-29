<script setup lang="ts">
import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { Id } from "@/types/aduanaQuote";
import { chosenOptionTitle } from "@/utils/selectOptions";
import { chargeableWeight, isAir, volumetricWeight } from "./aduanaQuoteCargo";
import { incotermTitle } from "./aduanaQuoteFormat";
import { toNumber } from "./aduanaQuoteQuantity";

const { readonly, header, cargo, shipment, fcl, modalities, shipments, incoterms, containerTypes, portsOrigin, portsDestination } =
  storeToRefs(useAduanaQuoteStore());
const weight = computed(() => toNumber(cargo.value.weight_kg));
const volume = computed(() => toNumber(cargo.value.volume_m3));
const showsAirWeights = computed(() => isAir(shipment.value) && weight.value > 0 && volume.value > 0);
const containerName = (id: Id | null) => containerTypes.value.find((item) => String(item.id) === String(id))?.name ?? "";
</script>

<template>
  <v-card class="quote-summary mt-2">
    <v-card-title class="quote-summary__title text-center text-white py-0">
      <h6>DATOS DE LA COTIZACIÓN</h6>
    </v-card-title>
    <v-card-text>
      <v-select
        v-model="header.modality_id"
        label="Sentido"
        density="compact"
        class="mt-4 mb-5"
        :items="modalities"
        item-title="name"
        item-value="id"
        readonly
      >
        <template #selection="{ internalItem }">
          {{ chosenOptionTitle(internalItem) }}
        </template>
      </v-select>
      <v-select
        v-model="header.shipment_id"
        label="Tipo de Embarque"
        density="compact"
        class="my-1"
        :items="shipments"
        item-title="embarque"
        item-value="id"
        readonly
      >
        <template #selection="{ internalItem }">
          {{ chosenOptionTitle(internalItem) }}
        </template>
      </v-select>
      <v-select
        v-model="header.incoterm_id"
        label="Incoterms"
        density="compact"
        class="my-1"
        :items="incoterms"
        :item-title="incotermTitle"
        item-value="id"
        readonly
      >
        <template #selection="{ internalItem }">
          {{ chosenOptionTitle(internalItem) }}
        </template>
      </v-select>
      <v-autocomplete
        v-model="header.port_origin_id"
        label="Puerto Origen"
        density="compact"
        class="my-1"
        :items="portsOrigin"
        item-title="name"
        item-value="id_port"
        :readonly="readonly"
      >
        <template #selection="{ internalItem }">
          {{ chosenOptionTitle(internalItem) }}
        </template>
      </v-autocomplete>
      <v-autocomplete
        v-model="header.port_destination_id"
        label="Puerto Destino"
        density="compact"
        class="my-1"
        :items="portsDestination"
        item-title="name"
        item-value="id_port"
        :readonly="readonly"
      >
        <template #selection="{ internalItem }">
          {{ chosenOptionTitle(internalItem) }}
        </template>
      </v-autocomplete>
      <v-text-field
        :model-value="cargo.fob"
        label="Valor de la mercancía (FOB)"
        prefix="$"
        density="compact"
        class="my-1"
        readonly
      />
      <template v-if="fcl">
        <p v-if="cargo.containers.length">
          <b>Contenedores:</b>
        </p>
        <p
          v-for="container in cargo.containers"
          :key="String(container.container_id)"
        >
          {{ containerName(container.container_id) }} : {{ container.quantity }}
        </p>
      </template>
      <template v-else>
        <p v-if="cargo.packages">
          <b>Nro Bultos :</b> {{ cargo.packages }} uni.
        </p>
        <p v-if="weight">
          <b>Peso :</b> {{ weight }} kg
        </p>
        <p v-if="volume">
          <b>Volumen :</b> {{ volume }} m<sup>3</sup>
        </p>
        <template v-if="showsAirWeights">
          <p><b>Peso cargable :</b> {{ chargeableWeight(weight, volume) }} kg</p>
          <p><b>Peso volumétrico :</b> {{ volumetricWeight(volume) }} kg</p>
        </template>
      </template>
      <p v-if="header.goods_description">
        <b>Desc. Carga :</b> {{ header.goods_description }}
      </p>
    </v-card-text>
  </v-card>
</template>

<style scoped>
.quote-summary {
  font-size: 0.8rem;
}

.quote-summary__title {
  background-color: #64b5f6;
}

.quote-summary p {
  margin: 4px 0;
}
</style>
