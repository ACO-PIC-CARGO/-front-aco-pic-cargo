import { beforeEach, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { usePricingStore } from "@/stores/pricing";
import { accepted, rejected, respond } from "@/stores/__tests__/catalogHttp";
import { QUOTE_NOT_FOUND_MESSAGE } from "@/utils/quoteScreen";
import { PRICING_QUOTE_LOAD_FAILED, usePricingQuoteHold } from "../usePricingQuoteHold";

vi.mock("@/api/http", () => ({ default: Object.assign(vi.fn(), { post: vi.fn() }) }));
vi.mock("@/router", () => ({ default: { push: vi.fn(), currentRoute: { value: { params: {} } } } }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn(), showLoading: vi.fn(), close: vi.fn() } }));

const PRICING_ID = 77;

/** A Pricing import quote with its option 1 selected. */
const pricingQuote = (fields: Record<string, unknown> = {}) => ({
  id: PRICING_ID,
  quote: "14779",
  nombre: "CLIENTE ACME",
  statusmain: 1,
  aprobadoflag: false,
  url_folderonedrive: null,
  idsentido: 1,
  idtipocarga: 3,
  idincoterms: 9,
  idorigen: 10,
  iddestino: 20,
  containers: [],
  cliente: [{ id: 4159 }],
  servicios: [],
  opcioncostos: [{ id: 1, nro_propuesta: 1, selected: true, listcostos: [], listimpuestos: [], listnotasquote: [] }],
  ...fields,
});

const pricingAnswers = (overrides: Record<string, unknown> = {}) => ({
  getQuoteId: accepted([pricingQuote()]),
  quote_advalorem: accepted([]),
  get_texto_whatsapp: accepted([]),
  [`quote_consolidation/pricing/${PRICING_ID}`]: accepted([]),
  getShipment: accepted([{ id: 3, code: "LCL", embarque: "LCL", id_transport: 1 }]),
  getModality: accepted([{ id: 1, code: "I", name: "IMPORTACION" }]),
  getIncoterms: accepted([{ id: 9, name: "FOB" }]),
  "getBranch/1": accepted([{ business_name: "PIC", iso_pais: 9589 }]),
  obtener_impuestos_branch: accepted([{ impuesto: 18, nombre_impuesto: "IGV" }]),
  tipo_costo_x_embarque: accepted([{ codigo: "LO", name: "LOCALES" }]),
  getMultiplicador: accepted([{ id: 1, code: 1, valor: 1, name: "Por embarque" }]),
  getPortBegin: accepted([{ id_port: 10, name: "SHANGHAI" }]),
  getPortEnd: accepted([{ id_port: 20, name: "CALLAO" }]),
  ...overrides,
});

/** The Pricing store as the Aduanas screen leaves it after loading its instructivo. */
function storeHoldingTheAduanasQuote() {
  const pricing = usePricingStore();
  pricing.quoteKind = "ADUANA_QUOTE";
  pricing.id = 40;
  pricing.datosPrincipales = { id: 40, nombre: "ADUANAS DEMO" };
  return pricing;
}

const aduanasQuoteIsBack = (pricing: ReturnType<typeof usePricingStore>) =>
  expect([pricing.quoteKind, pricing.id, pricing.datosPrincipales.nombre]).toEqual(["ADUANA_QUOTE", 40, "ADUANAS DEMO"]);

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 1, nombrecompleto: "ANA", path: "" }]));
});

test("holding the Pricing quote loads it with the catalogs its preview reads", async () => {
  respond(pricingAnswers());
  const pricing = storeHoldingTheAduanasQuote();

  const problem = await usePricingQuoteHold().hold(PRICING_ID);

  expect(problem).toBeNull();
  expect([pricing.quoteKind, pricing.id, pricing.nro_quote]).toEqual(["PRICING", PRICING_ID, "14779"]);
  expect([pricing.listPortBegin[0]?.name, pricing.listPortEnd[0]?.name, pricing.datosEmpresa.length]).toEqual(["SHANGHAI", "CALLAO", 1]);
});

test("releasing gives the store back the Aduanas quote it held", async () => {
  respond(pricingAnswers());
  const pricing = storeHoldingTheAduanasQuote();
  const quoteHold = usePricingQuoteHold();

  await quoteHold.hold(PRICING_ID);
  quoteHold.release();

  aduanasQuoteIsBack(pricing);
});

test("a Pricing quote that cannot be read says why and leaves the Aduanas quote in the store", async () => {
  respond(pricingAnswers({ getQuoteId: rejected() }));
  const pricing = storeHoldingTheAduanasQuote();

  expect(await usePricingQuoteHold().hold(PRICING_ID)).toBe(QUOTE_NOT_FOUND_MESSAGE);
  aduanasQuoteIsBack(pricing);
});

test.each([
  ["el incoterm", { idincoterms: null }],
  ["el sentido", { idsentido: null }],
  ["el tipo de embarque", { idtipocarga: null }],
  ["una opción seleccionada", { opcioncostos: [{ id: 1, nro_propuesta: 1, selected: false, listcostos: [], listimpuestos: [], listnotasquote: [] }] }],
])("a Pricing quote without %s says what to complete instead of blaming the connection", async (missing, fields) => {
  respond(pricingAnswers({ getQuoteId: accepted([pricingQuote(fields)]) }));
  const pricing = storeHoldingTheAduanasQuote();

  expect(await usePricingQuoteHold().hold(PRICING_ID)).toBe(
    `A la cotización de Pricing 14779 le falta ${missing}. Complétala en Pricing y vuelve a intentarlo.`,
  );
  aduanasQuoteIsBack(pricing);
});

test("catalogs that do not load say to check the connection and leave the Aduanas quote in the store", async () => {
  respond(pricingAnswers({ getModality: new Error("Network Error") }));
  const pricing = storeHoldingTheAduanasQuote();

  expect(await usePricingQuoteHold().hold(PRICING_ID)).toBe(PRICING_QUOTE_LOAD_FAILED);
  aduanasQuoteIsBack(pricing);
});
