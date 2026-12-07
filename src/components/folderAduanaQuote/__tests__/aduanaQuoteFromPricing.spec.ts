import { beforeEach, describe, expect, test, vi } from "vitest";
import http from "@/api/http";
import {
  aduanaFromPricingResult,
  createAduanaQuoteFromPricing,
  payloadFromPricingSeed,
  wantsAduanaQuote,
  type PricingSeed,
} from "@/components/folderAduanaQuote/aduanaQuoteFromPricing";
import type { AduanaTax } from "@/types/aduanaCatalog";
import type { AduanaQuoteSetup, CostCandidate } from "@/types/aduanaQuote";

vi.mock("@/api/http", () => ({ default: vi.fn() }));

interface Call {
  method: string;
  url: string;
  params?: Record<string, unknown>;
  data?: Record<string, unknown>;
}

const httpMock = vi.mocked(http as unknown as (config: Call) => Promise<{ data: unknown }>);
const TODAY = "2026-12-07";
const FAILED = "La cotización se guardó, pero no pudimos crear la de aduana. Vuelve a guardarla para intentarlo de nuevo.";
const CREATED = "Creamos la cotización de aduana 12-A y avisamos al equipo de Aduanas.";

const AD_VALOREM: AduanaTax = {
  id: "1", code: "ADV", name: "Ad valorem", scope: "GOODS", effect: "ADD", calc: "PERCENT", rate: "10", inclusive: false,
  amount: null, unit: null, default_quantity: null, minimum: "0", sequence: 10, rate_editable: false, applies_by_default: true,
  suggested_nature: null, modality_id: null, modality: null, regime_id: null, regime: null,
  base: [{ component: "FOB", ref_tax_id: null }, { component: "FREIGHT", ref_tax_id: null }, { component: "INSURANCE", ref_tax_id: null }],
  in_use: false, active: true, created_at: null, updated_at: null,
};
const candidate = (fields: Partial<CostCandidate> = {}): CostCandidate => ({
  id: "100", service_id: "1", service: "Despacho", service_position: 1, concept: "Honorario", provider_id: null,
  provider: null, multiplier_code: "2", price: "50", minimum: "0", use_minimum: false,
  ...fields,
});
const setup: AduanaQuoteSetup = {
  services: [{ id: "1", name: "Despacho", position: 1 }],
  regimes: [{ id: "8", name: "Temporal", is_default: false }, { id: "9", name: "Definitivo", is_default: true }],
  taxes: [AD_VALOREM],
  notes: [{ id: "1", kind: "MAIN", text: "Precios en USD", position: 1, active: true }],
  multipliers: [{ code: "9", name: "CONTENEDOR 40", id_shipment: 3, id_container: 4, valor: 1 }],
};
const statuses = [{ id: 20, defaultstatus: 0 }, { id: 21, defaultstatus: 1 }];
const seed = (fields: Partial<PricingSeed> = {}): PricingSeed => ({
  client_id: 7, modality_id: 1, shipment_id: 2, shipment_subtype_id: 5, incoterm_id: 6, port_origin_id: 10,
  port_destination_id: 20, packages: 3, weight_kg: "120.5", volume_m3: "2.25", containers: [], fob: "1000", insurance: "40",
  goods_description: "Repuestos", dangerous_goods: false, supplier_name: "ACME", supplier_phone: null, supplier_address: null,
  marketing_id: 1, seller_id: 8, pricing_user_id: 9, priority_id: "2",
  ...fields,
});
const built = (fields: Partial<Parameters<typeof payloadFromPricingSeed>[0]> = {}) =>
  payloadFromPricingSeed({ seed: seed(), freight: 160, setup, candidates: [candidate()], statuses, today: TODAY, ...fields });

describe("wantsAduanaQuote", () => {
  test.each([true, 1, "1"])("a quote with ADUANA EN DESTINO checked (%s) gets an Aduanas quote", (status) => {
    expect(wantsAduanaQuote([{ code_service: 15, status: true }, { code_service: "6", status }])).toBe(true);
  });

  test.each([
    ["unchecked", [{ code_service: 6, status: false }]],
    ["stored as 0", [{ code_service: 6, status: 0 }]],
    ["absent", [{ code_service: 15, status: true }]],
    ["only ADUANA EN ORIGEN, ALMACEN ADUANERO or IMPUESTOS", [2, 7, 15].map((code_service) => ({ code_service, status: true }))],
  ])("a quote with the service %s gets none", (_case, services) => {
    expect(wantsAduanaQuote(services)).toBe(false);
  });
});

describe("payloadFromPricingSeed", () => {
  test("carries the Pricing data with the default status and regime of a new Aduanas quote", () => {
    expect(built()).toMatchObject({
      is_complete: true, status_id: 21, regime_id: "9", client_id: 7, modality_id: 1, shipment_id: 2, shipment_subtype_id: 5,
      incoterm_id: 6, port_origin_id: 10, port_destination_id: 20, packages: 3, weight_kg: 120.5, volume_m3: 2.25, fob: 1000,
      insurance: 40, goods_description: "Repuestos", dangerous_goods: false, supplier_name: "ACME", supplier_phone: null,
      marketing_id: 1, seller_id: 8, pricing_user_id: 9, priority_id: "2",
    });
  });

  test("the route's catalog costs become the lines of option 1, charged on the Pricing cargo", () => {
    const [option] = built().options;

    expect(option).toMatchObject({ number: 1, selected: true, valid_until: "2026-12-14" });
    expect(option!.lines).toMatchObject([
      { service_id: "1", predefined_cost_id: "100", concept: "Honorario", quantity: 2.25, unit_cost: 50, unit_sale: 50, sale_total: 112.5 },
    ]);
    expect(built().services).toEqual([{ service_id: "1", position: 1, included: true }]);
  });

  test("goods taxes are calculated on the Pricing value, its option 1 freight and its insurance", () => {
    expect(built().freight).toBe(160);
    expect(built().options[0]!.goods_taxes).toMatchObject([{ tax_id: "1", applied: true, base_amount: 1200, amount: 120 }]);
  });

  test("a Pricing option without freight leaves the freight empty, never 0", () => {
    expect(built({ freight: 0 }).freight).toBeNull();
  });

  test("a container quote sends its containers and charges per container", () => {
    const payload = built({
      seed: seed({ shipment_id: 3, containers: [{ container_id: 4, quantity: 2 }] }),
      candidates: [candidate({ multiplier_code: "9" })],
    });

    expect(payload.containers).toEqual([{ container_id: 4, quantity: 2 }]);
    expect(payload.options[0]!.lines[0]).toMatchObject({ quantity: 2, sale_total: 100 });
  });

  test("starts with the notes a quote created by hand starts with", () => {
    expect(built().notes).toEqual([
      { kind: "MAIN", text: "Precios en USD" },
      { kind: "INCLUDES", text: "Despacho" },
      { kind: "INCLUDES", text: "Opción 1: válida hasta el 14/12/2026, tiempo de tránsito 35 días." },
    ]);
  });
});

describe("createAduanaQuoteFromPricing", () => {
  const answered = (data: unknown[], rest: object = {}) => ({ data: { estadoflag: true, mensaje: "", tipomensaje: "", data, ...rest } });
  const refused = (tipomensaje: string) => ({ data: { estadoflag: false, mensaje: "raw", tipomensaje, data: [] } });
  const calls = () => httpMock.mock.calls.map(([call]) => call);
  const callTo = (path: string) => calls().find((call) => call.url.endsWith(path));

  /** The server of a Pricing quote ready for its Aduanas quote; `answers` replaces the answer of a path. */
  const serve = (answers: Record<string, unknown> = {}) =>
    httpMock.mockImplementation(async ({ url }) => {
      const path = Object.keys(answers).find((key) => url.endsWith(key));
      if (path) return answers[path] as { data: unknown };
      if (url.endsWith("aduana_quote_pricing_seed/55")) return answered([seed()]);
      if (url.endsWith("aduana_quote_setup")) return answered([setup]);
      if (url.endsWith("getQuoteStatus")) return answered(statuses);
      if (url.endsWith("aduana_quote_costs")) return answered([candidate()]);
      return answered([], { mensaje: CREATED, tipomensaje: "TMSGSUC" });
    });

  beforeEach(() => {
    vi.resetAllMocks();
    aduanaFromPricingResult.value = null;
  });

  test("posts the quote built from the seed and the route's costs, and reports the server's message", async () => {
    serve();

    expect(await createAduanaQuoteFromPricing(55, 160)).toBe("created");

    expect(callTo("aduana_quote_costs")!.params).toMatchObject({ modality_id: 1, shipment_id: 2, incoterm_id: 6 });
    expect(callTo("aduana_quote_from_pricing/55")).toMatchObject({ method: "post", data: { client_id: 7, freight: 160, status_id: 21 } });
    expect(aduanaFromPricingResult.value).toEqual({ message: CREATED, failed: false });
  });

  test("asks for the costs of the quote's containers", async () => {
    serve({ "aduana_quote_pricing_seed/55": answered([seed({ containers: [{ container_id: 4, quantity: 2 }, { container_id: 1, quantity: 1 }] })]) });

    await createAduanaQuoteFromPricing(55, 160);

    expect(callTo("aduana_quote_costs")!.params).toMatchObject({ container_ids: "1,4" });
  });

  test("a Pricing quote without incoterm is created without costs, as its route is not known yet", async () => {
    serve({ "aduana_quote_pricing_seed/55": answered([seed({ incoterm_id: null })]) });

    expect(await createAduanaQuoteFromPricing(55, 160)).toBe("created");

    expect(callTo("aduana_quote_costs")).toBeUndefined();
    expect(callTo("aduana_quote_from_pricing/55")!.data!.options).toMatchObject([{ lines: [] }]);
  });

  test("does nothing when the server has nothing to create", async () => {
    serve({ "aduana_quote_pricing_seed/55": refused("TMSGINF") });

    expect(await createAduanaQuoteFromPricing(55, 160)).toBe("skipped");

    expect(calls()).toHaveLength(1);
    expect(aduanaFromPricingResult.value).toBeNull();
  });

  test("stays quiet when another save created the quote first", async () => {
    serve({ "aduana_quote_from_pricing/55": refused("TMSGINF") });

    expect(await createAduanaQuoteFromPricing(55, 160)).toBe("skipped");
    expect(aduanaFromPricingResult.value).toBeNull();
  });

  test.each(["aduana_quote_pricing_seed/55", "aduana_quote_setup", "getQuoteStatus", "aduana_quote_costs", "aduana_quote_from_pricing/55"])(
    "tells the Pricing user to save again when %s fails, without the raw error",
    async (path) => {
      serve({ [path]: refused("TMSGADV") });

      expect(await createAduanaQuoteFromPricing(55, 160)).toBe("failed");
      expect(aduanaFromPricingResult.value).toEqual({ message: FAILED, failed: true });
    },
  );

  test("a lost connection also asks to save again", async () => {
    serve();
    httpMock.mockRejectedValueOnce(new Error("Network Error"));

    expect(await createAduanaQuoteFromPricing(55, 160)).toBe("failed");
    expect(aduanaFromPricingResult.value).toEqual({ message: FAILED, failed: true });
  });

  test("an answer it cannot read asks to save again instead of throwing", async () => {
    serve({ "aduana_quote_pricing_seed/55": answered([{ ...seed(), containers: null }]) });

    expect(await createAduanaQuoteFromPricing(55, 160)).toBe("failed");
    expect(aduanaFromPricingResult.value).toEqual({ message: FAILED, failed: true });
  });
});
