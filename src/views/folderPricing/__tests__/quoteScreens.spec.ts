import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { flushPromises, shallowMount } from "@vue/test-utils";
import type { Component } from "vue";
import { createPinia, setActivePinia } from "pinia";
import Swal from "sweetalert2";
import EditarPricing from "@/views/folderPricing/EditarPricing.vue";
import VerPricing from "@/views/folderPricing/VerPricing.vue";
import QuoteConsolidationControl from "@/components/quoteConsolidation/QuoteConsolidationControl.vue";
import NotasComponent from "@/components/folderPricing/VerComponent/NotasComponent.vue";
import { useAppStore } from "@/stores/app";
import { usePricingStore } from "@/stores/pricing";
import { URL_MAIN, accepted, httpMock, rejected } from "@/stores/__tests__/catalogHttp";
import { askAdminCredentials } from "@/utils/adminCredentials";
import { QUOTE_NOT_FOUND_MESSAGE } from "@/utils/quoteScreen";

const push = vi.hoisted(() => vi.fn());
vi.mock("vue-router", () => ({ useRoute: () => ({ params: { id: "77" }, name: "verQuote" }), useRouter: () => ({ push }) }));
vi.mock("@/router", () => ({ default: { push, currentRoute: { value: { params: {} } } } }));
vi.mock("@/api/http", () => ({ default: Object.assign(vi.fn(), { post: vi.fn(), get: vi.fn() }) }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn(), showLoading: vi.fn(), close: vi.fn() } }));
vi.mock("@/utils/adminCredentials", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/utils/adminCredentials")>()),
  askAdminCredentials: vi.fn(),
}));

const QUOTE = {
  id: 77,
  quote: "14779-P",
  statusmain: 1,
  aprobadoflag: false,
  idtipocarga: 3,
  containers: [],
  cliente: [{ id: 4159 }],
  servicios: [],
  opcioncostos: [{ id: 1, nro_propuesta: 1, date_end: "2026-12-01", tiempo_transito: 30, listcostos: [], listimpuestos: [], listnotasquote: [], selected: true }],
};

const answerWith = (answers: Record<string, unknown>) =>
  httpMock.mockImplementation(async (config) => {
    const path = config.url.slice(URL_MAIN.length).split("?")[0]!;
    const answer = answers[path] ?? accepted([]);
    if (answer instanceof Error) throw answer;
    return { data: answer };
  });
const requestsTo = (path: string) => httpMock.mock.calls.filter(([config]) => config.url.slice(URL_MAIN.length).split("?")[0] === path);

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  sessionStorage.setItem("dataUser", JSON.stringify([{ id: 4, id_branch: 1, id_pais: 1 }]));
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: true } as never);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

async function openScreen(
  screen: Component,
  prepare: (pricing: ReturnType<typeof usePricingStore>) => void = () => {},
  renderStubDefaultSlot = false,
) {
  const pinia = createPinia();
  setActivePinia(pinia);
  const pricing = usePricingStore();
  vi.spyOn(pricing, "generaInstructivo").mockResolvedValue(undefined as never);
  prepare(pricing);
  const errors: unknown[] = [];
  const wrapper = shallowMount(screen, {
    global: { plugins: [pinia], renderStubDefaultSlot, config: { errorHandler: (error) => errors.push(error) } },
  });
  await flushPromises();
  return { wrapper, pricing, app: useAppStore(), errors };
}

describe.each([
  ["Ver", VerPricing],
  ["Editar", EditarPricing],
])("%s of a quote that is not found", (_name, screen) => {
  test("stops loading and offers the way back to the list", async () => {
    answerWith({ getQuoteId: rejected() });

    const { app } = await openScreen(screen);

    expect(app.spiner).toBe(false);
    expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ text: QUOTE_NOT_FOUND_MESSAGE, confirmButtonText: "Volver al listado" }));
    expect(push).toHaveBeenCalledWith({ name: "lstQuote" });
    expect(requestsTo("getMarketingList")).toHaveLength(0);
  });
});

describe("Ver", () => {
  test.each([
    ["unifying", { pricing_quote_id: 77, pricing_code: "14779", aduana_quote_id: "40", aduana_code: "45-A", sent: false, block: null }],
    ["undoing the unification", null],
  ])("%s reloads the quote and then its comparison and its summary to send, which are built from its costs", async (_case, pair) => {
    answerWith({ getQuoteId: accepted([QUOTE]) });
    const { pricing, wrapper } = await openScreen(VerPricing, () => {}, true);
    const reload = vi.spyOn(pricing, "getQuote");
    const summary = vi.spyOn(pricing, "generaInstructivoparaguardata").mockResolvedValue();
    const comparison = pricing.actualizarComparativa;

    wrapper.findComponent(QuoteConsolidationControl).vm.$emit("changed", pair);
    await flushPromises();

    expect(reload).toHaveBeenCalledWith({ id: "77" });
    expect(summary.mock.invocationCallOrder[0]).toBeGreaterThan(reload.mock.invocationCallOrder[0]!);
    expect(pricing.actualizarComparativa).toBe(!comparison);
  });

  test("keeps loading the rest of the quote when one of its lists fails and warns once", async () => {
    answerWith({ getQuoteId: accepted([QUOTE]) });

    const { pricing } = await openScreen(VerPricing, (store) => {
      vi.spyOn(store, "getModality").mockRejectedValue(new Error("Network Error"));
    });

    expect(pricing.step2).toBe(true);
    const warnings = vi.mocked(Swal.fire).mock.calls.filter(([options]) => (options as { icon?: string }).icon === "warning");
    expect(warnings).toHaveLength(1);
  });

  test("opening a pending quote with a chosen option saves its final amounts so House can offer it", async () => {
    answerWith({ getQuoteId: accepted([QUOTE]) });

    const { pricing } = await openScreen(VerPricing, (store) => {
      vi.spyOn(store, "GuardaCostosFinalesQuote").mockResolvedValue(undefined);
    });

    expect(pricing.GuardaCostosFinalesQuote).toHaveBeenCalledTimes(1);
  });

  test.each([
    ["an approved quote", { ...QUOTE, aprobadoflag: true }],
    ["a quote without a chosen option", { ...QUOTE, opcioncostos: [{ ...QUOTE.opcioncostos[0], selected: false }] }],
  ])("opening %s saves no final amounts", async (_case, quote) => {
    answerWith({ getQuoteId: accepted([quote]) });

    const { pricing } = await openScreen(VerPricing, (store) => {
      vi.spyOn(store, "GuardaCostosFinalesQuote").mockResolvedValue(undefined);
    });

    expect(pricing.GuardaCostosFinalesQuote).not.toHaveBeenCalled();
  });

  test("starts on the first option even if another quote was left on a later one", async () => {
    answerWith({ getQuoteId: accepted([QUOTE]) });

    const { pricing } = await openScreen(VerPricing, (store) => {
      store.page = 3;
    });

    expect(pricing.page).toBe(1);
  });

  test("the notes of a quote render even when the page points past its options", async () => {
    const { errors } = await openScreen(NotasComponent, (store) => {
      store.page = 3;
      store.opcionCostos = [{ nro_propuesta: 1, date_end: "", tiempo_transito: 30, listCostos: [], listImpuestos: [], listNotasQuote: [], selected: true }];
    }, true);

    expect(errors).toEqual([]);
  });
});

describe("Ver instructions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    answerWith({ getQuoteId: accepted([QUOTE]) });
  });
  afterEach(() => vi.useRealTimers());

  test("are built a second after the quote loads", async () => {
    const { pricing } = await openScreen(VerPricing);

    await vi.advanceTimersByTimeAsync(1000);

    expect(pricing.generaInstructivo).toHaveBeenCalledTimes(1);
  });

  test("are not built once the user has left the quote, so they cannot break the next screen", async () => {
    const { pricing, wrapper } = await openScreen(VerPricing);

    wrapper.unmount();
    await vi.advanceTimersByTimeAsync(1000);

    expect(pricing.generaInstructivo).not.toHaveBeenCalled();
  });

  test("are not built when the user leaves while the quote is still loading", async () => {
    let finishLoading = () => {};
    const { pricing, wrapper } = await openScreen(VerPricing, (store) => {
      vi.spyOn(store, "getTipoCostos").mockReturnValue(new Promise((resolve) => (finishLoading = () => resolve(undefined as never))) as never);
    });

    wrapper.unmount();
    finishLoading();
    await flushPromises();
    await vi.advanceTimersByTimeAsync(1000);

    expect(pricing.generaInstructivo).not.toHaveBeenCalled();
  });
});

describe("Editar", () => {
  const admin = { usuario: "jefa@empresa.com", clave: "Clave-1" };

  test("opens an approved quote once an administrator authorizes it, and keeps who did for the save", async () => {
    answerWith({ getQuoteId: accepted([{ ...QUOTE, aprobadoflag: true }]) });
    vi.mocked(askAdminCredentials).mockResolvedValue(admin);

    const { pricing, wrapper } = await openScreen(EditarPricing);

    expect(pricing.approvedEditAdmin).toEqual(admin);
    expect(requestsTo("getMarketingList")).toHaveLength(1);
    expect(push).not.toHaveBeenCalled();
    wrapper.unmount();
    expect(pricing.approvedEditAdmin).toBeNull();
  });

  test("goes back to the list when nobody authorizes editing an approved quote", async () => {
    answerWith({ getQuoteId: accepted([{ ...QUOTE, aprobadoflag: true }]) });
    vi.mocked(askAdminCredentials).mockResolvedValue(undefined);

    const { app, pricing } = await openScreen(EditarPricing);

    expect(app.spiner).toBe(false);
    expect(push).toHaveBeenCalledWith({ name: "lstQuote" });
    expect(pricing.approvedEditAdmin).toBeNull();
    expect(requestsTo("getMarketingList")).toHaveLength(0);
  });

  test("opens a quote that is not approved without asking for an administrator", async () => {
    answerWith({ getQuoteId: accepted([QUOTE]) });

    const { wrapper } = await openScreen(EditarPricing);

    expect(askAdminCredentials).not.toHaveBeenCalled();
    expect(requestsTo("getMarketingList")).toHaveLength(1);
    wrapper.unmount();
  });
});

describe("Editar", () => {
  test("asks once for the company's default services and costs", async () => {
    answerWith({ getQuoteId: accepted([QUOTE]) });

    const { wrapper } = await openScreen(EditarPricing);

    expect(requestsTo("obtener_servicio_pricing")).toHaveLength(1);
    expect(requestsTo("obtener_costos_pricing")).toHaveLength(1);
    wrapper.unmount();
  });
});
