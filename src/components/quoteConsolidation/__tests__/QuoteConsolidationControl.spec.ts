import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, shallowMount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import Swal from "sweetalert2";
import QuoteConsolidationControl from "@/components/quoteConsolidation/QuoteConsolidationControl.vue";
import { consolidateQuotes, getQuotePair, listConsolidationCandidates } from "@/components/quoteConsolidation/quoteConsolidationApi";

vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));
vi.mock("@/composables/usePermissions", () => ({ usePermissions: () => ({ can: () => true, canOpen: () => true }) }));
vi.mock("@/components/quoteConsolidation/quoteConsolidationApi", async (original) => ({
  ...(await original<object>()),
  getQuotePair: vi.fn(),
  listConsolidationCandidates: vi.fn(),
  consolidateQuotes: vi.fn(),
}));

interface ControlState {
  chosenId: string | null;
  consolidateChosen(): Promise<void>;
}

const answered = (data: unknown[]) => ({ estadoflag: true, mensaje: "", tipomensaje: "", data });
const candidate = (fields: Record<string, unknown>) => ({
  id: "40", code: "12-A", created_on: "21/12/2026", status: "COTIZADO", is_complete: false, aduana_ready: false, aduana_has_subtype: false, ...fields,
});

async function mountControl(side: "pricing" | "aduana", candidates: unknown[]) {
  vi.mocked(getQuotePair).mockResolvedValue({ estadoflag: false, mensaje: "No se encontraron registros", tipomensaje: "TMSGINF", data: [] } as never);
  vi.mocked(listConsolidationCandidates).mockResolvedValue(answered(candidates) as never);
  const wrapper = shallowMount(QuoteConsolidationControl, { props: { side, quoteId: side === "pricing" ? "77" : "40", sent: false, canChange: true } });
  await flushPromises();
  return { control: wrapper.vm as unknown as ControlState };
}

const noticeSteps = () => {
  const { html } = vi.mocked(Swal.fire).mock.calls.at(-1)![0] as unknown as { html: HTMLElement };
  return [...html.querySelectorAll("li")].map((step) => step.textContent);
};

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: true } as never);
});

test("Pricing is not unified with an Aduanas quote that is not ready: the notice names that quote and its missing steps", async () => {
  const { control } = await mountControl("pricing", [candidate({})]);
  control.chosenId = "40";

  await control.consolidateChosen();

  expect(consolidateQuotes).not.toHaveBeenCalled();
  expect(noticeSteps()).toHaveLength(3);
  expect(noticeSteps()[0]).toContain("12-A");
});

test("back from completing that quote in another tab, the list says it is ready without reloading the page", async () => {
  const { control } = await mountControl("pricing", [candidate({})]);
  control.chosenId = "40";
  await control.consolidateChosen();
  vi.mocked(listConsolidationCandidates).mockResolvedValue(answered([candidate({ is_complete: true, aduana_ready: true })]) as never);

  window.dispatchEvent(new Event("focus"));
  await flushPromises();
  vi.mocked(consolidateQuotes).mockResolvedValue(answered([]) as never);
  control.chosenId = "40";
  await control.consolidateChosen();

  expect(consolidateQuotes).toHaveBeenCalledWith("77", "40");
});

test("an Aduanas quote that is not ready is not unified from Aduanas either, without sending the person to another quote", async () => {
  const { control } = await mountControl("aduana", [candidate({ id: "77", code: "14962", is_complete: null })]);
  control.chosenId = "77";

  await control.consolidateChosen();

  expect(consolidateQuotes).not.toHaveBeenCalled();
  expect(noticeSteps()).toHaveLength(2);
  expect(noticeSteps().join()).not.toContain("14962");
});

test("a draft that already has its subtype is not told to add it again", async () => {
  const { control } = await mountControl("pricing", [candidate({}), candidate({ id: "41", aduana_has_subtype: true })]);

  control.chosenId = "40";
  await control.consolidateChosen();
  const withoutSubtype = noticeSteps().join();
  control.chosenId = "41";
  await control.consolidateChosen();

  expect(withoutSubtype).toMatch(/subtipo de aduana/i);
  expect(noticeSteps().join()).not.toMatch(/subtipo/i);
});

test("a ready Aduanas quote is unified", async () => {
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: false } as never);
  vi.mocked(consolidateQuotes).mockResolvedValue(answered([]) as never);
  const { control } = await mountControl("pricing", [candidate({ is_complete: true, aduana_ready: true })]);
  control.chosenId = "40";

  await control.consolidateChosen();

  expect(consolidateQuotes).toHaveBeenCalledWith("77", "40");
});
