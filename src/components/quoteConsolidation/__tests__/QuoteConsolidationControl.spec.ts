import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, shallowMount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import Swal from "sweetalert2";
import QuoteConsolidationControl from "@/components/quoteConsolidation/QuoteConsolidationControl.vue";
import { consolidateQuotes, getQuotePair, listConsolidationCandidates } from "@/components/quoteConsolidation/quoteConsolidationApi";

const resolve = vi.hoisted(() => vi.fn((to: { params: { quoteId: string } }) => ({ href: `/home/aduana/cotizaciones/${to.params.quoteId}` })));

vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));
vi.mock("vue-router", async (original) => ({ ...(await original<object>()), useRouter: () => ({ resolve }) }));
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
  id: "40", code: "12-A", created_on: "21/12/2026", status: "COTIZADO", is_complete: false, aduana_ready: false, ...fields,
});

async function mountControl(side: "pricing" | "aduana", candidates: unknown[]) {
  vi.mocked(getQuotePair).mockResolvedValue({ estadoflag: false, mensaje: "No se encontraron registros", tipomensaje: "TMSGINF", data: [] } as never);
  vi.mocked(listConsolidationCandidates).mockResolvedValue(answered(candidates) as never);
  const wrapper = shallowMount(QuoteConsolidationControl, { props: { side, quoteId: side === "pricing" ? "77" : "40", sent: false, canChange: true } });
  await flushPromises();
  return wrapper.vm as unknown as ControlState;
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  vi.stubGlobal("open", vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

test("Pricing is not unified with an Aduanas quote that is not ready: it says why and offers to open that quote in a new tab", async () => {
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: true } as never);
  const control = await mountControl("pricing", [candidate({})]);
  control.chosenId = "40";

  await control.consolidateChosen();

  expect(consolidateQuotes).not.toHaveBeenCalled();
  expect(Swal.fire).toHaveBeenCalledWith(
    expect.objectContaining({ title: "La cotización de Aduanas 12-A aún no tiene costos", confirmButtonText: "Ver cotización de Aduanas" }),
  );
  expect(resolve).toHaveBeenCalledWith({ name: "aduanaQuoteView", params: { quoteId: "40" } });
  expect(window.open).toHaveBeenCalledWith("/home/aduana/cotizaciones/40", "_blank", "noopener");
});

test("closing the notice opens nothing", async () => {
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: false } as never);
  const control = await mountControl("pricing", [candidate({})]);
  control.chosenId = "40";

  await control.consolidateChosen();

  expect(window.open).not.toHaveBeenCalled();
});

test("an Aduanas quote that is not ready is not unified from Aduanas either, and the notice only explains", async () => {
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: true } as never);
  const control = await mountControl("aduana", [candidate({ id: "77", code: "14962", is_complete: null })]);
  control.chosenId = "77";

  await control.consolidateChosen();

  expect(consolidateQuotes).not.toHaveBeenCalled();
  expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ title: "Esta cotización de Aduanas aún no tiene costos", showCancelButton: false }));
  expect(window.open).not.toHaveBeenCalled();
});

test("a ready Aduanas quote is unified", async () => {
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: false } as never);
  vi.mocked(consolidateQuotes).mockResolvedValue(answered([]) as never);
  const control = await mountControl("pricing", [candidate({ is_complete: true, aduana_ready: true })]);
  control.chosenId = "40";

  await control.consolidateChosen();

  expect(consolidateQuotes).toHaveBeenCalledWith("77", "40");
});
