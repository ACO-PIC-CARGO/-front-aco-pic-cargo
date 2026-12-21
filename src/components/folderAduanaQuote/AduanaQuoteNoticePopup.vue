<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import PricingRequestNotice from "@/components/folderPricing/QuoteNotifications/PricingRequestNotice.vue";
import ReturnedNotice from "@/components/folderPricing/QuoteNotifications/ReturnedNotice.vue";
import { noticeAsQuoteNotice } from "./aduanaQuoteFlow";
import { aduanaFromPricingResult } from "./aduanaQuoteFromPricing";
import { useAduanaQuoteNoticeInbox, type NoticeSource } from "./useAduanaQuoteNoticeInbox";
import { infoDeAviso, useAlertaRegistro } from "@/composables/useAlertaRegistro";

const props = defineProps<{ socket: NoticeSource }>();

const router = useRouter();
const { current, open, dismiss } = useAduanaQuoteNoticeInbox(props.socket);

// Registro de alertas (GERENCIA): mostrado con su imagen y cada botón que se pulse
const dialogo = ref<{ contentEl?: HTMLElement | null } | null>(null);
useAlertaRegistro(
  computed(() => dialogo.value?.contentEl ?? null),
  computed(() => (current.value ? infoDeAviso("aviso-cotizacion-aduana", "COTIZACION_ADUANA", current.value) : null)),
);

const shown = computed(() => (current.value ? noticeAsQuoteNotice(current.value) : null));
const maxWidth = computed(() => (shown.value?.kind === "pricing_request" ? 640 : 450));

function clearResult() {
  aduanaFromPricingResult.value = null;
}

function viewQuote() {
  const notice = open();
  if (notice) window.open(router.resolve({ name: "aduanaQuoteView", params: { quoteId: notice.quote_id } }).href, "_blank", "noopener");
}
</script>

<template>
  <v-dialog
    ref="dialogo"
    :model-value="!!shown"
    persistent
    :max-width="maxWidth"
  >
    <template v-if="shown">
      <PricingRequestNotice
        v-if="shown.kind === 'pricing_request'"
        :notice="shown"
        @view="viewQuote"
        @close="dismiss()"
      />
      <ReturnedNotice
        v-else
        :notice="shown"
        @view="viewQuote"
        @close="dismiss()"
      />
    </template>
  </v-dialog>
  <v-snackbar
    :model-value="!!aduanaFromPricingResult"
    :color="aduanaFromPricingResult?.failed ? 'warning' : 'success'"
    :timeout="8000"
    location="top right"
    @update:model-value="clearResult"
  >
    {{ aduanaFromPricingResult?.message }}
  </v-snackbar>
</template>
