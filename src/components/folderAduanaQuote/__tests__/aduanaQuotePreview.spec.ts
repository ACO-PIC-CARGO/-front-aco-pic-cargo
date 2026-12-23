import { describe, expect, test } from "vitest";
import { lineFromConcept, newOption, quoteTaxFrom } from "@/components/folderAduanaQuote/aduanaQuoteLines";
import { quotePreview, serviceRows, type PreviewCompany, type PreviewSource } from "@/components/folderAduanaQuote/aduanaQuotePreview";
import type { AduanaTax } from "@/types/aduanaCatalog";
import type { QuoteCargo, QuoteHeader, QuoteLine, QuoteOption, QuoteSection } from "@/types/aduanaQuote";

const TODAY = "2026-12-04";
const UNIT_COST = 777.77;
const COMPANY: PreviewCompany = { name: "PIC CARGO", logo: null, document: "20100", address: "Av. Sur 1", phone: "999", peru: false };

const tax = (fields: Partial<AduanaTax> = {}): AduanaTax => ({
  id: "3", code: "IGV", name: "IGV 16%", scope: "GOODS", effect: "ADD", calc: "PERCENT", rate: "16", inclusive: false,
  amount: null, unit: null, default_quantity: null, minimum: "0", sequence: 10, rate_editable: false, applies_by_default: true,
  suggested_nature: null, modality_id: null, modality: null, regime_id: null, regime: null,
  base: [{ component: "FOB", ref_tax_id: null }, { component: "FREIGHT", ref_tax_id: null }, { component: "INSURANCE", ref_tax_id: null }],
  in_use: false, active: true, created_at: null, updated_at: null,
  ...fields,
});
const IGV = tax();
const DTA = tax({ id: "4", code: "DTA", name: "DTA fijo", calc: "FIXED", amount: "300", applies_by_default: false, base: [] });

const line = (section: string, concept: string, unitSale: number, multiplierCode = "1"): QuoteLine => ({
  ...lineFromConcept({
    id: concept, section_id: section, section, concept, multiplier_code: multiplierCode, cost: unitSale, minimum: 0, use_minimum: false,
  }),
  provider_id: 5,
  provider: "PROVEEDOR SA",
  unit_cost: UNIT_COST,
});

const cargo: QuoteCargo = { containers: [], packages: 2, weight_kg: 500, volume_m3: 4, fob: 10000, freight: 1000, insurance: 50 };
const sections: QuoteSection[] = [
  { section_id: "Despacho", name: "Despacho" },
  { section_id: "Almacenaje", name: "Almacenaje" },
  { section_id: "Transporte", name: "Transporte" },
];
const header: QuoteHeader = {
  status_id: 1, priority_id: null, marketing_id: null, client_id: 7, client_name: "CLIENTE SA", client_phone: "+52 999",
  seller_id: 4, pricing_user_id: null, modality_id: 1, shipment_id: 3, shipment_subtype_id: 5, incoterm_id: 6, regime_id: null,
  aduana_subtype_id: 7, port_origin_id: 10, port_destination_id: 20, dangerous_goods: false, goods_description: "Repuestos", supplier_name: "",
  supplier_phone: "", supplier_address: "",
};
const option = (fields: Partial<QuoteOption> = {}): QuoteOption => ({
  ...newOption(1, TODAY),
  lines: [line("Despacho", "Honorario", 500), line("Despacho", "Por m3", 25, "2")],
  goods_taxes: [quoteTaxFrom(IGV), quoteTaxFrom(DTA)],
  ...fields,
});

const source = (fields: Partial<PreviewSource> = {}): PreviewSource => ({
  header,
  cargo,
  sections,
  options: [option()],
  notes: { MAIN: ["Tarifa sujeta a cambios"], INCLUDES: ["Despacho"], EXCLUDES: ["Almacenaje"] },
  context: { cargo, multipliers: [], shipmentId: 3 },
  fcl: false,
  saved: null,
  people: [{ id: 4, nombrecompleto: "ANA VENTAS" }],
  modalities: [{ id: 1, name: "IMPORTACIÓN" }],
  shipments: [{ id: 3, embarque: "MARÍTIMO / LCL" }],
  incoterms: [{ id: 6, name: "FOB", description: "FREE ON BOARD" }],
  containerTypes: [{ id: 9, name: "40HC" }],
  portsOrigin: [{ id_port: 10, name: "CHINA-NINGBO" }],
  portsDestination: [{ id_port: 20, name: "MEXICO-PROGRESO" }],
  ...fields,
});
const preview = (fields: Partial<PreviewSource> = {}) => quotePreview(source(fields), { company: COMPANY, subtypes: [], today: TODAY });

describe("quotePreview", () => {
  test("shows only the options marked as used, in their order", () => {
    const options = [option({ number: 1, selected: false }), option({ number: 2, selected: true }), option({ number: 3, selected: true })];

    expect(preview({ options }).options.map((item) => item.number)).toEqual([2, 3]);
  });

  test("groups the sales by section, in the sections' order, and skips sections without lines", () => {
    const options = [option({ lines: [line("Almacenaje", "Bodega", 80), line("Despacho", "Honorario", 500)] })];

    expect(preview({ options }).options[0]!.sections.map((section) => section.name)).toEqual(["Despacho", "Almacenaje"]);
  });

  test("each sale line carries its quantity, unit sale and total from the quote's multipliers", () => {
    const [section] = preview().options[0]!.sections;

    expect(section).toEqual({
      name: "Despacho",
      total: 600,
      lines: [
        { concept: "Honorario", quantity: 1, unitSale: 500, saleTotal: 500, percent: false },
        { concept: "Por m3", quantity: 4, unitSale: 25, saleTotal: 100, percent: false },
      ],
    });
  });

  test("lists only the applied customs taxes and adds them to the sale for the total to pay", () => {
    const [first] = preview().options;

    expect(first!.taxes).toEqual([{ name: "IGV 16%", formula: "16% × 11,050.00 (CIF) = 1,768.00", amount: 1768 }]);
    expect(first!.sale).toBe(600);
    expect(first!.goodsTaxes).toBe(1768);
    expect(first!.total).toBe(2368);
  });

  test("a tax applied by hand joins the list and the total", () => {
    const options = [option({ goods_taxes: [quoteTaxFrom(IGV), { ...quoteTaxFrom(DTA), applied: true }] })];

    const [first] = preview({ options }).options;

    expect(first!.taxes.map((item) => item.name)).toEqual(["IGV 16%", "DTA fijo"]);
    expect(first!.total).toBe(600 + 1768 + 300);
  });

  test("groups the notes by kind, trimmed, and drops the blank ones", () => {
    const notes = { MAIN: ["  Tarifa sujeta a cambios ", " "], INCLUDES: ["", "Despacho"], EXCLUDES: ["Almacenaje", "\n"] };

    expect(preview({ notes }).notes).toEqual({ MAIN: ["Tarifa sujeta a cambios"], INCLUDES: ["Despacho"], EXCLUDES: ["Almacenaje"] });
  });

  test("never carries costs, providers or profit to the client", () => {
    const text = JSON.stringify(preview());

    expect(text).not.toContain(String(UNIT_COST));
    expect(text).not.toContain("PROVEEDOR");
    expect(text).not.toMatch(/cost|profit|provider/i);
  });

  test("an unsaved quote reads as a draft dated today; a saved one shows its number and date", () => {
    expect(preview()).toMatchObject({ number: "Borrador", date: TODAY });
    expect(preview({ saved: { number: 12, created_on: "2026-11-20" } })).toMatchObject({ number: "12", date: "2026-11-20" });
  });

  test("names the client, seller and route from the quote's catalogs", () => {
    expect(preview()).toMatchObject({
      client: "CLIENTE SA",
      clientPhone: "+52 999",
      seller: "ANA VENTAS",
      modality: "IMPORTACIÓN",
      shipment: "MARÍTIMO / LCL",
      incoterm: "FOB - FREE ON BOARD",
      origin: "CHINA-NINGBO",
      destination: "MEXICO-PROGRESO",
    });
  });

  test("a full container load lists its containers instead of packages, weight and volume", () => {
    const fclCargo = { ...cargo, containers: [{ container_id: 9, quantity: 2 }] };

    expect(preview({ fcl: true, cargo: fclCargo }).containers).toBe("2 x 40HC");
    expect(preview().containers).toBeNull();
  });
});

describe("serviceRows", () => {
  const sold = () =>
    preview({
      options: [option({ lines: [line("Despacho", "Honorario", 500), line("Despacho", "Por m3", 25, "2"), line("Almacenaje", "Bodega", 80)] })],
    }).options[0]!;

  test("Costo detallado por cada item prices every concept on its own, with its quantity and unit sale", () => {
    expect(serviceRows(sold(), "DETALLE")).toEqual([
      { name: "Honorario", concepts: null, detail: { concept: "Honorario", quantity: 1, unitSale: 500, saleTotal: 500, percent: false }, amount: 500 },
      { name: "Por m3", concepts: null, detail: { concept: "Por m3", quantity: 4, unitSale: 25, saleTotal: 100, percent: false }, amount: 100 },
      { name: "Bodega", concepts: null, detail: { concept: "Bodega", quantity: 1, unitSale: 80, saleTotal: 80, percent: false }, amount: 80 },
    ]);
  });

  test("Totales por servicios gives one total per section and names its concepts without pricing them", () => {
    expect(serviceRows(sold(), "TOTAL")).toEqual([
      { name: "Despacho", concepts: "Honorario, Por m3", detail: null, amount: 600 },
      { name: "Almacenaje", concepts: "Bodega", detail: null, amount: 80 },
    ]);
  });

  test("a single section is not priced, since the block's total says the same", () => {
    const single = preview({ options: [option({ lines: [line("Despacho", "Honorario", 500), line("Despacho", "Por m3", 25, "2")] })] }).options[0]!;

    expect(serviceRows(single, "TOTAL")).toEqual([{ name: "Despacho", concepts: "Honorario, Por m3", detail: null, amount: null }]);
    expect(serviceRows(single, "DETALLE").map((row) => row.amount)).toEqual([500, 100]);
  });

  test("the total without breakdown names every concept and prices none of them", () => {
    expect(serviceRows(sold(), "AGRUPADO")).toEqual([
      { name: "Honorario", concepts: null, detail: null, amount: null },
      { name: "Por m3", concepts: null, detail: null, amount: null },
      { name: "Bodega", concepts: null, detail: null, amount: null },
    ]);
  });
});
