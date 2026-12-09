import { describe, expect, test } from "vitest";
import { cargoProblem, completeProblem, routeKeyOf, valuesProblem } from "@/components/folderAduanaQuote/aduanaQuoteRules";
import { manualTax, newOption } from "@/components/folderAduanaQuote/aduanaQuoteLines";
import type { QuoteCargo, QuoteHeader, QuoteLine, QuoteOption } from "@/types/aduanaQuote";

const TODAY = "2026-11-27";
const cargo = (fields: Partial<QuoteCargo> = {}): QuoteCargo => ({
  containers: [], packages: 1, weight_kg: 10, volume_m3: 1, fob: null, freight: null, insurance: null, ...fields,
});
const line = (fields: Partial<QuoteLine> = {}): QuoteLine => ({
  key: "l1", service_id: 1, predefined_cost_id: null, concept: "Honorario", provider_id: null, provider: null,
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
  const PIECES = "Ingresa bultos, peso y volumen y pulsa AGREGAR antes de continuar.";

  test.each([
    [{}, null],
    [{ packages: "12", weight_kg: "850", volume_m3: "4.2" }, null],
    [{ packages: null, weight_kg: null, volume_m3: null }, PIECES],
    [{ packages: 1.5 }, PIECES],
    [{ weight_kg: 0 }, PIECES],
    [{ volume_m3: -1 }, PIECES],
  ])("%#: loose cargo needs whole packages, weight and volume", (fields, expected) => {
    expect(cargoProblem(cargo(fields), false)).toBe(expected);
  });

  test("FCL needs a container and ignores packages", () => {
    const empty = { packages: null, weight_kg: null, volume_m3: null };

    expect(cargoProblem(cargo(empty), true)).toBe(
      "Agrega al menos un contenedor con el botón Agregar Contenedor antes de continuar.",
    );
    expect(cargoProblem(cargo({ ...empty, containers: [{ container_id: 1, quantity: 2 }] }), true)).toBeNull();
  });
});

describe("routeKeyOf", () => {
  const header = { modality_id: 1, shipment_id: 2, incoterm_id: 9, port_origin_id: 10, port_destination_id: 20, regime_id: "5" } as QuoteHeader;

  test("container quantities never change the route; container types do, on FCL only", () => {
    const two = cargo({ containers: [{ container_id: 1, quantity: 2 }] });
    const five = cargo({ containers: [{ container_id: 1, quantity: 5 }] });
    const other = cargo({ containers: [{ container_id: 4, quantity: 2 }] });

    expect(routeKeyOf(header, two, true)).toBe(routeKeyOf(header, five, true));
    expect(routeKeyOf(header, two, true)).not.toBe(routeKeyOf(header, other, true));
    expect(routeKeyOf(header, two, false)).toBe(routeKeyOf(header, other, false));
  });

  test("the incoterm picks the costs, as in Pricing; ports and regime no longer do", () => {
    const route = cargo();

    expect(routeKeyOf(header, route, false)).not.toBe(routeKeyOf({ ...header, incoterm_id: 10 }, route, false));
    expect(routeKeyOf(header, route, false)).toBe(
      routeKeyOf({ ...header, port_origin_id: 11, port_destination_id: 21, regime_id: 6 }, route, false),
    );
  });
});
