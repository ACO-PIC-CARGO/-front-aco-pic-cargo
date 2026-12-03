<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { storeToRefs } from "pinia";
import Swal from "sweetalert2";
import AduanaIncotermCosts from "@/components/Configuracion/Aduanas/AduanaIncotermCosts.vue";
import { useAduanaCatalogStore } from "@/stores/aduanaCatalog";
import { usePricingStore } from "@/stores/pricing";
import type { AduanaCostIncoterm, AduanaCostRoute } from "@/types/aduanaCatalog";
import type { Modalidad } from "@/types/catalogos";
import type { TipoCarga } from "@/types/cotizacion";
import { hasFailed } from "@/utils/request";

const store = useAduanaCatalogStore();
const pricingStore = usePricingStore();
const { costIncoterms } = storeToRefs(store);

const modalityId = ref<number | null>(null);
const shipmentId = ref<number | null>(null);
const incoterm = ref<AduanaCostIncoterm | null>(null);
const loadingIncoterms = shallowRef(false);

const modalityName = computed(() => pricingStore.listModality.find((item: Modalidad) => item.id === modalityId.value)?.name ?? "");
const shipmentName = computed(() => pricingStore.listShipment.find((item: TipoCarga) => item.id === shipmentId.value)?.embarque ?? "");
const route = computed<AduanaCostRoute | null>(() =>
  modalityId.value && shipmentId.value && incoterm.value
    ? { modality_id: modalityId.value, shipment_id: shipmentId.value, incoterm_id: incoterm.value.id }
    : null,
);
const routeTitle = computed(() => [incoterm.value?.name, modalityName.value, shipmentName.value].filter(Boolean).join(" · "));

const incotermSummary = (item: AduanaCostIncoterm) =>
  item.costs ? `${item.costs} ${item.costs === 1 ? "costo" : "costos"} · ${item.updated_config}` : "Sin costos";

/** Reloads the incoterm list; keeps the chosen incoterm, or picks the first with costs. */
async function loadIncoterms() {
  if (!modalityId.value || !shipmentId.value) {
    costIncoterms.value = [];
    incoterm.value = null;
    return;
  }
  loadingIncoterms.value = true;
  const [answer] = await Promise.all([
    store.loadCostIncoterms(modalityId.value, shipmentId.value),
    store.loadCostMultipliers(shipmentId.value),
  ]);
  loadingIncoterms.value = false;
  if (hasFailed(answer)) {
    Swal.fire({ icon: "error", text: answer.mensaje });
    return;
  }
  incoterm.value =
    costIncoterms.value.find((item) => item.id === incoterm.value?.id) ??
    costIncoterms.value.find((item) => item.costs > 0) ??
    null;
}

watch([modalityId, shipmentId], () => {
  incoterm.value = null;
  loadIncoterms();
});

onMounted(() =>
  Promise.all([
    pricingStore.listModality.length ? null : pricingStore.getModality(),
    pricingStore.listShipment.length ? null : pricingStore.getShipment(),
    store.loadServices(),
  ]),
);
</script>

<template>
  <v-card class="px-3 px-sm-5 py-4">
    <v-row density="compact">
      <v-col
        cols="12"
        sm="6"
        md="3"
      >
        <v-select
          id="aduana-cost-modality"
          v-model="modalityId"
          :items="pricingStore.listModality"
          item-title="name"
          item-value="id"
          label="Modalidad"
          density="comfortable"
          hide-details
        />
      </v-col>
      <v-col
        cols="12"
        sm="6"
        md="3"
      >
        <v-select
          id="aduana-cost-shipment"
          v-model="shipmentId"
          :items="pricingStore.listShipment"
          item-title="embarque"
          item-value="id"
          label="Tipo de embarque"
          density="comfortable"
          hide-details
        />
      </v-col>
    </v-row>

    <v-alert
      v-if="!modalityId || !shipmentId"
      type="info"
      variant="tonal"
      class="mt-5"
      text="Elige la modalidad y el tipo de embarque para ver sus incoterms y costos."
    />

    <v-row
      v-else
      class="mt-3"
    >
      <v-col
        cols="12"
        md="3"
      >
        <v-card
          variant="outlined"
          class="incoterms"
        >
          <v-card-title class="text-title-medium font-weight-bold">
            Incoterms
          </v-card-title>
          <v-progress-linear
            v-if="loadingIncoterms"
            indeterminate
            color="primary"
          />
          <v-list
            density="compact"
            nav
            aria-label="Incoterms"
          >
            <v-list-item
              v-for="item in costIncoterms"
              :key="item.id"
              :active="item.id === incoterm?.id"
              color="primary"
              :title="item.name"
              :subtitle="incotermSummary(item)"
              @click="incoterm = item"
            />
          </v-list>
        </v-card>
      </v-col>
      <v-col
        cols="12"
        md="9"
      >
        <AduanaIncotermCosts
          v-if="route"
          :key="JSON.stringify(route)"
          :route="route"
          :title="routeTitle"
          @changed="loadIncoterms"
        />
        <v-alert
          v-else
          type="info"
          variant="tonal"
          text="Elige un incoterm de la lista para ver y editar sus costos."
        />
      </v-col>
    </v-row>
  </v-card>
</template>

<style scoped>
.incoterms {
  position: sticky;
  top: 72px;
}
</style>
