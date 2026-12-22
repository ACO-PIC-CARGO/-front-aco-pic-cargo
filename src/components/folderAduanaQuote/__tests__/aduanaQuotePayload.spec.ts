import { describe, expect, test } from "vitest";
import { quotePayload, type QuoteState } from "@/components/folderAduanaQuote/aduanaQuotePayload";
import { lineFromConcept, newOption, quoteTaxFrom, type LineContext } from "@/components/folderAduanaQuote/aduanaQuoteLines";
import type { AduanaTax } from "@/types/aduanaCatalog";
import type { ConceptCandidate, QuoteCargo, QuoteHeader } from "@/types/aduanaQuote";

const IVA: AduanaTax = {
  id: "1", code: "IVA", name: "IVA 16%", scope: "CONCEPT", effect: "ADD", calc: "PERCENT", rate: "16", inclusive: false,
  amount: null, unit: null, default_quantity: null, minimum: "0", sequence: 10, rate_editable: false, applies_by_default: true,
  suggested_nature: null, modality_id: null, modality: null, regime_id: null, regime: null,
  base: [{ component: "LINE_AMOUNT", ref_tax_id: null }], in_use: false, active: true, created_at: null, updated_at: null,
};
const candidate: ConceptCandidate = {
  id: "100", section_id: "1", section: "Despacho", concept: "  Honorario  ", multiplier_code: "1", cost: "500", minimum: "0",
  use_minimum: false,
};
const header: QuoteHeader = {
  status_id: 3, priority_id: null, marketing_id: 1, client_id: 7, client_name: "Cliente", client_phone: "", seller_id: 8,
  pricing_user_id: null, modality_id: 1, shipment_id: 2, shipment_subtype_id: null, aduana_subtype_id: "7", incoterm_id: 1, regime_id: "5",
  port_origin_id: 10, port_destination_id: 20, dangerous_goods: false, goods_description: "  ", supplier_name: "",
  supplier_phone: "", supplier_address: "",
};
const cargo: QuoteCargo = {
  containers: [{ container_id: 1, quantity: "2" }, { container_id: null, quantity: 1 }, { container_id: 4, quantity: 0 }],
  packages: "3", weight_kg: "", volume_m3: "1.5", fob: "", freight: null, insurance: "0",
};
const state = (): QuoteState => ({
  header,
  cargo,
  options: [{ ...newOption(1, "2026-11-27"), lines: [{ ...lineFromConcept(candidate), taxes: [quoteTaxFrom(IVA)] }] }],
  notes: { MAIN: ["  Principal  ", " "], INCLUDES: ["Despacho"], EXCLUDES: [] },
  pricing_notes: "",
  advalorem: { exonera: null, partida: "", captura: null },
});
const context: LineContext = {
  cargo,
  multipliers: [{ code: "1", name: "EMBARQUE", id_shipment: 2, id_container: null, valor: 2 }],
  shipmentId: 2,
};

describe("quotePayload", () => {
  test("sends containers with a type and a quantity, and only on FCL", () => {
    expect(quotePayload(state(), context, { isComplete: true, isFcl: true }).containers).toEqual([{ container_id: 1, quantity: 2 }]);
    expect(quotePayload(state(), context, { isComplete: true, isFcl: false }).containers).toEqual([]);
  });

  test("blank text and empty numbers travel as null", () => {
    const payload = quotePayload(state(), context, { isComplete: false, isFcl: false });

    expect(payload).toMatchObject({ is_complete: false, goods_description: null, supplier_name: null, weight_kg: null, fob: null, insurance: 0, packages: 3 });
  });

  test("lines carry their computed quantity, totals and the engine's tax snapshot", () => {
    const line = quotePayload(state(), context, { isComplete: true, isFcl: false }).options[0]!.lines[0]!;

    expect(line).toMatchObject({
      section_id: "1", section_name: "Despacho", concept_id: "100", concept: "Honorario", multiplier_code: "1", quantity: 2,
      unit_sale: 500, cost_total: 1000, sale_total: 1000,
    });
    expect(line.taxes[0]).toMatchObject({ tax_id: "1", applied: true, base_amount: 1000, amount: 160 });
    expect(line.taxes[0]!.definition.code).toBe("IVA");
  });

  test("the note to Pricing travels trimmed, and a blank one travels empty so the saved note is removed", () => {
    expect(quotePayload({ ...state(), pricing_notes: "  Revisar flete  " }, context, { isComplete: true, isFcl: false }).pricing_notes).toBe("Revisar flete");
    expect(quotePayload({ ...state(), pricing_notes: "   " }, context, { isComplete: true, isFcl: false }).pricing_notes).toBe("");
  });

  test("notes are trimmed, empty ones dropped, in main / includes / excludes order", () => {
    expect(quotePayload(state(), context, { isComplete: true, isFcl: false }).notes).toEqual([
      { kind: "MAIN", text: "Principal" },
      { kind: "INCLUDES", text: "Despacho" },
    ]);
  });
});

test("the quote travels with its Aduanas subtype and without services", () => {
  const payload = quotePayload(state(), context, { isComplete: true, isFcl: false });

  expect(payload.aduana_subtype_id).toBe("7");
  expect(payload).not.toHaveProperty("services");
});
