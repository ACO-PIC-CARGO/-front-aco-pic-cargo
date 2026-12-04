import { computed, ref, watch, type Ref } from "vue";
import type { Id } from "@/types/aduanaQuote";
import { hasFailed, rowsOf } from "@/utils/request";
import {
  listAduanaQuoteMessages,
  sendAduanaQuoteMessage,
  type AduanaQuoteMessage,
  type SentAduanaQuoteMessage,
} from "./aduanaQuoteFlowApi";

/** Bumped when a thread changes outside the thread itself, such as a request to Pricing with a note. */
export const aduanaThreadVersion = ref(0);

export const aduanaThreadChanged = (): void => {
  aduanaThreadVersion.value++;
};

export function useAduanaThread(quoteId: Ref<Id>, onSent: (message: SentAduanaQuoteMessage & { body: string }) => void) {
  const messages = ref<AduanaQuoteMessage[]>([]);
  const draft = ref("");
  const sending = ref(false);
  const errorText = ref("");
  const count = computed(() => messages.value.length);
  const canSend = computed(() => draft.value.trim() !== "" && !sending.value);

  async function load() {
    const requested = quoteId.value;
    const answer = await listAduanaQuoteMessages(requested);
    if (requested !== quoteId.value) return;
    if (hasFailed(answer)) {
      errorText.value = answer.mensaje;
      return;
    }
    messages.value = rowsOf(answer);
    errorText.value = "";
  }

  async function send() {
    if (!canSend.value) return;
    const requested = quoteId.value;
    const body = draft.value.trim();
    sending.value = true;
    errorText.value = "";
    const answer = await sendAduanaQuoteMessage(requested, body);
    if (requested !== quoteId.value) return;
    sending.value = false;
    if (!answer.estadoflag) {
      errorText.value = answer.mensaje;
      return;
    }
    draft.value = "";
    const sent = answer.data[0];
    if (sent) onSent({ ...sent, body });
    await load();
  }

  watch(
    quoteId,
    () => {
      messages.value = [];
      draft.value = "";
      errorText.value = "";
      sending.value = false;
      load();
    },
    { immediate: true },
  );
  watch(aduanaThreadVersion, load);

  return { messages, draft, sending, errorText, count, canSend, send };
}
