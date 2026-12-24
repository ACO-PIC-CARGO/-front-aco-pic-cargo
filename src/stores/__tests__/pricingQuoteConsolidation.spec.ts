import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import http from "@/api/http";
import type { AduanaBlock, QuotePair } from "@/components/quoteConsolidation/quoteConsolidationApi";
import { blockForPdf } from "@/components/quoteConsolidation/quoteConsolidationBlock";
import { useEnterprisesStore } from "@/stores/enterprises";
import { usePricingStore } from "@/stores/pricing";
import type { Costo, LineaInstructivo, OpcionCosto, OpcionVistaPrevia } from "@/types/cotizacion";
import { currencyFormat } from "@/utils/cotizacion";
import { URL_MAIN, accepted, flushPromises, httpMock, rejected, respond } from "./catalogHttp";

vi.mock("@/api/http", () => ({ default: Object.assign(vi.fn(), { post: vi.fn() }) }));
vi.mock("@/router", () => ({ default: { push: vi.fn(() => Promise.resolve()), currentRoute: { value: { params: {} } } } }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn(), showLoading: vi.fn(), close: vi.fn() } }));

const postMock = vi.mocked((http as unknown as { post: (...a: unknown[]) => Promise<unknown> }).post);
const postedReport = () => postMock.mock.calls.find(([url]) => url === URL_MAIN + "quote_preview_totales")?.[1] as Record<string, unknown>;
const pairRequests = () => httpMock.mock.calls.filter(([config]) => config.url.includes("quote_consolidation"));

const QUOTE_ID = 77;
const PAIR_PATH = `quote_consolidation/pricing/${QUOTE_ID}`;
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
const pairWith = (block: AduanaBlock | null): QuotePair => ({
  pricing_quote_id: QUOTE_ID, pricing_code: "14779", aduana_quote_id: "40", aduana_code: "45-A", sent: false, block,
});

/** Local sale 200 and Aduana sale 100; FOB 1000 with a 10% ad valorem; services are taxed 18%. */
const opcion = (patch: Partial<OpcionCosto> = {}): OpcionCosto => ({
  nro_propuesta: 1,
  date_end: "2026-12-31",
  tiempo_transito: 30,
  selected: true,
  listCostos: [
    { id: 13, nameservice: "GASTOS LOCALES", eslocalflag: 1, esventaflag: 1, esopcionflag: 0, status: 1, id_multiplicador: 1, costounitario: 200 },
    { id: 14, nameservice: "COMISION AGENCIA", esaduanaflag: 1, esventaflag: 1, esopcionflag: 0, status: 1, id_multiplicador: 1, costounitario: 100 },
  ],
  listImpuestos: [
    { id: 3, codigo: "03", codigo01: 0, descripcion: "SEGURO" },
    { id: 5, codigo: "05", codigo01: 10, descripcion: "AD VALOREM" },
  ],
  listNotasQuote: [],
  ...patch,
});

function consolidatedQuote() {
  const pricing = usePricingStore();
  useEnterprisesStore().impuesto = { impuesto: 18, nombre_impuesto: "IGV" } as never;
  pricing.id = QUOTE_ID;
  pricing.nro_quote = "14779";
  pricing.listMultiplicador = [{ id: 1, code: 1, valor: 1, text: "Por embarque", name: "Por embarque" }];
  pricing.listServices = [{ id: 5, service: "IMPUESTOS", codebegend: "DE", status: 1, code_service: 15, id_begend: 3, id_groupservices: 15 }];
  pricing.datosPrincipales = { id: QUOTE_ID, nombre: "CLIENTE", idsentido: 1, idtipocarga: 3, idincoterms: 9, containers: [], amount: 1000, volumen: 1, peso: 100 };
  pricing.opcionCostos = [opcion()];
  pricing.listModality = [{ id: 1, code: "I", name: "IMPORTACION" }] as never;
  pricing.listShipment = [{ id: 3, code: "LCL", embarque: "LCL" }];
  pricing.listIncoterms = [{ id: 9, name: "FOB" }];
  pricing.namesection = [{ codigo: "LO", name: "LOCALES" }, { codigo: "AD", name: "ADUANA" }];
  pricing.datosEmpresa = [{ business_name: "PIC", address: "AV 1", iso_pais: 9589, pais: "PERU", document: "2060", phone: "999" }];
  return pricing;
}

async function previewOf(pricing: ReturnType<typeof usePricingStore>, tipo = "DETALLE") {
  const pending = pricing.predata({ tipo });
  await vi.advanceTimersByTimeAsync(1100);
  const preview = await pending;
  return { preview, options: preview.OpcionesSelecciondas as OpcionVistaPrevia[] };
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
  vi.useFakeTimers();
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 1, nombrecompleto: "ANA", path: "" }]));
  sessionStorage.setItem("dataBranch", JSON.stringify([{ id: 1, trade_name: "PIC" }]));
  postMock.mockResolvedValue({ data: { estadoflag: true, path: "files/x.pdf" } });
  vi.stubGlobal("open", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("a quote without a pair previews as before", async () => {
  respond({ [PAIR_PATH]: rejected() });

  const { preview, options } = await previewOf(consolidatedQuote());

  expect(options[0]).toMatchObject({
    totalServicios: currencyFormat(300),
    totalAduanas: currencyFormat(100),
    totalImpuesto: currencyFormat(100),
    totalImpuestosIGV: currencyFormat(54),
    total: currencyFormat(454),
    totalFleteAduana: null,
    aduanaConsolidada: null,
  });
  expect(options[0]!.datosAduanas).toHaveLength(1);
  expect(options[0]!.impuesto).toHaveLength(1);
  expect([preview.aduanaCode, preview.aduanaPendiente]).toEqual([null, false]);
});

test("with a ready pair the option drops Pricing's Aduana section and taxes and adds the Aduanas total", async () => {
  respond({ [PAIR_PATH]: accepted([pairWith(BLOCK)]) });

  const { preview, options } = await previewOf(consolidatedQuote());

  expect(options[0]).toMatchObject({
    datosAduanas: [],
    totalAduanas: currencyFormat(0),
    impuesto: [],
    totalImpuesto: currencyFormat(0),
    totalServicios: currencyFormat(200),
    totalImpuestosIGV: currencyFormat(36),
    totalFleteAduana: currencyFormat(200 + 36 + 300),
    total: currencyFormat(200 + 36 + 410),
    aduanaConsolidada: BLOCK,
  });
  expect(options[0]!.datosLocales).toHaveLength(1);
  expect([preview.aduanaCode, preview.aduanaPendiente]).toEqual(["45-A", false]);
});

test("the grouped preview leaves Pricing's Aduana concepts out of a consolidated quote", async () => {
  respond({ [PAIR_PATH]: accepted([pairWith(BLOCK)]) });

  const { options } = await previewOf(consolidatedQuote(), "AGRUPADO");

  expect(options[0]!.conceptos.map((concepto) => concepto.name)).toEqual(["GASTOS LOCALES"]);
});

test("every selected option carries the same block", async () => {
  respond({ [PAIR_PATH]: accepted([pairWith(BLOCK)]) });
  const pricing = consolidatedQuote();
  pricing.opcionCostos = [opcion(), opcion({ nro_propuesta: 2 }), opcion({ nro_propuesta: 3, selected: false })];

  const { options } = await previewOf(pricing);

  expect(options.map((option) => [option.aduanaConsolidada, option.total])).toEqual([
    [BLOCK, currencyFormat(646)],
    [BLOCK, currencyFormat(646)],
  ]);
});

test("a pair with a draft Aduanas quote previews as before and says it is pending", async () => {
  respond({ [PAIR_PATH]: accepted([pairWith(null)]) });

  const { preview, options } = await previewOf(consolidatedQuote());

  expect(options[0]).toMatchObject({ total: currencyFormat(454), aduanaConsolidada: null });
  expect(options[0]!.datosAduanas).toHaveLength(1);
  expect([preview.aduanaCode, preview.aduanaPendiente]).toEqual(["45-A", true]);
});

test("the preview reads the pair again each time, so it shows what Aduanas has now", async () => {
  respond({ [PAIR_PATH]: accepted([pairWith(null)]) });
  const pricing = consolidatedQuote();
  await previewOf(pricing);
  respond({ [PAIR_PATH]: accepted([pairWith(BLOCK)]) });

  const { options } = await previewOf(pricing);

  expect(options[0]!.total).toBe(currencyFormat(646));
});

test.each(["TOTAL", "DETALLE", "AGRUPADO"])("the %s PDF payload carries the formatted block and the same total", async (tipo) => {
  respond({ [PAIR_PATH]: accepted([pairWith(BLOCK)]) });

  await consolidatedQuote().generarReporte({ tipo, nro_propuesta: 1 });

  expect(postedReport()).toMatchObject({
    aduanaConsolidada: blockForPdf(BLOCK, "45-A", currencyFormat),
    datosAduanas: [],
    impuesto: [],
    totalImpuesto: currencyFormat(0),
    totalServicios: currencyFormat(200),
    totalImpuestosIGV: currencyFormat(36),
    totalFleteAduana: currencyFormat(536),
    total: currencyFormat(646),
  });
  expect((postedReport().conceptos as { name: string }[]).map((concepto) => concepto.name)).not.toContain("COMISION AGENCIA");
});

test("the PDF of a quote without a pair sends no Aduana block", async () => {
  respond({ [PAIR_PATH]: rejected() });

  await consolidatedQuote().generarReporte({ tipo: "TOTAL", nro_propuesta: 1 });

  expect(postedReport()).toMatchObject({ aduanaConsolidada: null, totalFleteAduana: null, total: currencyFormat(454) });
});

test("a quote that is not saved yet reads no pair", async () => {
  const pricing = consolidatedQuote();
  pricing.id = "";

  await pricing.loadQuotePair();

  expect(pairRequests()).toHaveLength(0);
  expect(pricing.quotePair).toBeNull();
});

test("the Aduanas quote open in the instructivo reads no pair of its own", async () => {
  const pricing = consolidatedQuote();
  pricing.quoteKind = "ADUANA_QUOTE";

  await pricing.loadQuotePair();

  expect(pairRequests()).toHaveLength(0);
  expect(pricing.quotePair).toBeNull();
});

test("a failed read keeps the pair of the same quote and never the pair of another one", async () => {
  respond({ [PAIR_PATH]: accepted([pairWith(BLOCK)]) });
  const pricing = consolidatedQuote();
  await pricing.loadQuotePair();
  respond({ [PAIR_PATH]: new Error("offline"), "quote_consolidation/pricing/78": new Error("offline") });

  await pricing.loadQuotePair();
  expect(pricing.quotePair).toEqual(pairWith(BLOCK));

  pricing.id = 78;
  await pricing.loadQuotePair();
  expect(pricing.quotePair).toBeNull();
});

test("reading the pair says whether the server answered, so a failed read is never taken for a lone quote", async () => {
  respond({ [PAIR_PATH]: accepted([pairWith(BLOCK)]) });
  const pricing = consolidatedQuote();
  expect(await pricing.loadQuotePair()).toBe(true);

  respond({ [PAIR_PATH]: rejected() });
  expect(await pricing.loadQuotePair()).toBe(true);

  respond({ [PAIR_PATH]: new Error("offline") });
  expect(await pricing.loadQuotePair()).toBe(false);
});

test("opening a quote reads its pair", async () => {
  vi.useRealTimers();
  const quote = { id: QUOTE_ID, statusmain: 1, containers: [], cliente: [{}], servicios: [], opcioncostos: [] };
  respond({ getQuoteId: accepted([quote]), get_texto_whatsapp: rejected(), [PAIR_PATH]: accepted([pairWith(BLOCK)]) });
  const pricing = usePricingStore();

  await pricing.getQuote({ id: QUOTE_ID });
  await flushPromises();

  expect(pricing.quotePair).toEqual(pairWith(BLOCK));
  expect(pricing.aduanaBlock).toEqual(BLOCK);
});

const COSTS_WITH_PROVIDERS: Costo[] = [
  ...opcion().listCostos,
  { id: 22, nameservice: "GASTOS LOCALES", eslocalflag: 1, esventaflag: 0, esopcionflag: 1, status: 1, id_multiplicador: 1, costounitario: 30, id_proveedor: 41 },
  { id: 23, nameservice: "COMISION AGENCIA", esaduanaflag: 1, esventaflag: 0, esopcionflag: 1, status: 1, id_multiplicador: 1, costounitario: 40, id_proveedor: 41 },
];
const servicesOf = (rows: LineaInstructivo[] = []) =>
  rows.filter((row) => row.descripcion !== "TOTAL").map((row) => row.service).filter(Boolean);

async function instructivoOf(pair: QuotePair | null) {
  vi.useRealTimers();
  respond({ [PAIR_PATH]: pair ? accepted([pair]) : rejected() });
  const pricing = consolidatedQuote();
  pricing.opcionCostos = [opcion({ listCostos: COSTS_WITH_PROVIDERS })];
  pricing.listInstructivo = [{ sentido: "IMPORTACION" }] as never;
  pricing.tiporeporte = "DETALLE";
  await pricing.loadQuotePair();
  return pricing;
}

async function sendListsOf(pair: QuotePair | null) {
  const pricing = await instructivoOf(pair);
  await pricing.generaInstructivoparaguardata();
  const lists = pricing.listIngresosInstructivoAprobar[0]!;
  return { sales: servicesOf(lists.dataVentas), costs: servicesOf(lists.dataCostos), totalIngresos: lists.totalIngresos, totalCostos: lists.totalCostos };
}

test.each([
  ["without a pair", null],
  ["with a draft Aduanas quote", pairWith(null)],
  ["with a ready Aduanas quote", pairWith(BLOCK)],
])("%s the lists sent to Operaciones are Pricing's own, its Aduana section included", async (_case, pair) => {
  expect(await sendListsOf(pair)).toEqual({
    sales: ["GASTOS LOCALES", "COMISION AGENCIA"],
    costs: ["GASTOS LOCALES", "COMISION AGENCIA"],
    totalIngresos: 300,
    totalCostos: 70,
  });
});

async function printedInstructivoOf(pair: QuotePair | null) {
  const pricing = await instructivoOf(pair);
  pricing.generaInstructivo();
  await flushPromises();
  return {
    sales: pricing.listIngresosInstructivo[0]!.opcion!,
    totalIngresos: pricing.listIngresosInstructivo[0]!.totalIngresos,
    costs: servicesOf(pricing.listCostosInstructivo[0]!.opcion),
    taxes: pricing.listImpuestosInstructivo,
  };
}

test.each([
  ["without a pair", null],
  ["with a ready Aduanas quote", pairWith(BLOCK)],
])("the printed instructivo %s is Pricing's own", async (_case, pair) => {
  const printed = await printedInstructivoOf(pair);

  expect(servicesOf(printed.sales)).toContain("COMISION AGENCIA");
  expect(printed.sales.some((row) => String(row.descripcion).startsWith("ADUANA "))).toBe(false);
  expect(printed.totalIngresos).toBe(300);
  expect(printed.costs).toContain("COMISION AGENCIA");
  expect(printed.taxes).toHaveLength(1);
});

/** The local charges belong to service code 5, unchecked by the unification; their group is not the checkbox's. */
const LOCAL_SERVICE_UNCHECKED = { id: 6, service: "GASTOS LOCALES COLOADER", codebegend: "DE", status: 0, code_service: 5, id_groupservices: 57, id_begend: 3 };
function withLocalServiceUnchecked(pricing: ReturnType<typeof usePricingStore>) {
  pricing.listServices = [...pricing.listServices, LOCAL_SERVICE_UNCHECKED];
  pricing.opcionCostos = pricing.opcionCostos.map((option) => ({
    ...option,
    listCostos: option.listCostos.map((cost) => (cost.eslocalflag ? { ...cost, code_service: "5", id_groupservices: 5 } : cost)),
  }));
  return pricing;
}

test.each([
  ["a unified quote leaves out", pairWith(null), ["COMISION AGENCIA"]],
  ["a quote without a pair keeps", null, ["GASTOS LOCALES", "COMISION AGENCIA"]],
])("%s the costs of an unchecked service in the lists sent to Operaciones", async (_case, pair, expected) => {
  const pricing = withLocalServiceUnchecked(await instructivoOf(pair));
  await pricing.generaInstructivoparaguardata();
  const lists = pricing.listIngresosInstructivoAprobar[0]!;

  expect([servicesOf(lists.dataVentas), servicesOf(lists.dataCostos)]).toEqual([expected, expected]);
});

test.each([
  ["a unified quote leaves out", pairWith(null), 0],
  ["a quote without a pair keeps", null, 1],
])("%s the costs of an unchecked service in the preview", async (_case, pair, localRows) => {
  respond({ [PAIR_PATH]: pair ? accepted([pair]) : rejected() });

  const { options } = await previewOf(withLocalServiceUnchecked(consolidatedQuote()));

  expect(options[0]!.datosLocales).toHaveLength(localRows);
  expect(options[0]!.datosAduanas).toHaveLength(1);
});
