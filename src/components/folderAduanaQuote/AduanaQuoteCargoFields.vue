<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { storeToRefs } from "pinia";
import { amountRule } from "@/components/Configuracion/Aduanas/aduanaTaxRules";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { chargeableWeight, isAir, volumetricWeight } from "./aduanaQuoteCargo";
import { toNumber } from "./aduanaQuoteQuantity";
import VolumeCalculatorDialog from "./VolumeCalculatorDialog.vue";

const store = useAduanaQuoteStore();
const { cargo, header, shipment, fcl, containerTypes } = storeToRefs(store);
const calculating = shallowRef(false);
const air = computed(() => isAir(shipment.value));
const money = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cif = computed(() => money.format(toNumber(cargo.value.fob) + toNumber(cargo.value.freight) + toNumber(cargo.value.insurance)));
const airWeights = computed(() => ({
  volumetric: volumetricWeight(toNumber(cargo.value.volume_m3)),
  chargeable: chargeableWeight(toNumber(cargo.value.weight_kg), toNumber(cargo.value.volume_m3)),
}));
const positive = (message: string) => [(value: unknown) => Number(value) > 0 || message];
const wholeAtLeastOne = [(value: unknown) => (Number.isInteger(Number(value)) && Number(value) >= 1) || "Escribe un número entero de 1 o más."];
const optionalAmount = [amountRule(null)];
const containersRule = [
  () => cargo.value.containers.some((row) => row.container_id !== null && Number(row.quantity) > 0) || "Agrega al menos un contenedor.",
];

function addContainer() {
  cargo.value.containers = [...cargo.value.containers, { container_id: null, quantity: 1 }];
}

function removeContainer(index: number) {
  cargo.value.containers = cargo.value.containers.filter((_, position) => position !== index);
}

function applyPieces(totals: { packages: number; weight_kg: number; volume_m3: number }) {
  cargo.value.packages = totals.packages;
  cargo.value.weight_kg = totals.weight_kg;
  cargo.value.volume_m3 = totals.volume_m3;
}
</script>

<template>
  <v-card
    variant="outlined"
    class="pa-4"
  >
    <div class="text-title-small mb-3">
      Carga y valores
    </div>
    <v-row density="compact">
      <template v-if="fcl">
        <v-col
          v-for="(row, index) in cargo.containers"
          :key="index"
          cols="12"
          md="6"
        >
          <div class="d-flex ga-2 align-start">
            <v-select
              v-model="row.container_id"
              :items="containerTypes"
              item-title="name"
              item-value="id"
              label="Contenedor"
              :rules="[(value: unknown) => value !== null || 'Elige el tipo de contenedor.']"
              variant="outlined"
              density="compact"
            />
            <v-text-field
              v-model="row.quantity"
              label="Cantidad"
              type="number"
              min="1"
              :rules="positive('Escribe una cantidad mayor que cero.')"
              variant="outlined"
              density="compact"
              style="max-width: 120px"
            />
            <v-btn
              icon="mdi-delete"
              variant="text"
              color="error"
              aria-label="Quitar contenedor"
              @click="removeContainer(index)"
            />
          </div>
        </v-col>
        <v-col cols="12">
          <v-btn
            color="primary"
            variant="tonal"
            prepend-icon="mdi-plus"
            @click="addContainer"
          >
            Agregar contenedor
          </v-btn>
          <v-input
            :model-value="cargo.containers.length"
            :rules="containersRule"
            class="mt-1"
          />
        </v-col>
      </template>
      <template v-else>
        <v-col
          cols="12"
          sm="4"
        >
          <v-text-field
            v-model="cargo.packages"
            label="Número de bultos"
            type="number"
            min="0"
            :rules="positive('Escribe el número de bultos.')"
            variant="outlined"
            density="compact"
          />
        </v-col>
        <v-col
          cols="12"
          sm="4"
        >
          <v-text-field
            v-model="cargo.weight_kg"
            label="Peso (kg)"
            type="number"
            min="0"
            :rules="positive('Escribe el peso.')"
            variant="outlined"
            density="compact"
          />
        </v-col>
        <v-col
          cols="12"
          sm="4"
        >
          <v-text-field
            v-model="cargo.volume_m3"
            label="Volumen (m³)"
            type="number"
            min="0"
            :rules="positive('Escribe el volumen.')"
            variant="outlined"
            density="compact"
          />
        </v-col>
        <v-col
          cols="12"
          class="d-flex flex-wrap align-center ga-3"
        >
          <v-btn
            color="primary"
            variant="tonal"
            prepend-icon="mdi-calculator"
            @click="calculating = true"
          >
            Calculadora volumétrica
          </v-btn>
          <span
            v-if="air"
            class="text-body-small"
          >
            Peso volumétrico: {{ airWeights.volumetric }} kg · Peso cargable: {{ airWeights.chargeable }} kg
          </span>
        </v-col>
      </template>
      <v-col
        cols="12"
        sm="4"
      >
        <v-text-field
          v-model="cargo.tariff_lines"
          label="Líneas arancelarias"
          type="number"
          min="1"
          :rules="wholeAtLeastOne"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="8"
      >
        <v-text-field
          v-model="header.goods_description"
          label="Descripción de la mercancía"
          counter="500"
          maxlength="500"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="3"
      >
        <v-text-field
          v-model="cargo.fob"
          label="Valor FOB"
          type="number"
          min="0"
          :rules="optionalAmount"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="3"
      >
        <v-text-field
          v-model="cargo.freight"
          label="Flete"
          type="number"
          min="0"
          :rules="optionalAmount"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="3"
      >
        <v-text-field
          v-model="cargo.insurance"
          label="Seguro"
          type="number"
          min="0"
          :rules="optionalAmount"
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col
        cols="12"
        sm="3"
      >
        <v-text-field
          :model-value="cif"
          label="CIF"
          readonly
          variant="outlined"
          density="compact"
        />
      </v-col>
      <v-col cols="12">
        <p class="text-body-small text-medium-emphasis">
          FOB, flete y seguro se piden al guardar solo si algún impuesto o concepto de porcentaje los usa.
        </p>
      </v-col>
    </v-row>
    <VolumeCalculatorDialog
      v-model="calculating"
      @apply="applyPieces"
    />
  </v-card>
</template>
