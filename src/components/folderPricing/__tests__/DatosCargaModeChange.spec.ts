import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, shallowMount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import Swal from "sweetalert2";
import axios from "@/api/http";
import DatosCargaComponent from "@/components/folderPricing/DatosCargaComponent.vue";
import { usePricingStore } from "@/stores/pricing";
import { useMasterusuariosStore } from "@/stores/masterusuarios";

const push = vi.hoisted(() => vi.fn());
vi.mock("vue-router", () => ({ useRouter: () => ({ push }), useRoute: () => ({ params: {} }) }));
vi.mock("@/router", () => ({ default: { push, currentRoute: { value: { params: {} } } } }));
vi.mock("@/api/http", () => ({ default: Object.assign(vi.fn().mockResolvedValue({ data: { estadoflag: false, data: [] } }), { post: vi.fn() }) }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));

// The mode now comes from the "Sub Tipo de Embarque" combo: Datos Principales asks, Datos de Carga confirms.
const PREVIOUS_SUBTYPE = 2;

const modalTitles = () => vi.mocked(Swal.fire).mock.calls.map(([options]) => String((options as { title?: string }).title ?? ""));

async function openNewQuote({ grupal = false } = {}) {
  const pinia = createPinia();
  setActivePinia(pinia);
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 1 }]));
  const pricing = usePricingStore();
  pricing.datosPrincipales = { ...pricing.datosPrincipales, id: "", esindividualflag: !grupal, esgrupalflag: grupal };
  useMasterusuariosStore().lstPercepcionAduana = [
    { id: 1, codigo: "01", codigo01: "10" },
    { id: 2, codigo: "02", codigo01: "3.5" },
  ] as never;
  const wrapper = shallowMount(DatosCargaComponent, { global: { plugins: [pinia] } });
  await flushPromises();
  vi.mocked(Swal.fire).mockClear();
  const switchTo = (mode: "Grupal" | "Individual") => {
    pricing.solicitudSubTipo = { grupal: mode === "Grupal", anterior: PREVIOUS_SUBTYPE };
  };
  return { pricing, switchTo, wrapper };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: true } as never);
});

test("a new quote asks before switching to Grupal and switches when confirmed", async () => {
  const { pricing, switchTo } = await openNewQuote();

  switchTo("Grupal");
  await flushPromises();

  expect(modalTitles()).toEqual([expect.stringContaining("¿Cambiar a modalidad grupal?")]);
  expect(pricing.datosPrincipales).toMatchObject({ esgrupalflag: true, esindividualflag: false });
});

test("a new quote asks before switching to Individual", async () => {
  const { switchTo } = await openNewQuote({ grupal: true });

  switchTo("Individual");
  await flushPromises();

  expect(modalTitles()).toEqual([expect.stringContaining("¿Cambiar a modalidad individual?")]);
});

test("cancelling the question keeps a new quote in its mode and puts its subtype back", async () => {
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: false } as never);
  const { pricing, switchTo } = await openNewQuote();

  switchTo("Grupal");
  await flushPromises();

  expect(pricing.datosPrincipales).toMatchObject({ esgrupalflag: false, esindividualflag: true, id_shipment_subtype: PREVIOUS_SUBTYPE });
});

// Los shippers se eligen en el instructivo: Datos de la carga ya no pide proveedor.
test("a new quote no longer asks for the SHIPPER provider", async () => {
  await openNewQuote();

  const providerRequest = vi.mocked(axios).mock.calls
    .map(([config]) => config as { url?: string })
    .find(({ url }) => url?.includes("cargar_proveedor_x_rol"));

  expect(providerRequest).toBeUndefined();
});

test.each([
  ["Grupal", false],
  ["Individual", true],
])("confirming the switch to %s asks the costs tab to recalculate its totals", async (mode, startsGrupal) => {
  vi.useFakeTimers();
  try {
    const { pricing, switchTo } = await openNewQuote({ grupal: startsGrupal });
    const before = pricing.actualizarCostosFlag;

    switchTo(mode as "Grupal" | "Individual");
    await vi.advanceTimersByTimeAsync(1000);

    expect(pricing.actualizarCostosFlag).toBe(!before);
  } finally {
    vi.useRealTimers();
  }
});

const LCL = { id: 3, code: "LCL", id_transport: 1 };
const SHANGDONG = { id: 25453, id_port: 25453, name: "SHANGDONG", puerto: "SHANGDONG" };
const NINGBO = { id: 343, id_port: 343, name: "CHINA-NINGBO", puerto: "NINGBO" };
const CALLAO = { id: 207, id_port: 207, name: "CALLAO", puerto: "CALLAO", id_pais: 1 };

async function openLclQuoteFrom(origin: typeof SHANGDONG, { ningboInCatalog = true, freight = {} as object } = {}) {
  const opened = await openNewQuote();
  const { pricing } = opened;
  pricing.listShipment = [LCL] as never;
  pricing.listPortBegin = [origin] as never;
  pricing.listPortEnd = [CALLAO] as never;
  pricing.opcionCostos = [{ nro_propuesta: 1, listCostos: [{ code_cost: 4 }], listNotasQuote: [], listImpuestos: [] }] as never;
  pricing.datosPrincipales = { ...pricing.datosPrincipales, idtipocarga: 3, idorigen: origin.id_port, iddestino: 207, volumen: 2, peso: 1000 };
  vi.mocked(axios).mockImplementation((async (config: { url?: string }) => {
    if (config.url?.endsWith("getPortBegin")) return { data: { estadoflag: true, data: ningboInCatalog ? [NINGBO] : [] } };
    if (config.url?.includes("calc/flete/obtener_flete")) return { data: { estadoflag: true, data: [freight] } };
    return { data: { estadoflag: false, data: [] } };
  }) as never);
  return opened;
}
const freightRequests = () =>
  vi.mocked(axios).mock.calls
    .map(([config]) => config as { url?: string; params?: { puerto_origen?: string } })
    .filter(({ url }) => url?.includes("calc/flete/obtener_flete"));
const modalHtml = () => vi.mocked(Swal.fire).mock.calls.map(([options]) => String((options as { html?: string }).html ?? ""));

test("switching to Grupal moves the origin port to NINGBO and asks the calculator for that route", async () => {
  const { pricing, switchTo } = await openLclQuoteFrom(SHANGDONG, { freight: { monto_flete_grupal: 140 } });

  switchTo("Grupal");
  await flushPromises();

  expect(pricing.datosPrincipales.idorigen).toBe(343);
  expect(freightRequests().at(-1)!.params!.puerto_origen).toBe("NINGBO");
  expect(modalHtml().some((html) => html.includes("se cambió a <b>NINGBO</b>"))).toBe(true);
});

test("switching to Grupal says when the calculator has no grupal freight, instead of leaving it at 0 silently", async () => {
  const { switchTo } = await openLclQuoteFrom(SHANGDONG, { freight: { monto_flete: 55, monto_flete_grupal: null } });

  switchTo("Grupal");
  await flushPromises();

  expect(modalHtml().some((html) => html.includes("No hay flete de la calculadora"))).toBe(true);
});

test("switching to Grupal says when NINGBO is not among the company origin ports and keeps the origin", async () => {
  const { pricing, switchTo } = await openLclQuoteFrom(SHANGDONG, { ningboInCatalog: false });

  switchTo("Grupal");
  await flushPromises();

  expect(pricing.datosPrincipales.idorigen).toBe(25453);
  expect(modalHtml().some((html) => html.includes("No encontramos el puerto <b>NINGBO</b>"))).toBe(true);
});

test("a quote that already leaves from NINGBO keeps it and shows no extra notice when there is grupal freight", async () => {
  const { pricing, switchTo } = await openLclQuoteFrom(NINGBO, { freight: { monto_flete_grupal: 140 } });

  switchTo("Grupal");
  await flushPromises();

  expect(pricing.datosPrincipales.idorigen).toBe(343);
  expect(modalTitles()).toEqual([expect.stringContaining("¿Cambiar a modalidad grupal?")]);
});
