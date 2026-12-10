<script setup lang="ts">
import { computed, defineAsyncComponent, shallowRef } from "vue";
import { useAppStore } from "@/stores/app";
import type { Id } from "@/types/aduanaQuote";
import type { DatosPrevisualizacion } from "@/types/cotizacion";
import { usePricingPairPreview } from "./usePricingPairPreview";

const PreviewQuote = defineAsyncComponent(() => import("@/components/folderPricing/PreviewQuote.vue"));

const REPORT_TYPES = [
  { value: "DETALLE", label: "Costo detallado por cada item", color: "red-darken-3" },
  { value: "TOTAL", label: "Totales por servicios", color: "indigo-darken-3" },
  { value: "AGRUPADO", label: "Reporte total general sin desglose", color: "orange-darken-3" },
];

const { pricingQuoteId } = defineProps<{ pricingQuoteId: Id }>();

const appStore = useAppStore();
const { build } = usePricingPairPreview();
const reportType = shallowRef<string | null>(null);
const preview = shallowRef<DatosPrevisualizacion | null>(null);
const problem = shallowRef("");
const loading = shallowRef(false);
const page = shallowRef(1);
const pages = computed(() => (preview.value?.OpcionesSelecciondas as unknown[] | undefined)?.length ?? 0);

async function show(tipo: string | null) {
  if (!tipo) return;
  loading.value = true;
  appStore.spiner = true;
  const result = await build(pricingQuoteId, tipo);
  appStore.spiner = false;
  loading.value = false;
  page.value = 1;
  preview.value = "preview" in result ? result.preview : null;
  problem.value = "problem" in result ? result.problem : "";
}
</script>

<template>
  <div>
    <v-radio-group
      v-model="reportType"
      label="Tipo de reporte"
      inline
      hide-details
      :disabled="loading"
      @update:model-value="show"
    >
      <v-radio
        v-for="type in REPORT_TYPES"
        :key="type.value"
        :label="type.label"
        :color="type.color"
        :value="type.value"
      />
    </v-radio-group>
    <p
      v-if="!reportType"
      class="text-medium-emphasis mt-2"
    >
      Elige el tipo de reporte para ver la cotización unificada como la recibirá el cliente.
    </p>
    <v-alert
      v-if="problem"
      type="error"
      variant="tonal"
      density="compact"
      class="mt-3"
    >
      {{ problem }}
    </v-alert>
    <template v-if="preview">
      <PreviewQuote
        class="mt-3"
        :data="preview"
        :index="page"
      />
      <div
        v-if="pages > 1"
        class="d-flex justify-center mt-2"
      >
        <v-pagination
          v-model="page"
          :length="pages"
          rounded
        />
      </div>
    </template>
  </div>
</template>
