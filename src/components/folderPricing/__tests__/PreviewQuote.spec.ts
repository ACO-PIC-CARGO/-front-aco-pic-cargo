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

test("a preview built on Pricing's screen still reads the quote the store holds", () => {
  const sheet = sheetOf({ OpcionesSelecciondas: [option] });

  expect(sheet).toContain("45-A");
  expect(sheet).toContain("MUEBLES");
});
