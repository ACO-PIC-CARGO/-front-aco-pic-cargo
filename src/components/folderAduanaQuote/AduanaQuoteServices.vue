<script setup lang="ts">
import { storeToRefs } from "pinia";
import Swal from "sweetalert2";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { QuoteService } from "@/types/aduanaQuote";
import { serviceLineCount } from "./aduanaQuoteLines";

const store = useAduanaQuoteStore();
const { services, options, routeReady, loadingCosts } = storeToRefs(store);

async function setIncluded(service: QuoteService, included: boolean) {
  const count = included ? 0 : serviceLineCount(options.value, service.service_id);
  if (count > 0) {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      titleText: `¿Quitar «${service.name}»?`,
      text: `Se borran ${count === 1 ? "su costo" : `sus ${count} costos`} en todas las opciones, incluidos los que escribiste o editaste.`,
      showCancelButton: true,
      confirmButtonText: "Quitar servicio",
      cancelButtonText: "Cancelar",
    });
    if (!isConfirmed) return;
  }
  store.setServiceIncluded(service.service_id, included);
}
</script>

<template>
  <v-card
    variant="outlined"
    class="pa-4"
  >
    <div class="text-title-small mb-1">
      Servicios
    </div>
    <p class="text-body-small text-medium-emphasis mb-3">
      Vienen marcados los que el catálogo precarga para esta ruta. Desmarca un servicio para quitar sus costos.
    </p>
    <v-alert
      v-if="!routeReady"
      type="info"
      variant="tonal"
      text="Elige el sentido y el tipo de embarque para ver los servicios de aduana de esta ruta."
    />
    <v-progress-linear
      v-else-if="loadingCosts"
      indeterminate
      color="primary"
    />
    <v-alert
      v-else-if="!services.length"
      type="warning"
      variant="tonal"
      text="No hay costos predefinidos de aduana para esta ruta. Revisa el sentido, el embarque y el régimen, o agrega costos en Ficheros › Aduanas."
    />
    <div
      v-else
      class="d-flex flex-wrap ga-4"
    >
      <v-checkbox
        v-for="service in services"
        :key="String(service.service_id)"
        :model-value="service.included"
        :label="service.name"
        color="primary"
        hide-details
        density="compact"
        @update:model-value="setIncluded(service, Boolean($event))"
      />
    </div>
  </v-card>
</template>
