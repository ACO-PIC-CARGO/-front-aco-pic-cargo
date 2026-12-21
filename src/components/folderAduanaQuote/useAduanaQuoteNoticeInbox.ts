import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { rowsOf } from "@/utils/request";
import { sessionBranchId } from "@/utils/sesion";
import { avisosEntrePestanas } from "@/utils/avisosPestanas";
import {
  dismissAduanaQuoteNotice,
  listPendingAduanaQuoteNotices,
  markAduanaQuoteNoticeSeen,
  type AduanaQuoteNotice,
} from "./aduanaQuoteFlowApi";

export const ADUANA_NOTICE_EVENT = "aviso-cotizacion-aduana";
/** Someone opened a notice shared with the team, so it closes on every screen. */
export const ADUANA_NOTICE_CLOSED_EVENT = "aviso-cotizacion-aduana-cerrado";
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

  function closeForAll({ notification_id }: Pick<AduanaQuoteNotice, "notification_id">) {
    const id = String(notification_id);
    handled.add(id);
    if (String(queue.value[0]?.notification_id) === id) shownAt = Date.now();
    queue.value = queue.value.filter((queued) => String(queued.notification_id) !== id);
  }

  // otra pestaña de ACO: no repetir lo que ya muestra; lo que se atiende allá se quita aquí
  const pestanas = avisosEntrePestanas(
    ADUANA_NOTICE_EVENT,
    () => queue.value.map((queued) => String(queued.notification_id)),
    (id) => closeForAll({ notification_id: id }),
  );

  onMounted(async () => {
    socket.on(ADUANA_NOTICE_EVENT, enqueue);
    socket.on(ADUANA_NOTICE_CLOSED_EVENT, closeForAll);
    // A failed load leaves the notices stored; they show again the next time ACO opens.
    const otras = await pestanas.enOtrasPestanas();
    rowsOf(await listPendingAduanaQuoteNotices()).filter((notice) => !otras.has(String(notice.notification_id))).forEach(enqueue);
  });

  onBeforeUnmount(() => {
    socket.off(ADUANA_NOTICE_EVENT, enqueue);
    socket.off(ADUANA_NOTICE_CLOSED_EVENT, closeForAll);
    pestanas.cerrar();
  });

  function take(settle: (noticeId: AduanaQuoteNotice["notification_id"]) => unknown): AduanaQuoteNotice | null {
    const [notice] = queue.value;
    if (!notice || Date.now() - shownAt < DISMISS_GUARD_MS) return null;
    handled.add(String(notice.notification_id));
    queue.value = queue.value.slice(1);
    shownAt = Date.now();
    pestanas.atendido(notice.notification_id);
    void settle(notice.notification_id);
    return notice;
  }

  /** "Ver cotización": the notice is attended, for the whole team when it was shared. */
  const open = () => take(markAduanaQuoteNoticeSeen);
  /** "Cancelar": a shared notice stays for the rest of the team; a personal one is attended. */
  const dismiss = () =>
    take(queue.value[0]?.kind === "from_pricing" ? dismissAduanaQuoteNotice : markAduanaQuoteNoticeSeen);

  return { current: computed(() => queue.value[0] ?? null), open, dismiss };
}
