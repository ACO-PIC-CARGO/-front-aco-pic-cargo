<script setup lang="ts">
import { computed, defineAsyncComponent, shallowRef, watch } from "vue";
import { usePricingPairPreview } from "@/components/quoteConsolidation/usePricingPairPreview";
import { useAppStore } from "@/stores/app";
import type { Id } from "@/types/aduanaQuote";
import type { DatosPrevisualizacion } from "@/types/cotizacion";
import { aduanaNotice } from "@/utils/aduanaNotice";
import type { ReportType } from "./aduanaQuotePreview";
import AduanaQuoteReportTypeDialog from "./AduanaQuoteReportTypeDialog.vue";

const PreviewQuote = defineAsyncComponent(() => import("@/components/folderPricing/PreviewQuote.vue"));

const open = defineModel<boolean>({ required: true });
const { pricingQuoteId } = defineProps<{ pricingQuoteId: Id }>();

const appStore = useAppStore();
const { build } = usePricingPairPreview();
const preview = shallowRef<DatosPrevisualizacion | null>(null);
const page = shallowRef(1);
const pages = computed(() => (preview.value?.OpcionesSelecciondas as unknown[] | undefined)?.length ?? 0);
const choosingReport = computed(() => open.value && !preview.value);

watch(open, (opened) => {
  if (!opened) return;
  page.value = 1;
});

function close() {
  preview.value = null;
  open.value = false;
}

async function showPreview(reportType: ReportType) {
  appStore.spiner = true;
  const result = await build(pricingQuoteId, reportType);
  appStore.spiner = false;
  if ("problem" in result) {
    close();
    aduanaNotice("failure", { title: "No pudimos mostrar la previsualización", text: result.problem });
    return;
  }
  preview.value = result.preview;
}
</script>

<template>
  <AduanaQuoteReportTypeDialog
    :open="choosingReport"
    @choose="showPreview"
    @cancel="close"
  />

  <v-dialog
    :model-value="preview !== null"
    scrollable
    persistent
    max-width="80%"
    transition="dialog-transition"
  >
    <v-card>
      <v-card-title class="bg-indigo text-white my-0 py-0 d-flex align-center flex-wrap">
        PREVISUALIZACIÓN DE LA COTIZACIÓN - NO TIENE NINGÚN VALOR COMERCIAL
        <v-spacer />
        <v-btn
          variant="text"
          icon
          color="white"
          aria-label="Cerrar la previsualización"
          @click="close"
        >
          <v-icon>mdi-close</v-icon>
        </v-btn>
      </v-card-title>
      <v-card-text>
        <PreviewQuote
          :data="preview"
          :index="page"
        />
      </v-card-text>
      <v-card-actions>
        <div class="text-center">
          <v-pagination
            v-model="page"
            :length="pages"
            rounded
          />
        </div>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
