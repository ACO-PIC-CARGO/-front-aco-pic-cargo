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
  reversar(): Promise<void>;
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

const READY_PAIR = {
  pricing_quote_id: 77,
  pricing_code: "14779",
  aduana_quote_id: "40",
  aduana_code: "45-A",
  sent: false,
  block: {
    option_number: 1,
    valid_until: "2026-12-31",
    sections: [{ name: "Agenciamiento", total: 300, lines: [{ concept: "Comisión", quantity: 1, unit_sale: 300, sale_total: 300, multiplier_code: "1" }] }],
    sale: 300,
    concept_taxes: 0,
    taxes: [{ name: "Ad Valorem", formula: "6% del CIF", amount: 110 }],
    goods_taxes: 110,
    total: 410,
  },
};

test("the send opens without asking who the quote is unified with", async () => {
  vi.mocked(http).mockResolvedValue({ data: { estadoflag: true, data: [] } } as never);
  const { pricing, screen } = await mountInstructivo();
  sessionStorage.setItem("ConfigEmpresa", JSON.stringify({ existemaster: true }));
  pricing.opcionCostos = [option(1, true)];
  vi.spyOn(pricing, "loadQuotePair").mockResolvedValue(false);

  await screen.abrirSeleccionDeQuoteAAprobar();

  expect(Swal.fire).not.toHaveBeenCalled();
  expect(screen.seleccionQuoteAprobar).toBe(true);
});

/** The sales sent to Operaciones for a quote with Pricing's own customs taxes: FOB 1000 and a 10% ad valorem. */
async function approvalSalesWith(pair: typeof READY_PAIR | null) {
  const { pricing, screen } = await mountInstructivo();
  pricing.listServices = [{ id: 5, service: "IMPUESTOS", codebegend: "DE", status: 1, code_service: 15, id_begend: 3, id_groupservices: 15 }];
  pricing.datosPrincipales = { id: 77, nombre: "CLIENTE", idsentido: 1, idtipocarga: 3, idincoterms: 9, containers: [], amount: 1000, volumen: 1, peso: 100 };
  pricing.opcionCostos = [
    {
      ...option(1, true),
      listImpuestos: [
        { id: 3, codigo: "03", codigo01: 0, descripcion: "SEGURO" },
        { id: 5, codigo: "05", codigo01: 10, descripcion: "AD VALOREM" },
      ],
    },
  ];
  pricing.quotePair = pair;
  vi.spyOn(pricing, "loadQuotePair").mockResolvedValue(true);
  pricing.listIngresosInstructivoAprobar = [
    { nro_propuesta: 1, dataIngresos: [{ descripcion: "TOTAL", igv: 18, valor: 118 }], dataCostos: [], dataVentas: [], totalIngresos: 0, totalCostos: 0 },
  ];
  screen.nro_propuesta = 1;
  screen.id_exp = 5;
  screen.seleccionQuoteAprobar = true;
  const approve = vi.spyOn(pricing, "aprobarCotizacion").mockResolvedValue(true);
  vi.spyOn(pricing, "GuardaCostosFinalesQuote").mockResolvedValue(undefined);

  await screen.continuarAprobarHouses();

  const sales = (approve.mock.calls[0]![0] as AprobacionCotizacion).listVentasInstructivo as { service: string; total: number }[];
  return sales.find((sale) => sale.service === "IMPUESTO DE LA ADUANA");
}

test("a quote unified with a ready Aduanas quote sends its own customs taxes, as a quote without a pair does", async () => {
  const lone = await approvalSalesWith(null);
  const unified = await approvalSalesWith(READY_PAIR);

  expect(lone?.total).toBeGreaterThan(0);
  expect(unified).toEqual(lone);
});

test("reversing a unified quote asks only about the Pricing quote", async () => {
  const { pricing, screen } = await mountInstructivo();
  pricing.quotePair = READY_PAIR;

  await screen.reversar();

  expect(vi.mocked(Swal.fire).mock.calls[0]![0]).toMatchObject({ title: "¿Desea reversar la aprobación?" });
  expect(JSON.stringify(vi.mocked(Swal.fire).mock.calls[0]![0])).not.toContain("Aduanas");
});
