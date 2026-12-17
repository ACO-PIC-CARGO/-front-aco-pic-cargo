import { describe, expect, test } from "vitest";
import type { AduanaInstructivoData } from "@/types/aduanaQuote";
import { approvalBlocker, instructivoPrintPayload, validityDaysLeftWhenShort } from "../aduanaQuoteApproval";
import { savedQuote, savedTax } from "./savedQuoteFixture";

const TODAY = "2026-12-06";
const data: AduanaInstructivoData = {
  client_document: "20123456789",
  client_address: "Av. Siempre Viva 742",
  client_email: null,
  id_house: 7758,
  code_house: "2026HBL007758",
  id_master: 3831,
  code_master: "2026-00042",
  master_folder: null,
};

const usedOption = (fields: Record<string, unknown> = {}) => ({
  number: 1, valid_until: "2026-12-31", transit_days: 30, selected: true, goods_taxes: [],
  lines: [
    {
      section_id: 1, section_name: "Despacho", concept_id: null, concept: "Honorario", provider_id: null, provider: null, multiplier_code: "1",
      quantity: 1, unit_cost: 0, unit_sale: 150, minimum: 0, use_minimum: false, cost_total: 0, sale_total: 150, taxes: [],
    },
    {
      section_id: 2, section_name: "Almacén", concept_id: null, concept: "Almacenaje", provider_id: 33, provider: "ALMACÉN SAC", multiplier_code: "1",
      quantity: 1, unit_cost: 80, unit_sale: 100, minimum: 0, use_minimum: false, cost_total: 80, sale_total: 100, taxes: [],
    },
    {
      section_id: 1, section_name: "Despacho", concept_id: null, concept: "Gasto sin proveedor", provider_id: null, provider: null, multiplier_code: "1",
      quantity: 1, unit_cost: 20, unit_sale: 0, minimum: 0, use_minimum: false, cost_total: 20, sale_total: 0, taxes: [],
    },
  ],
  ...fields,
});

describe("when an Aduanas quote cannot be approved", () => {
  test.each([
    ["it is already approved", { approved_at: "2026-12-05T10:00:00Z" }, "Esta cotización ya fue aprobada."],
    ["it is a draft", { is_complete: false }, "Completa la cotización antes de aprobarla."],
    ["no option is used", { options: [usedOption({ selected: false })] }, "Marca una sola opción con «Usar» para aprobarla."],
    ["two options are used", { options: [usedOption(), usedOption({ number: 2 })] }, "Marca una sola opción con «Usar» para aprobarla."],
    ["its validity ended", { options: [usedOption({ valid_until: "2026-12-05" })] }, "La validez de la opción 1 venció. Actualízala antes de aprobar."],
  ])("%s", (_case, fields, message) => {
    expect(approvalBlocker(savedQuote({ approved_at: null, ...fields } as never), TODAY)).toBe(message);
  });

  test("a complete quote with one valid used option can be approved, even on its last valid day", () => {
    expect(approvalBlocker(savedQuote({ approved_at: null, options: [usedOption({ valid_until: TODAY })] } as never), TODAY)).toBeNull();
  });
});

describe("the short-validity warning", () => {
  test.each([
    [TODAY, 1],
    ["2026-12-09", 4],
    ["2026-12-20", 15],
    ["2026-12-21", null],
  ])("an option valid until %s leaves %s days to warn about", (validUntil, days) => {
    expect(validityDaysLeftWhenShort(validUntil, TODAY)).toBe(days);
  });
});

describe("the printed instructivo of the used option", () => {
  const quote = savedQuote({
    approved_at: "2026-12-06T10:00:00Z",
    options: [usedOption({ goods_taxes: [savedTax({ code: "ADV", rate: 6, amount: 60 }), savedTax({ code: "IVA", applied: false, amount: 99 })] })],
  } as never);

  test("lists the costs with a provider, the sales and the applied taxes, each with its total", () => {
    const payload = instructivoPrintPayload(quote, data);

    expect(payload.listCostosInstructivo).toEqual([
      { proveedor: "ALMACÉN SAC", service: "Almacenaje", total: "US$80.00" },
      { proveedor: "TOTAL", service: "", total: "US$80.00" },
    ]);
    expect(payload.listIngresosInstructivo).toEqual([
      { descripcion: "Honorario", service: "Honorario", igv: "US$0.00", total: "US$150.00" },
      { descripcion: "Almacenaje", service: "Almacenaje", igv: "US$0.00", total: "US$100.00" },
      { descripcion: "TOTAL", service: "", igv: "US$0.00", total: "US$250.00" },
    ]);
    expect(payload.listImpuestosInstructivo).toEqual([
      { name: "ADV 16%", percentage: "6%", valor: "US$60.00" },
      { name: "TOTAL", percentage: "", valor: "US$60.00" },
    ]);
    expect(payload).toMatchObject({ totalIngresos: "US$250.00", totalCostos: "US$80.00", profit: "US$170.00", nro_propuesta: 1 });
  });

  test("carries the quote's code, client and expediente", () => {
    expect(instructivoPrintPayload(quote, data)).toMatchObject({
      id_quote: 50,
      expediente: "COTIZACIÓN 12-A",
      nombre: "CLIENTE SA",
      ruc: "20123456789",
      direccion: "Av. Siempre Viva 742",
      code_master: "2026-00042",
      code_house: "2026HBL007758",
      status: "Aprobado",
      aprobadoflag: true,
      listServiciosInstructivo: [
        { name: "Despacho", status: "SI" },
        { name: "Almacén", status: "SI" },
      ],
    });
  });
});
