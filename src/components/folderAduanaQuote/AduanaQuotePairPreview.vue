<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, shallowRef, useTemplateRef, watch } from "vue";
import Swal from "sweetalert2";
import { usePricingPairPreview } from "@/components/quoteConsolidation/usePricingPairPreview";
import { useAppStore } from "@/stores/app";
import type { Id } from "@/types/aduanaQuote";
import type { DatosPrevisualizacion } from "@/types/cotizacion";

const PreviewQuote = defineAsyncComponent(() => import("@/components/folderPricing/PreviewQuote.vue"));

const open = defineModel<boolean>({ required: true });
const { pricingQuoteId } = defineProps<{ pricingQuoteId: Id }>();

const appStore = useAppStore();
const pairPreview = usePricingPairPreview();
const reportForm = useTemplateRef("reportForm");
const reportType = shallowRef("");
const preview = shallowRef<DatosPrevisualizacion | null>(null);
const page = shallowRef(1);
const pages = computed(() => (preview.value?.OpcionesSelecciondas as unknown[] | undefined)?.length ?? 0);
const choosingReport = computed(() => open.value && !preview.value);

watch(open, (opened) => {
  if (!opened) return;
  reportType.value = "";
  page.value = 1;
});

function close() {
  pairPreview.close();
  preview.value = null;
  open.value = false;
}

async function showPreview() {
  if (!(await reportForm.value?.validate())?.valid) return;
  appStore.spiner = true;
  const result = await pairPreview.open(pricingQuoteId, reportType.value);
  appStore.spiner = false;
  if ("problem" in result) {
    open.value = false;
    Swal.fire({ icon: "error", title: "No pudimos mostrar la previsualización", text: result.problem });
    return;
  }
  preview.value = result.preview;
}

onBeforeUnmount(pairPreview.close);
</script>

<template>
  <v-dialog
    :model-value="choosingReport"
    max-width="40%"
    @update:model-value="(shown) => shown || close()"
  >
    <v-card class="py-5">
      <v-card-title>SELECCIÓN DE TIPO DE REPORTE PARA LA PREVISUALIZACIÓN</v-card-title>
      <v-card-text>
        <v-form ref="reportForm">
          <v-radio-group
            v-model="reportType"
            :rules="[(value) => !!value || 'Elige el tipo de reporte']"
          >
            <v-radio
              label="Costo detallado por cada item"
              color="red-darken-3"
              value="DETALLE"
            />
            <v-radio
              label="Totales por servicios"
              color="indigo-darken-3"
              value="TOTAL"
            />
            <v-radio
              label="Reporte total general sin desglose"
              color="orange-darken-3"
              value="AGRUPADO"
            />
          </v-radio-group>
        </v-form>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn
          color="primary"
          variant="text"
          @click="showPreview"
        >
          Aceptar
        </v-btn>
        <v-btn
          color="red"
          variant="text"
          @click="close"
        >
          Cancelar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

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
