import { describe, expect, test } from "vitest";
import {
  copyCostForm,
  costFormFrom,
  costsPayload,
  emptyCostForm,
  selectableOptions,
  withCurrentMultiplier,
} from "@/components/Configuracion/Aduanas/aduanaCostRules";
import type { AduanaCostMultiplier, AduanaPredefinedCost } from "@/types/aduanaCatalog";

const ROUTE = { modality_id: 1, shipment_id: 2, incoterm_id: 9 };
const saved: AduanaPredefinedCost = {
  id: "41",
  modality_id: 1,
  shipment_id: 2,
  incoterm_id: 9,
  section: "ALMACEN",
  service_id: "85",
  service: "ALMACEN ADUANERO",
  provider_id: 17,
  provider: "ALMACÉN DEMO SAC",
  multiplier_id: 3,
  multiplier: "M3",
  multiplier_code: "2",
  concept: "Almacenaje",
  price: "15.00",
  use_minimum: true,
  minimum: "30.0000",
  active: false,
};

describe("costsPayload", () => {
  test("sends the route and one row, with a trimmed concept and numbers for its amounts", () => {
    const form = { ...emptyCostForm("ADUANA"), service_id: "85", provider_id: 17, multiplier_id: 3, concept: "  Despacho ", price: "120.5" };

    expect(costsPayload(ROUTE, form)).toEqual({
      ...ROUTE,
      costs: [
        {
          id: null, section: "ADUANA", service_id: "85", provider_id: 17, multiplier_id: 3, concept: "Despacho",
          price: 120.5, use_minimum: false, minimum: null, active: true,
        },
      ],
    });
  });

  test("a blank price travels as null, so the server answers with its own message", () => {
    expect(costsPayload(ROUTE, { ...emptyCostForm("ADUANA"), price: "  " }).costs[0]!.price).toBeNull();
  });

  test("the minimum only travels while the switch is on", () => {
    const form = { ...costFormFrom(saved) };

    expect(costsPayload(ROUTE, form).costs[0]!.minimum).toBe(30);
    expect(costsPayload(ROUTE, { ...form, use_minimum: false }).costs[0]!.minimum).toBeNull();
  });
});

describe("costFormFrom", () => {
  test("opens the amounts as plain numbers, not with the four decimals the column keeps", () => {
    expect(costFormFrom(saved)).toMatchObject({ price: 15, minimum: 30 });
  });
});

describe("copyCostForm", () => {
  test("keeps every value of the saved cost but becomes a new one", () => {
    expect(copyCostForm(saved)).toEqual({ ...costFormFrom(saved), id: null });
  });
});

describe("withCurrentMultiplier", () => {
  const multipliers: AduanaCostMultiplier[] = [{ id: 3, code: 2, name: "M3" }];

  test("adds the cost's own multiplier when the list no longer offers it, so the field shows its name", () => {
    expect(withCurrentMultiplier(multipliers, { multiplier_id: 70, multiplier: "CONTENEDOR VIEJO", multiplier_code: "12" })).toEqual([
      { id: 70, code: 12, name: "CONTENEDOR VIEJO" },
      ...multipliers,
    ]);
  });

  test("leaves the list alone when it has the multiplier or the cost is new", () => {
    expect(withCurrentMultiplier(multipliers, { multiplier_id: 3, multiplier: "M3", multiplier_code: "2" })).toBe(multipliers);
    expect(withCurrentMultiplier(multipliers, null)).toBe(multipliers);
  });
});

describe("selectableOptions", () => {
  test("offers active items plus the one already chosen", () => {
    const items = [
      { id: 1, active: true },
      { id: 2, active: false },
      { id: 3, active: false },
    ];

    expect(selectableOptions(items, "2").map((item) => item.id)).toEqual([1, 2]);
  });
});
