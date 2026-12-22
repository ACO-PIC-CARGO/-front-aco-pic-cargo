import { describe, expect, test } from "vitest";
import { adValoremProblem, cargoProblem, completeProblem, routeKeyOf, valuesProblem } from "@/components/folderAduanaQuote/aduanaQuoteRules";
import { manualTax, newOption } from "@/components/folderAduanaQuote/aduanaQuoteLines";
import type { QuoteCargo, QuoteHeader, QuoteLine, QuoteOption } from "@/types/aduanaQuote";

const TODAY = "2026-11-27";
const cargo = (fields: Partial<QuoteCargo> = {}): QuoteCargo => ({
  containers: [], packages: 1, weight_kg: 10, volume_m3: 1, fob: null, freight: null, insurance: null, ...fields,
});
const line = (fields: Partial<QuoteLine> = {}): QuoteLine => ({
  key: "l1", section_id: 1, section_name: "Aduana", concept_id: 1, concept: "Honorario", provider_id: null, provider: null,
  multiplier_code: "1", unit_cost: 0, unit_sale: 150, minimum: 0, use_minimum: false, taxes: [], ...fields,
});
const option = (fields: Partial<QuoteOption> = {}): QuoteOption => ({ ...newOption(1, TODAY), lines: [line()], ...fields });
const goods = manualTax({ name: "IVA importación", effect: "ADD", calc: "PERCENT", rate: 16, amount: null, components: ["FOB"] }, "GOODS", 1);

describe("completeProblem", () => {
  test.each([
    [[option({ selected: false })], "Deja al menos una opción marcada con Usar."],
    [[option(), option({ number: 2, lines: [] })], "Agrega al menos un costo a la opción 2 antes de guardar la cotización."],
    [[option(), option({ number: 2, valid_until: "2026-11-26" })], "La vigencia de la opción 2 ya pasó. Elige una fecha desde hoy."],
    [[option({ goods_taxes: [goods] })], "Escribe el FOB, el flete y el seguro: los necesita IVA importación."],
    [[option({ lines: [line({ concept: "Comisión", multiplier_code: "15" })] })], "Escribe el FOB, el flete y el seguro: los necesita Comisión."],
  ])("%#: refuses with the matching message", (options, message) => {
    expect(completeProblem(options, cargo(), TODAY)).toBe(message);
  });

  test("passes when the CIF is captured, a goods tax is off, or the needing option is unselected", () => {
    expect(completeProblem([option({ goods_taxes: [goods] })], cargo({ fob: 1000, freight: 0, insurance: 0 }), TODAY)).toBeNull();
    expect(completeProblem([option({ goods_taxes: [{ ...goods, applied: false }] })], cargo(), TODAY)).toBeNull();
    expect(completeProblem([option(), option({ number: 2, selected: false, goods_taxes: [goods] })], cargo(), TODAY)).toBeNull();
  });
});

describe("valuesProblem", () => {
  test("refuses a negative cargo value, line price or tax override", () => {
    const negative = "Los montos, cantidades y tasas no pueden ser negativos.";
    expect(valuesProblem([option()], cargo({ fob: -1 }))).toBe(negative);
    expect(valuesProblem([option({ lines: [line({ unit_sale: "-5" })] })], cargo())).toBe(negative);
    expect(valuesProblem([option({ goods_taxes: [{ ...goods, manual_amount: -2 }] })], cargo())).toBe(negative);
    expect(valuesProblem([option()], cargo())).toBeNull();
  });

  test("names the option whose transit days have decimals or whose validity is missing; empty transit days are fine", () => {
    expect(valuesProblem([option(), option({ number: 2, transit_days: "3.5" })], cargo())).toBe(
      "El tiempo de tránsito de la opción 2 debe ser un número entero de días.",
    );
    expect(valuesProblem([option(), option({ number: 2, valid_until: "" })], cargo())).toBe("Elige la vigencia de la opción 2.");
    expect(valuesProblem([option({ transit_days: "" })], cargo())).toBeNull();
  });
});

describe("a cost without a concept", () => {
  test("blocks the save and names its option", () => {
    const blank = option({ number: 2, lines: [line(), line({ key: "l2", concept: "  " })] });

    expect(valuesProblem([option(), blank], cargo())).toBe("Escribe el concepto de todos los costos de la opción 2.");
  });
});

describe("cargoProblem", () => {
  test.each([
    [{}, true],
    [{ packages: "12", weight_kg: "850", volume_m3: "4.2" }, true],
    [{ packages: null, weight_kg: null, volume_m3: null }, false],
    [{ packages: 1.5 }, false],
    [{ weight_kg: 0 }, false],
    [{ volume_m3: -1 }, false],
  ])("%#: loose cargo needs whole packages, weight and volume", (fields, canContinue) => {
    expect(cargoProblem(cargo(fields), false) === null).toBe(canContinue);
  });

  test("FCL needs a container and ignores packages", () => {
    const empty = { packages: null, weight_kg: null, volume_m3: null };

    expect(cargoProblem(cargo(empty), true)).not.toBeNull();
    expect(cargoProblem(cargo({ ...empty, containers: [{ container_id: 1, quantity: 2 }] }), true)).toBeNull();
  });
});

describe("routeKeyOf", () => {
  const header = {
    aduana_subtype_id: "7", modality_id: 1, shipment_id: 2, incoterm_id: 9, port_origin_id: 10, port_destination_id: 20, regime_id: "5",
  } as QuoteHeader;

  test("the Aduanas subtype and the direction decide the catalog lines; shipment, incoterm, ports and regime do not", () => {
    expect(routeKeyOf(header)).not.toBe(routeKeyOf({ ...header, aduana_subtype_id: "8" }));
    expect(routeKeyOf(header)).not.toBe(routeKeyOf({ ...header, modality_id: 2 }));
    const otherRoute: QuoteHeader = { ...header, shipment_id: 3, incoterm_id: 10, port_origin_id: 11, port_destination_id: 21, regime_id: 6 };
    expect(routeKeyOf(header)).toBe(routeKeyOf(otherRoute));
    expect(routeKeyOf(header)).toBe(routeKeyOf({ ...header, aduana_subtype_id: 7 }));
  });
});

describe("adValoremProblem", () => {
  const CAPTURE = { id: 5, ruta: "uploads/sunat.pdf", name: "sunat.pdf" };
  const withTaxes = [option({ goods_taxes: [goods] })];

  test.each([
    ["not answered", { exonera: null, partida: "", captura: null }, false],
    ["no", { exonera: false, partida: "", captura: null }, true],
    ["yes with its proof", { exonera: true, partida: "8471.30", captura: CAPTURE }, true],
    ["yes without the tariff line", { exonera: true, partida: "  ", captura: CAPTURE }, false],
    ["yes without the capture", { exonera: true, partida: "8471.30", captura: null }, false],
  ])("a quote with customs taxes, %s", (_, answer, canSave) => {
    expect(adValoremProblem(withTaxes, answer) === null).toBe(canSave);
  });

  test("a quote without customs taxes in the options it uses has nothing to answer", () => {
    const unanswered = { exonera: null, partida: "", captura: null };

    expect(adValoremProblem([option()], unanswered)).toBeNull();
    expect(adValoremProblem([option(), option({ number: 2, selected: false, goods_taxes: [goods] })], unanswered)).toBeNull();
  });

  test("unchecking the tax because it is exempt still asks for the certificate", () => {
    expect(adValoremProblem([option({ goods_taxes: [{ ...goods, applied: false }] })], { exonera: null, partida: "", captura: null })).not.toBeNull();
  });
});
