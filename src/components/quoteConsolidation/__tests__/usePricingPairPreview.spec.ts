import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import type { AduanaBlock, QuotePair } from "@/components/quoteConsolidation/quoteConsolidationApi";
import { useEnterprisesStore } from "@/stores/enterprises";
import { usePricingStore } from "@/stores/pricing";
import { accepted, rejected, respond } from "@/stores/__tests__/catalogHttp";
import type { DatosPrevisualizacion, OpcionVistaPrevia } from "@/types/cotizacion";
import { currencyFormat } from "@/utils/cotizacion";
import { QUOTE_NOT_FOUND_MESSAGE } from "@/utils/quoteScreen";
import { usePricingPairPreview } from "../usePricingPairPreview";
import { PRICING_QUOTE_LOAD_FAILED } from "../usePricingQuoteHold";

vi.mock("@/api/http", () => ({ default: Object.assign(vi.fn(), { post: vi.fn() }) }));
vi.mock("@/router", () => ({ default: { push: vi.fn(), currentRoute: { value: { params: {} } } } }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn(), showLoading: vi.fn(), close: vi.fn() } }));

const PRICING_ID = 77;
const BLOCK: AduanaBlock = {
  option_number: 1,
  valid_until: "2026-12-31",
  sections: [{ name: "Agenciamiento", total: 300, lines: [{ concept: "Comisión", quantity: 1, unit_sale: 300, sale_total: 300, multiplier_code: "1" }] }],
  sale: 300,
  concept_taxes: 0,
  taxes: [{ name: "Ad Valorem", formula: "6% del CIF", amount: 110 }],
  goods_taxes: 110,
  total: 410,
};
const PAIR: QuotePair = { pricing_quote_id: PRICING_ID, pricing_code: "14779", aduana_quote_id: "40", aduana_code: "45-A", sent: false, send_stop: null, block: BLOCK };

/** A Pricing import quote with a local sale of 200 and an Aduana sale of 100 that the pair replaces. */
const PRICING_QUOTE = {
  id: PRICING_ID,
  quote: "14779",
  nombre: "CLIENTE ACME",
  telefono: "999",
  statusmain: 1,
  aprobadoflag: false,
  url_folderonedrive: null,
  idsentido: 1,
  idtipocarga: 3,
  idincoterms: 9,
  idorigen: 10,
  iddestino: 20,
  monto: 1000,
  containers: [],
  cliente: [{ id: 4159 }],
  servicios: [],
  opcioncostos: [
    {
      id: 1,
      nro_propuesta: 1,
      date_end: "2026-12-31",
      tiempo_transito: 30,
      selected: true,
      listcostos: [
        { id: 13, nameservice: "GASTOS LOCALES", eslocalflag: 1, esventaflag: 1, esopcionflag: 0, status: 1, id_multiplicador: 1, costounitario: 200 },
        { id: 14, nameservice: "COMISION AGENCIA", esaduanaflag: 1, esventaflag: 1, esopcionflag: 0, status: 1, id_multiplicador: 1, costounitario: 100 },
      ],
      listimpuestos: [],
      listnotasquote: [],
    },
  ],
};

const pricingAnswers = (overrides: Record<string, unknown> = {}) => ({
  getQuoteId: accepted([PRICING_QUOTE]),
  quote_advalorem: accepted([]),
  get_texto_whatsapp: accepted([]),
  [`quote_consolidation/pricing/${PRICING_ID}`]: accepted([PAIR]),
  getShipment: accepted([{ id: 3, code: "LCL", embarque: "LCL", id_transport: 1 }]),
  getModality: accepted([{ id: 1, code: "I", name: "IMPORTACION" }]),
  getIncoterms: accepted([{ id: 9, name: "FOB" }]),
  "getBranch/1": accepted([{ business_name: "PIC", address: "AV 1", iso_pais: 9589, pais: "PERU", document: "2060", phone: "999" }]),
  obtener_impuestos_branch: accepted([{ impuesto: 18, nombre_impuesto: "IGV" }]),
  tipo_costo_x_embarque: accepted([{ codigo: "LO", name: "LOCALES" }, { codigo: "AD", name: "ADUANA" }]),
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

/** The Pricing store as Pricing's own quote screen leaves it. */
async function storeHoldingThePricingQuote() {
  const pricing = usePricingStore();
  await pricing.getQuote({ id: PRICING_ID });
  await Promise.all([pricing.getShipment(), pricing.getModality(), pricing.getIncoterms(), pricing.getMultiplicador(), pricing.getTipoCostos()]);
  await useEnterprisesStore().obtenerImpuestoXEmpresa();
  return pricing;
}

async function buildPreview(tipo = "DETALLE") {
  const pending = usePricingPairPreview().build(PRICING_ID, tipo);
  await vi.advanceTimersByTimeAsync(1100);
  return pending;
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
  vi.useFakeTimers();
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 1, nombrecompleto: "ANA", path: "" }]));
  sessionStorage.setItem("dataBranch", JSON.stringify([{ id: 1, trade_name: "PIC" }]));
});

afterEach(() => {
  vi.useRealTimers();
});

test("the preview is the one of the paired Pricing quote, with the Aduanas quote added to its total", async () => {
  respond(pricingAnswers());

  const result = await buildPreview();

  const preview = (result as { preview: DatosPrevisualizacion }).preview;
  const option = (preview.OpcionesSelecciondas as OpcionVistaPrevia[])[0]!;
  expect([preview.cliente, preview.origen, preview.destino, preview.aduanaCode]).toEqual(["CLIENTE ACME", "SHANGHAI", "CALLAO", "45-A"]);
  expect(option).toMatchObject({ aduanaConsolidada: BLOCK, datosAduanas: [], total: currencyFormat(200 + 36 + 410) });
});

test("the preview carries the Pricing quote's own number and cargo, and the store gets the Aduanas quote back at once", async () => {
  respond(pricingAnswers());
  const pricing = storeHoldingTheAduanasQuote();

  const preview = ((await buildPreview()) as { preview: DatosPrevisualizacion }).preview;

  expect([preview.nro_quote, (preview.datosCarga as { nombre: string }).nombre, preview.esFCL]).toEqual(["14779", "CLIENTE ACME", false]);
  expect([pricing.quoteKind, pricing.id, pricing.datosPrincipales.nombre, pricing.quotePair]).toEqual(["ADUANA_QUOTE", 40, "ADUANAS DEMO", null]);
});

test("the Pricing quote open on its own screen is previewed as it stands, without reloading it", async () => {
  respond(pricingAnswers());
  const pricing = await storeHoldingThePricingQuote();
  pricing.datosPrincipales = { ...pricing.datosPrincipales, nombre: "CLIENTE EDITADO" };
  respond(pricingAnswers({ getQuoteId: new Error("the open quote must not be reloaded") }));

  const result = await buildPreview();

  expect((result as { preview: DatosPrevisualizacion }).preview.cliente).toBe("CLIENTE EDITADO");
  expect(pricing.datosPrincipales.nombre).toBe("CLIENTE EDITADO");
});

test("a Pricing quote that cannot be read says why and leaves the Aduanas quote in the store", async () => {
  respond(pricingAnswers({ getQuoteId: rejected() }));
  const pricing = storeHoldingTheAduanasQuote();

  const result = await buildPreview();

  expect(result).toEqual({ problem: QUOTE_NOT_FOUND_MESSAGE });
  expect([pricing.quoteKind, pricing.id, pricing.datosPrincipales.nombre]).toEqual(["ADUANA_QUOTE", 40, "ADUANAS DEMO"]);
});

test("a preview that cannot be built says what to do and leaves the Aduanas quote in the store", async () => {
  respond(pricingAnswers({ getModality: new Error("Network Error") }));
  const pricing = storeHoldingTheAduanasQuote();

  const result = await buildPreview();

  expect(result).toEqual({ problem: PRICING_QUOTE_LOAD_FAILED });
  expect([pricing.quoteKind, pricing.id, pricing.datosPrincipales.nombre]).toEqual(["ADUANA_QUOTE", 40, "ADUANAS DEMO"]);
});
