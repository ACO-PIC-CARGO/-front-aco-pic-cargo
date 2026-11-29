import type { SavedLine, SavedQuote, SavedTax } from "@/types/aduanaQuote";

export const savedTax = (fields: Partial<SavedTax> & { code: string; component?: "FOB" | "LINE_AMOUNT" }): SavedTax => {
  const { code, component = "FOB", ...rest } = fields;
  return {
    tax_id: 7,
    definition: {
      id: 7, code, name: `${code} 16%`, scope: "GOODS", effect: "ADD", calc: "PERCENT", rate: 16, inclusive: false, amount: null,
      unit: null, default_quantity: null, minimum: 0, sequence: 10, rate_editable: true,
      base: [{ component, ref_tax_id: null }],
    },
    applied: true, rate: null, quantity: null, manual_amount: null, base_amount: 1000, amount: 160,
    formula: "16% × 1,000.00 (FOB) = 160.00",
    ...rest,
  };
};

const line = (fields: Partial<SavedLine>): SavedLine => ({
  service_id: 1, predefined_cost_id: 100, concept: "Honorario", billing_nature: "AGENT_FEE", provider_id: null, provider: null,
  basis: "QUANTITY", multiplier_code: null, quantity_unit: "trámite", included_lines: null, quantity: 2, unit_cost: 10,
  unit_sale: 500, minimum: 0, use_minimum: false, cost_total: 20, sale_total: 1000, taxes: [],
  ...fields,
});

/** Option 1 is not used. Option 2 has a multiplier line whose saved quantity (3) differs from today's catalog. */
export const savedQuote = (fields: Partial<SavedQuote> = {}): SavedQuote => ({
  id: 50, number: 12, is_complete: true, created_on: "2026-11-20", updated_at: "2026-11-20T10:00:00.123456-05:00",
  status_id: 3, status: "COTIZADO", priority_id: 4, priority: "URGENTE", priority_color: "#ff0000",
  marketing_id: 1, marketing: "REFERIDO", client_id: 7, client: "CLIENTE SA", client_phone: "+52999",
  seller_id: null, seller: null, pricing_user_id: 9, pricing_user: "ANA PRICING",
  modality_id: 1, modality: "IMPORTACIÓN", modality_code: "I", shipment_id: 2, shipment: "MARÍTIMO / LCL", shipment_code: "LCL",
  shipment_subtype_id: 5, shipment_subtype: "INDIVIDUAL", incoterm_id: 6, incoterm: "FOB", incoterm_description: "FREE ON BOARD",
  regime_id: 8, regime: "DEFINITIVO", port_origin_id: 10, port_origin: "CHINA-NINGBO", port_destination_id: 20,
  port_destination: "MEXICO-PROGRESO",
  packages: 3, weight_kg: 120.5, volume_m3: 1.5, tariff_lines: 2, dangerous_goods: null, goods_description: "Repuestos",
  fob: 1000, freight: null, insurance: null, supplier_name: null, supplier_phone: null, supplier_address: null,
  containers: [],
  multipliers: [],
  services: [
    { service_id: 1, name: "Despacho", position: 1, included: true },
    { service_id: 2, name: "Almacén", position: 2, included: false },
  ],
  options: [
    { number: 1, valid_until: "2026-12-01", transit_days: 30, selected: false, lines: [line({})], goods_taxes: [] },
    {
      number: 2, valid_until: "2026-12-04", transit_days: null, selected: true,
      lines: [
        line({
          concept: "Comisión", provider_id: 33, provider: "AGENTE SAC", basis: "MULTIPLIER", multiplier_code: "1",
          quantity_unit: null, quantity: 3, unit_cost: 10, unit_sale: 100, cost_total: 30, sale_total: 300,
          taxes: [savedTax({ code: "IVA", component: "LINE_AMOUNT", base_amount: 300, amount: 49, formula: "16% × 300.00 = 49.00" })],
        }),
      ],
      goods_taxes: [savedTax({ code: "ADV", rate: 12, manual_amount: 90, amount: 90, formula: "Monto manual" })],
    },
  ],
  notes: [
    { kind: "MAIN", text: "Primera" },
    { kind: "MAIN", text: "Segunda" },
    { kind: "EXCLUDES", text: "Almacén" },
  ],
  ...fields,
});
