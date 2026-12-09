import { describe, expect, test } from "vitest";
import { optionSections, optionTotals, taxResults, type LineContext } from "@/components/folderAduanaQuote/aduanaQuoteLines";
import { quotePayload } from "@/components/folderAduanaQuote/aduanaQuotePayload";
import { servicesOnRoute, stateFromSaved, withLiveAmounts } from "@/components/folderAduanaQuote/aduanaQuoteSaved";
import type { CostCandidate, QuoteService } from "@/types/aduanaQuote";
import { savedQuote, savedTax } from "./savedQuoteFixture";

const contextOf = (state: ReturnType<typeof stateFromSaved>): LineContext => ({
  cargo: state.cargo,
  multipliers: [{ code: "1", name: "EMBARQUE", id_shipment: 2, id_container: null, valor: 1 }],
  shipmentId: state.header.shipment_id,
});

describe("stateFromSaved", () => {
  test("sending a saved quote again gives back every value it was saved with", () => {
    const saved = savedQuote();
    const state = stateFromSaved(saved);

    const payload = quotePayload(state, contextOf(state), { isComplete: true, isFcl: false });

    expect(payload).toMatchObject({
      status_id: 3, priority_id: 4, marketing_id: 1, client_id: 7, seller_id: null, pricing_user_id: 9, modality_id: 1,
      shipment_id: 2, shipment_subtype_id: 5, incoterm_id: 6, regime_id: 8, port_origin_id: 10, port_destination_id: 20,
      packages: 3, weight_kg: 120.5, volume_m3: 1.5, dangerous_goods: null, goods_description: "Repuestos",
      fob: 1000, freight: null, insurance: null, supplier_name: null, notes: saved.notes,
    });
    expect(saved.options).toMatchObject(payload.options);
  });

  test("the client's name and phone and the containers come from the saved quote", () => {
    const state = stateFromSaved(
      savedQuote({ client_phone: null, containers: [{ container_id: 4, name: "40 HC", quantity: 2 }] }),
    );

    expect(state.header).toMatchObject({ client_name: "CLIENTE SA", client_phone: "" });
    expect(state.cargo.containers).toEqual([{ container_id: 4, quantity: 2 }]);
  });

  test("the note to Pricing comes back as saved, and a quote without one starts with an empty note", () => {
    expect(stateFromSaved(savedQuote({ pricing_notes: "Revisar flete" })).pricing_notes).toBe("Revisar flete");
    expect(stateFromSaved(savedQuote({ pricing_notes: null })).pricing_notes).toBe("");
  });
});

describe("saved amounts", () => {
  test("totals are the saved ones, although today's catalog and tax rules would give others", () => {
    const state = stateFromSaved(savedQuote());
    const option = state.options[1]!;

    expect(optionTotals(option, contextOf(state))).toEqual({
      cost: 30, sale: 300, profit: 270, conceptTaxes: 49, goodsTaxes: 90, total: 439,
    });
    expect(optionSections(option, state.services, [], contextOf(state)).map(({ service, cost, sale }) => [service.name, cost, sale])).toEqual([
      ["Despacho", 30, 300],
    ]);
    expect(taxResults(option.goods_taxes, { FOB: 5 })).toMatchObject([{ code: "ADV", amount: 90, formula: "Monto manual" }]);
  });
});

describe("withLiveAmounts", () => {
  test("an edited quote computes its amounts again, drops its concept taxes and keeps the customs taxes' rates and manual amounts", () => {
    const state = stateFromSaved(savedQuote());

    expect(optionTotals(withLiveAmounts(state.options)[1]!, contextOf(state))).toEqual({
      cost: 10, sale: 100, profit: 90, conceptTaxes: 0, goodsTaxes: 90, total: 190,
    });
  });

  test("saved manual taxes with the same id keep their own amounts", () => {
    const manual = (manualAmount: number | null, amount: number) => {
      const base = savedTax({ code: "MANUAL", tax_id: null, manual_amount: manualAmount });
      return { ...base, definition: { ...base.definition, id: "m1", calc: "FIXED" as const, rate: null, amount, base: [] } };
    };
    const option = { ...savedQuote().options[0]!, goods_taxes: [manual(5, 10), manual(null, 20)] };

    const [edited] = withLiveAmounts(stateFromSaved(savedQuote({ options: [option] })).options);

    expect(taxResults(edited!.goods_taxes, {}).map((result) => result.amount)).toEqual([5, 20]);
  });
});

describe("servicesOnRoute", () => {
  const service = (id: number, name: string, included: boolean): QuoteService => ({ service_id: id, name, position: id, included });
  const candidate = (id: string, name: string): CostCandidate => ({
    id: `c${id}`, service_id: id, service: name, service_position: Number(id), concept: name, provider_id: null, provider: null,
    multiplier_code: "1", price: "10", minimum: "0", use_minimum: false,
  });
  const flags = (services: QuoteService[]) => services.map(({ name, included }) => [name, included]);
  const options = stateFromSaved(savedQuote()).options;

  test("keeps what was saved although the catalog would decide otherwise", () => {
    const saved = [service(2, "Almacén", false), service(3, "Permisos", true)];
    const offered = [candidate("2", "Almacén"), candidate("3", "Permisos")];

    expect(flags(servicesOnRoute(saved, offered, []))).toEqual([["Almacén", false], ["Permisos", true]]);
  });

  test("a service added to the catalog later starts unchecked once the quote has costs, as it has none", () => {
    const saved = [service(1, "Despacho", true)];
    const offered = [candidate("1", "Despacho"), candidate("4", "Nuevo")];

    expect(flags(servicesOnRoute(saved, offered, options))).toEqual([["Despacho", true], ["Nuevo", false]]);
    expect(flags(servicesOnRoute(saved, offered, []))).toEqual([["Despacho", true], ["Nuevo", true]]);
  });

  test("a checked service the route does not offer stays", () => {
    const saved = [service(1, "Despacho", true), service(9, "Especial", true)];

    expect(flags(servicesOnRoute(saved, [candidate("1", "Despacho")], []))).toEqual([["Despacho", true], ["Especial", true]]);
  });
});
