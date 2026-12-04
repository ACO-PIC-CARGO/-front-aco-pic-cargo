<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import PricingRequestNotice from "@/components/folderPricing/QuoteNotifications/PricingRequestNotice.vue";
import ReturnedNotice from "@/components/folderPricing/QuoteNotifications/ReturnedNotice.vue";
import { noticeAsQuoteNotice } from "./aduanaQuoteFlow";
import { useAduanaQuoteNoticeInbox, type NoticeSource } from "./useAduanaQuoteNoticeInbox";

const props = defineProps<{ socket: NoticeSource }>();

const router = useRouter();
const { current, dismiss } = useAduanaQuoteNoticeInbox(props.socket);

const shown = computed(() => (current.value ? noticeAsQuoteNotice(current.value) : null));
const maxWidth = computed(() => (current.value?.kind === "pricing_request" ? 640 : 450));

function viewQuote() {
  const notice = dismiss();
  if (notice) window.open(router.resolve({ name: "aduanaQuoteView", params: { quoteId: notice.quote_id } }).href, "_blank", "noopener");
}
</script>

<template>
  <v-dialog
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
</template>
