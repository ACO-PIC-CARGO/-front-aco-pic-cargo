import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { defineComponent } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import { ADUANA_NOTICE_EVENT, DISMISS_GUARD_MS, useAduanaQuoteNoticeInbox } from "../useAduanaQuoteNoticeInbox";
import { listPendingAduanaQuoteNotices, markAduanaQuoteNoticeSeen, type AduanaQuoteNotice } from "../aduanaQuoteFlowApi";

vi.mock("../aduanaQuoteFlowApi", () => ({ listPendingAduanaQuoteNotices: vi.fn(), markAduanaQuoteNoticeSeen: vi.fn() }));
vi.mock("@/utils/sesion", async (original) => ({ ...(await original<object>()), sessionBranchId: () => 1 }));

const notice = (id: number, fields: Partial<AduanaQuoteNotice> = {}): AduanaQuoteNotice => ({
  notification_id: id, kind: "pricing_request", branch_id: 1, quote_id: id, quote_code: `${id}-A`, client_name: "CLIENTE",
  created_by_name: "VENTAS", pricing_notes: null, created_at: "04/12/2026 10:00", client_phone: null, transport_name: null,
  shipment_name: null, shipment_subtype: null, containers: [], origin: null, destination: null, goods_value: null, weight: null,
  volume: null, priority_name: null, priority_color: null, return_reason: null, last_message_direction: null, ...fields,
});
const answer = (data: unknown[]) => ({ estadoflag: true, mensaje: "", tipomensaje: "", data });

function mountInbox() {
  const listeners = new Map<string, (n: AduanaQuoteNotice) => void>();
  const socket = { on: vi.fn((event: string, fn: (n: AduanaQuoteNotice) => void) => listeners.set(event, fn)), off: vi.fn() };
  let inbox!: ReturnType<typeof useAduanaQuoteNoticeInbox>;
  const wrapper = mount(defineComponent({ setup() { inbox = useAduanaQuoteNoticeInbox(socket); return () => null; } }));
  return { inbox, push: (n: AduanaQuoteNotice) => listeners.get(ADUANA_NOTICE_EVENT)!(n), socket, wrapper };
}

const ready = () => vi.advanceTimersByTime(DISMISS_GUARD_MS);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.mocked(listPendingAduanaQuoteNotices).mockReset().mockResolvedValue(answer([]) as never);
  vi.mocked(markAduanaQuoteNoticeSeen).mockReset().mockResolvedValue(answer([]) as never);
});
afterEach(() => vi.useRealTimers());

test("pending and live notices queue once and show one at a time", async () => {
  vi.mocked(listPendingAduanaQuoteNotices).mockResolvedValue(answer([notice(1)]) as never);
  const { inbox, push } = mountInbox();
  await flushPromises();
  push(notice(2));
  push(notice(1));

  ready();
  expect(inbox.dismiss()?.quote_id).toBe(1);
  ready();
  expect(inbox.dismiss()?.quote_id).toBe(2);
  expect(inbox.current.value).toBeNull();
});

test("a notice of another branch is not shown", async () => {
  const { inbox, push } = mountInbox();
  await flushPromises();

  push(notice(3, { branch_id: 2 }));

  expect(inbox.current.value).toBeNull();
});

test("a quick second click does not dismiss the next notice unseen", async () => {
  vi.mocked(listPendingAduanaQuoteNotices).mockResolvedValue(answer([notice(1), notice(2)]) as never);
  const { inbox } = mountInbox();
  await flushPromises();
  ready();

  expect(inbox.dismiss()?.quote_id).toBe(1);
  expect(inbox.dismiss()).toBeNull();
  expect(inbox.current.value?.quote_id).toBe(2);
});

test("a dismissed notice is marked seen and never comes back", async () => {
  vi.mocked(listPendingAduanaQuoteNotices).mockResolvedValue(answer([notice(1)]) as never);
  const { inbox, push } = mountInbox();
  await flushPromises();
  ready();

  inbox.dismiss();
  push(notice(1));

  expect(markAduanaQuoteNoticeSeen).toHaveBeenCalledWith(1);
  expect(inbox.current.value).toBeNull();
});

test("leaving the screen stops listening", () => {
  const { socket, wrapper } = mountInbox();

  wrapper.unmount();

  expect(socket.off).toHaveBeenCalledWith(ADUANA_NOTICE_EVENT, expect.any(Function));
});
