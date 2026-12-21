<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, shallowRef, useTemplateRef, watch } from "vue";
import { usePricingQuoteHold } from "@/components/quoteConsolidation/usePricingQuoteHold";
import { useAppStore } from "@/stores/app";
import type { Id } from "@/types/aduanaQuote";
import { aduanaNotice } from "@/utils/aduanaNotice";

// Pricing's own notes step: its report type, preview, print and WhatsApp dialogs run here unchanged.
const PricingNotes = defineAsyncComponent(() => import("@/components/folderPricing/VerComponent/NotasComponent.vue"));

interface PricingPreviewFlow {
  abrirModalTipoReportePreview: () => void;
  previewOpen: boolean;
}

const { pricingQuoteId } = defineProps<{ pricingQuoteId: Id }>();

const appStore = useAppStore();
const quoteHold = usePricingQuoteHold();
const active = shallowRef(false);
const flow = useTemplateRef<PricingPreviewFlow>("flow");
const flowOpen = computed(() => Boolean(flow.value?.previewOpen));
let flowStarted = false;

async function open() {
  if (active.value) return;
  appStore.spiner = true;
  const problem = await quoteHold.hold(pricingQuoteId);
  appStore.spiner = false;
  if (problem) {
    aduanaNotice("failure", { title: "No pudimos abrir la preview", text: problem });
    return;
  }
  active.value = true;
}

function finish() {
  active.value = false;
  flowStarted = false;
  quoteHold.release();
}

watch(flow, (component) => component?.abrirModalTipoReportePreview());
watch(flowOpen, (isOpen) => {
  if (isOpen) flowStarted = true;
});
// Ends once Pricing's dialogs, after opening, are all closed; the spinner covers the gap while the preview is built.
watch(
  () => flowOpen.value || appStore.spiner,
  (busy) => {
    if (active.value && flowStarted && !busy) finish();
  },
);
onBeforeUnmount(() => {
  if (active.value) quoteHold.release();
});

defineExpose({ open });
</script>

<template>
  <div
    v-if="active"
    v-show="false"
  >
    <PricingNotes ref="flow" />
  </div>
</template>
