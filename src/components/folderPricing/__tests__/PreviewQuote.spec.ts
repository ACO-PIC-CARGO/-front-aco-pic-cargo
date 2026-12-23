import { beforeEach, expect, test, vi } from "vitest";
import { shallowMount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import PreviewQuote from "@/components/folderPricing/PreviewQuote.vue";
import { usePricingStore } from "@/stores/pricing";
import type { DatosPrevisualizacion } from "@/types/cotizacion";

vi.mock("@/api/http", () => ({ default: Object.assign(vi.fn(), { post: vi.fn() }) }));
vi.mock("/img/svg/sunat.svg", () => ({ default: "sunat.svg" }));
vi.mock("@/router", () => ({ default: { push: vi.fn(), currentRoute: { value: { params: {} } } } }));

const option = { listServices: [], listNotasQuote: [], impuesto: [], datosLocales: [], totalLocales: "0" };

beforeEach(() => {
  setActivePinia(createPinia());
  const pricing = usePricingStore();
  pricing.nro_quote = "45-A";
  pricing.datosPrincipales = { descripcioncarga: "MUEBLES", idtipocarga: 3 };
  pricing.listShipment = [{ id: 3, code: "LCL", embarque: "LCL" }];
});

const sheetOf = (data: DatosPrevisualizacion) =>
  shallowMount(PreviewQuote, { props: { data, index: 1 }, global: { stubs: { "v-icon": true } } }).text();

test("a preview that carries its own quote shows that quote, whatever quote the Pricing store holds", () => {
  const sheet = sheetOf({
    OpcionesSelecciondas: [option],
    contenedor: [{ name: "40HC", valor: 2 }],
    nro_quote: "14779",
    datosCarga: { descripcioncarga: "zapatos", idtipocarga: 9 },
    esFCL: true,
  });

  expect(sheet).toContain("14779");
  expect(sheet).toContain("ZAPATOS");
  expect(sheet).toContain("2x40HC");
  expect(sheet).not.toContain("MUEBLES");
});

test("a unified preview gives the Aduanas services and taxes once each, never added up apart from the grand total", () => {
  const aduanaConsolidada = {
    option_number: 1, valid_until: "2026-12-31", sale: 300, concept_taxes: 0, goods_taxes: 110, total: 410,
    sections: [{ name: "Agenciamiento", total: 300, lines: [{ concept: "Comisión", quantity: 1, unit_sale: 300, sale_total: 300, multiplier_code: "1" }] }],
    taxes: [{ name: "Ad Valorem", formula: "6%", amount: 110 }],
  };
  const sheet = sheetOf({ OpcionesSelecciondas: [{ ...option, aduanaConsolidada, total: "610" }], aduanaCode: "11-A" });

  expect(sheet).toContain("300.00");
  expect(sheet).toContain("110.00");
  expect(sheet).toContain("610.00");
  expect(sheet).not.toContain("410.00");
});

test.each(["TOTAL", "DETALLE", "AGRUPADO"])("the %s unified preview totals freight and Aduanas after the services tax and before the goods taxes", (tipo) => {
  const aduanaConsolidada = {
    option_number: 1, valid_until: "2026-12-31", sale: 300, concept_taxes: 0, goods_taxes: 110, total: 410, sections: [],
    taxes: [{ name: "Ad Valorem", formula: "6%", amount: 110 }],
  };
  const unified = sheetOf({
    OpcionesSelecciondas: [{ ...option, aduanaConsolidada, totalServicios: "200", totalImpuestosIGV: "36", totalFleteAduana: "536", total: "646" }], tipo, nameEmpresa: "ACME",
  });

  expect(unified).toMatch(/Total Flete y Gastos de Origen\s*US\$200\.00.*US\$300\.00.*US\$36\.00.*Total Servicios Flete y Aduana\s*US\$536\.00.*US\$110\.00.*US\$646\.00/s);
  expect(unified).not.toContain("Total servicios de ACME");
});

test("a quote that is not unified keeps the company's services total and has no freight and Aduanas one", () => {
  const sheet = sheetOf({ OpcionesSelecciondas: [{ ...option, totalServicios: "200", totalFleteAduana: null }], nameEmpresa: "ACME" });

  expect(sheet).toMatch(/Total servicios de ACME\s*US\$200\.00/);
  expect(sheet).not.toContain("Total Servicios Flete y Aduana");
});

test("the Aduanas quote is named beside the Pricing number only once its services are in the preview", () => {
  const aduanaConsolidada = { option_number: 1, valid_until: "2026-12-31", sale: 0, concept_taxes: 0, goods_taxes: 0, total: 0, sections: [], taxes: [] };

  expect(sheetOf({ OpcionesSelecciondas: [{ ...option, aduanaConsolidada }], nro_quote: "14779", aduanaCode: "11-A" })).toMatch(/14779\s*\+ Aduana\s*11-A/);
  expect(sheetOf({ OpcionesSelecciondas: [option], nro_quote: "14779" })).not.toContain("+ Aduana");
});

test("a block with a single service gives only its total; with more than one, each service is priced", () => {
  const section = (name: string, total: number) => ({ name, total, lines: [{ concept: name, quantity: 1, unit_sale: total, sale_total: total, multiplier_code: "1" }] });
  const block = (...sections: ReturnType<typeof section>[]) => ({
    option_number: 1, valid_until: "2026-12-31", concept_taxes: 0, goods_taxes: 0, taxes: [], sections,
    sale: sections.reduce((sum, { total }) => sum + total, 0), total: 0,
  });
  const sheet = (aduanaConsolidada: ReturnType<typeof block>, services: object) =>
    sheetOf({ OpcionesSelecciondas: [{ ...option, ...services, aduanaConsolidada, total: "999" }], tipo: "TOTAL" });
  const local = { datosLocales: [{ name: "SEGURO", valor: "0" }], totalLocales: "95", totalServicios: "95" };

  const lone = sheet(block(section("Aduana", 2000)), local);
  expect(lone.match(/2,000\.00/g)).toHaveLength(1);
  expect(lone.match(/95\.00/g)).toHaveLength(1);

  const several = sheet(block(section("Aduana", 2000), section("Almacén", 300)), {
    ...local, datosFlete: [{ name: "FLETE", valor: "0" }], totalFlete: "400", totalServicios: "495",
  });
  for (const amount of ["2,000.00", "300.00", "2,300.00", "95.00", "400.00", "495.00"]) expect(several).toContain(amount);
});

test("a preview built on Pricing's screen still reads the quote the store holds", () => {
  const sheet = sheetOf({ OpcionesSelecciondas: [option] });

  expect(sheet).toContain("45-A");
  expect(sheet).toContain("MUEBLES");
});
