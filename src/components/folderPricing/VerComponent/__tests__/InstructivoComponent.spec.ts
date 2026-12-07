import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, shallowMount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import Swal from "sweetalert2";
import http from "@/api/http";
import InstructivoComponent from "@/components/folderPricing/VerComponent/InstructivoComponent.vue";
import { usePricingStore } from "@/stores/pricing";
import type { AprobacionCotizacion, ExpedienteMaster, OpcionCosto } from "@/types/cotizacion";

vi.mock("vue-router", () => ({ useRoute: () => ({ params: { id: "77" } }), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/router", () => ({ default: { push: vi.fn(() => Promise.resolve()), currentRoute: { value: { params: {} } } } }));
vi.mock("@/api/http", () => ({ default: Object.assign(vi.fn(), { post: vi.fn(), get: vi.fn() }) }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn(), showLoading: vi.fn(), close: vi.fn() } }));
vi.mock("@/utils/expedienteChoice", async (original) => ({
  ...(await original<object>()),
  askExpedienteKind: vi.fn(async () => "new"),
  askMasterAvailabilityDate: vi.fn(async () => "2027-01-20"),
}));

interface InstructivoState {
  nro_propuesta: number;
  id_exp: number;
  id_house: number | string;
  textValidacionPago: string;
  activarBtnContinuar: boolean;
  validarExistePagosHouse(): Promise<void>;
  seleccionQuoteAprobar: boolean;
  continuarAprobarHouses(): Promise<void>;
  chooseExpediente(): Promise<void>;
  continuarAprobar(): Promise<void>;
  onMasterSelected(master: ExpedienteMaster): void;
  approveQuote(details: AprobacionCotizacion): Promise<void>;
  imprimir(): Promise<void>;
  abrirSeleccionDeQuoteAAprobar(): Promise<unknown>;
  abrirModalAprobar(): Promise<unknown>;
}

const option = (nro_propuesta: number, selected: boolean): OpcionCosto => ({
  nro_propuesta,
  date_end: "2026-12-01",
  tiempo_transito: 30,
  listCostos: [],
  listImpuestos: [],
  listNotasQuote: [],
  selected,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: false } as never);
  sessionStorage.setItem("dataUser", JSON.stringify([{ id: 176, id_branch: 1 }]));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function mountInstructivo() {
  const pinia = createPinia();
  setActivePinia(pinia);
  const pricing = usePricingStore();
  vi.spyOn(pricing, "generaInstructivoparaguardata").mockResolvedValue(undefined);
  const wrapper = shallowMount(InstructivoComponent, { global: { plugins: [pinia] } });
  await flushPromises();
  return { pricing, screen: wrapper.vm as unknown as InstructivoState };
}

test("a failed approval is retried with a new key and the approved quote's final amounts are not saved again", async () => {
  const { pricing, screen } = await mountInstructivo();
  pricing.listIngresosInstructivoAprobar = [
    { nro_propuesta: 1, dataIngresos: [{ descripcion: "TOTAL", igv: 18, valor: 118 }], dataCostos: [], dataVentas: [], totalIngresos: 0, totalCostos: 0 },
  ];
  screen.nro_propuesta = 1;
  screen.id_exp = 5;
  screen.seleccionQuoteAprobar = true;
  const approve = vi.spyOn(pricing, "aprobarCotizacion").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const saveFinalAmounts = vi.spyOn(pricing, "GuardaCostosFinalesQuote").mockResolvedValue(undefined);

  await screen.continuarAprobarHouses();
  await screen.continuarAprobarHouses();

  const [firstKey, retryKey] = approve.mock.calls.map(([data]) => (data as AprobacionCotizacion).IdempotencyKey);
  expect(firstKey).toBeTruthy();
  expect(retryKey).toBeTruthy();
  expect(retryKey).not.toBe(firstKey);
  expect(saveFinalAmounts).not.toHaveBeenCalled();
});

test.each([0, ""])("creating a new house (%o) needs no payment check, shows no error and lets the user continue", async (noHouse) => {
  vi.mocked(http).mockResolvedValue({ data: { estadoflag: false, mensaje: "No encontramos ese expediente.", data: [] } } as never);
  const { screen } = await mountInstructivo();
  screen.id_house = noHouse;

  await screen.validarExistePagosHouse();

  const checks = vi.mocked(http).mock.calls.filter(([config]) => (config as unknown as { url: string }).url.endsWith("validar_existe_pago_house"));
  expect(checks).toHaveLength(0);
  expect(screen.textValidacionPago).toBe("");
  expect(screen.activarBtnContinuar).toBe(false);
});

test("printing the instructivo prints each chosen option", async () => {
  const { pricing, screen } = await mountInstructivo();
  pricing.opcionCostos = [option(1, false), option(2, true), option(3, true)];
  const print = vi.spyOn(pricing, "imprimirInstructivoQuote").mockResolvedValue(undefined);

  await screen.imprimir();

  expect(print.mock.calls.map(([data]) => data.nro_propuesta)).toEqual([2, 3]);
});

const SEND_STOP = "La cotización de Aduanas 45-A está en borrador. Pide a Aduanas que la complete o deshaz la consolidación para enviar.";
const pairStoppedBy = (send_stop: string | null) => ({
  pricing_quote_id: 77, pricing_code: "14779", aduana_quote_id: "40", aduana_code: "45-A", sent: false, send_stop, block: null,
});

test("a consolidated quote whose Aduanas quote is not ready says why and does not open the send", async () => {
  const { pricing, screen } = await mountInstructivo();
  pricing.opcionCostos = [option(1, true)];
  vi.spyOn(pricing, "loadQuotePair").mockImplementation(async () => {
    pricing.quotePair = pairStoppedBy(SEND_STOP);
    return true;
  });

  await screen.abrirSeleccionDeQuoteAAprobar();

  expect(Swal.fire).toHaveBeenCalledWith({ icon: "warning", title: "Advertencia", text: SEND_STOP });
  expect(screen.seleccionQuoteAprobar).toBe(false);
});

test("the Aduanas quote is read again when the option is confirmed, before the lists to send are built", async () => {
  const { pricing, screen } = await mountInstructivo();
  pricing.opcionCostos = [option(1, true)];
  vi.spyOn(pricing, "loadQuotePair").mockImplementation(async () => {
    pricing.quotePair = pairStoppedBy(SEND_STOP);
    return true;
  });

  await screen.abrirModalAprobar();

  expect(Swal.fire).toHaveBeenCalledWith({ icon: "warning", title: "Advertencia", text: SEND_STOP });
  expect(pricing.generaInstructivoparaguardata).not.toHaveBeenCalled();
});

test("a consolidated quote whose Aduanas quote is ready builds its lists after reading the pair", async () => {
  const { pricing, screen } = await mountInstructivo();
  const order: string[] = [];
  vi.spyOn(pricing, "loadQuotePair").mockImplementation(async () => {
    order.push("pair");
    pricing.quotePair = pairStoppedBy(null);
    return true;
  });
  vi.mocked(pricing.generaInstructivoparaguardata).mockImplementation(async () => {
    order.push("lists");
  });

  await screen.abrirModalAprobar();

  expect(order).toEqual(["pair", "lists"]);
});

test("a pair that cannot be read stops the send instead of sending the quote as a lone one", async () => {
  const { pricing, screen } = await mountInstructivo();
  pricing.opcionCostos = [option(1, true)];
  vi.spyOn(pricing, "loadQuotePair").mockResolvedValue(false);

  await screen.abrirSeleccionDeQuoteAAprobar();

  expect(Swal.fire).toHaveBeenCalledWith({
    icon: "warning",
    title: "Advertencia",
    text: "No pudimos comprobar si esta cotización está consolidada con una de Aduanas. Revisa tu conexión e inténtalo de nuevo.",
  });
  expect(screen.seleccionQuoteAprobar).toBe(false);
});

test.each<[string, (screen: InstructivoState) => Promise<unknown>]>([
  ["an existing expediente", (screen) => screen.continuarAprobarHouses()],
  ["a new expediente", (screen) => screen.chooseExpediente()],
])("the pair is read again right before %s is approved, and a stop cancels the approval", async (_case, approve) => {
  const { pricing, screen } = await mountInstructivo();
  pricing.listIngresosInstructivoAprobar = [
    { nro_propuesta: 1, dataIngresos: [{ descripcion: "TOTAL", igv: 18, valor: 118 }], dataCostos: [], dataVentas: [], totalIngresos: 0, totalCostos: 0 },
  ];
  screen.nro_propuesta = 1;
  screen.id_exp = 5;
  vi.spyOn(pricing, "loadQuotePair").mockImplementation(async () => {
    pricing.quotePair = pairStoppedBy(SEND_STOP);
    return true;
  });
  const sent = vi.spyOn(pricing, "aprobarCotizacion").mockResolvedValue(true);

  await approve(screen);

  expect(Swal.fire).toHaveBeenCalledWith({ icon: "warning", title: "Advertencia", text: SEND_STOP });
  expect(sent).not.toHaveBeenCalled();
});
