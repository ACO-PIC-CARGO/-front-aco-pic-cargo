import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { rowsOf } from "@/utils/request";
import { sessionBranchId } from "@/utils/sesion";
import { listPendingAduanaQuoteNotices, markAduanaQuoteNoticeSeen, type AduanaQuoteNotice } from "./aduanaQuoteFlowApi";

export const ADUANA_NOTICE_EVENT = "aviso-cotizacion-aduana";
/** A click landing right after a notice appears was meant for the one before it. */
export const DISMISS_GUARD_MS = 400;

type NoticeListener = (notice: AduanaQuoteNotice) => void;

export interface NoticeSource {
  on(event: string, listener: NoticeListener): unknown;
  off(event: string, listener: NoticeListener): unknown;
}

export function useAduanaQuoteNoticeInbox(socket: NoticeSource) {
  const queue = ref<AduanaQuoteNotice[]>([]);
  const handled = new Set<string>();
  let shownAt = 0;

  function enqueue(notice: AduanaQuoteNotice) {
    const id = String(notice.notification_id);
    if (handled.has(id) || Number(notice.branch_id) !== Number(sessionBranchId())) return;
    if (queue.value.some((queued) => String(queued.notification_id) === id)) return;
    if (!queue.value.length) shownAt = Date.now();
    queue.value.push(notice);
  }

  onMounted(async () => {
    socket.on(ADUANA_NOTICE_EVENT, enqueue);
    // A failed load leaves the notices stored; they show again the next time ACO opens.
    rowsOf(await listPendingAduanaQuoteNotices()).forEach(enqueue);
  });

  onBeforeUnmount(() => socket.off(ADUANA_NOTICE_EVENT, enqueue));

  function dismiss(): AduanaQuoteNotice | null {
    const [notice] = queue.value;
    if (!notice || Date.now() - shownAt < DISMISS_GUARD_MS) return null;
    handled.add(String(notice.notification_id));
    queue.value = queue.value.slice(1);
    shownAt = Date.now();
    void markAduanaQuoteNoticeSeen(notice.notification_id);
    return notice;
  }

  return { current: computed(() => queue.value[0] ?? null), dismiss };
}
