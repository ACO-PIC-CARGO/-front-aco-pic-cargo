import { describe, expect, test } from "vitest";
import { optionSections, optionTotals, taxResults, type LineContext } from "@/components/folderAduanaQuote/aduanaQuoteLines";
import { quotePayload } from "@/components/folderAduanaQuote/aduanaQuotePayload";
import { stateFromSaved } from "@/components/folderAduanaQuote/aduanaQuoteSaved";
import { savedQuote } from "./savedQuoteFixture";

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
      packages: 3, weight_kg: 120.5, volume_m3: 1.5, tariff_lines: 2, dangerous_goods: null, goods_description: "Repuestos",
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
