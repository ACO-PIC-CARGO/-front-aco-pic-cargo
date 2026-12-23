import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import type { VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import type { Component } from "vue";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import EgresosControlGastos from "@/components/folderBilling/EgresosControlGastos.vue";
import FrmControlGastosComponent from "@/components/folderBilling/FrmControlGastosComponent.vue";
import IngresosControlGastos from "@/components/folderBilling/IngresosControlGastos.vue";
import { useControlGastosStore } from "@/stores/controlGastos";
import { accepted, httpMock } from "@/stores/__tests__/catalogHttp";

vi.mock("@/api/http", () => ({ default: Object.assign(vi.fn(), { get: vi.fn().mockResolvedValue({ data: { estadoflag: true, data: [] } }) }) }));
vi.mock("@/router", () => ({ default: { push: vi.fn() } }));
vi.mock("vue-router", () => ({
  useRouter: () => ({ push: vi.fn(), resolve: vi.fn() }),
  useRoute: () => ({ name: "verControlGasto", params: { id: "5", id_branch: "7" } }),
}));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn().mockResolvedValue({}) } }));
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Object.defineProperty(window, "visualViewport", {
  value: { width: 1024, height: 768, addEventListener() {}, removeEventListener() {} },
  configurable: true,
});
vi.setConfig({ testTimeout: 30000 });

const row = (id: number, concepto: string, total: number, fields = {}) => ({
  id, concepto, monto_pr: total, igv_pr: 0, total_pr: total, monto_op: 0, igv_op: 0, total_op: 0, acronym: "USD", pagado: 0, statusadmin: 0,
  facturado: false, section_name: null, origin: "PRICING", ...fields,
});
const aduana = (id: number, section_name: string, concepto: string, total: number, fields = {}) =>
  row(id, concepto, total, { section_name, origin: "ADUANA", ...fields });

const PRICING_HOUSE = {
  id_house: 1, id_orders: 41, id_correlativo: 1, consigner: "ACME", id_quote: 900, quote: "COT-900", origin: "PRICING", aduana_quote: null, goods_taxes: [],
  unified_with: { quote: "COT-11-A", here: true }, total_total_pr_ingresos: 500, total_total_op_ingresos: 0, ingresos: [row(1, "FLETE", 500)],
};
const ADUANA_HOUSE = {
  ...PRICING_HOUSE, id_house: 2, id_orders: 42, id_quote: null, quote: "COT-11-A", origin: "ADUANA", aduana_quote: "COT-11-A",
  unified_with: { quote: "COT-900", here: true }, goods_taxes: [{ name: "Ad valorem 6%", amount: 60 }, { name: "IGV 16%", amount: 170 }],
  total_total_pr_ingresos: 290, ingresos: [aduana(2, "Aduana", "COMISIÓN", 180), aduana(3, "Almacén", "ALMACENAJE", 110)],
};
const PROVIDER = {
  id_proveedor: 8, id_master: 5, id_correlativo: 1, nombre_proveedor: "Naviera(8) - 0001", docs: 0, solicitudes: 0, cuotas: [],
  total_total_pr: 420, total_total_op: 0, monto_pagar_op: 0,
  detalle: [row(11, "Flete marítimo", 300, { id_house: 1, consigner: "ACME" }), aduana(12, "Aduana", "Comisión agente", 120, { id_house: 2, consigner: "ACME" })],
};
const NO_PROVIDER = {
  ...PROVIDER, id_proveedor: null, nombre_proveedor: "Sin proveedor", total_total_pr: 25,
  detalle: [aduana(13, "Almacén", "Montacarga", 25, { id_house: 2, consigner: "ACME" })],
};

let wrapper: VueWrapper | undefined;
let houses: object[] = [];
let providers: object[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = "";
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 7, id: 4, departamento: 1 }]));
  sessionStorage.setItem(
    "permissions",
    JSON.stringify({ screens: [{ route: "listControlGastos", actions: ["VER", "NUEVO", "COPIAR", "MODIFICAR"] }], controlled: ["listControlGastos"] }),
  );
  httpMock.mockImplementation(async (config) => ({
    data: accepted(
      config.url.includes("control_gastos_listhouses") ? [{ lsthouses: houses }] : config.url.includes("control_gastos_listmaster") ? [{ lsthouses: providers }] : [],
    ),
  }));
});
afterEach(() => wrapper?.unmount());

async function show(component: Component, props: object) {
  const pinia = createPinia();
  setActivePinia(pinia);
  Object.assign(useControlGastosStore(), { master_houses: houses, master_egresos: providers });
  wrapper = mount(component, {
    props,
    global: { plugins: [createVuetify({ components, directives }), pinia], stubs: { SolicitudesPago: true, SolicitudesCobro: true } },
    attachTo: document.body,
  });
  await flushPromises();
}

const click = async (selector: string) => {
  document.body.querySelector<HTMLElement>(selector)!.click();
  await flushPromises();
};
const textOf = (element: Element) => (element.textContent ?? "").replace(/\s+/g, " ").trim();
const conceptRows = () =>
  [...document.body.querySelectorAll(".v-expansion-panel-text tbody tr")].map((row) => [...row.children].map(textOf).join(" ").trim());
const buttons = () => [...document.body.querySelectorAll<HTMLElement>("button")];
const summaryButtons = () => [...document.body.querySelectorAll(".v-expansion-panel-title button")].map(textOf);

test("the incomes of the Aduanas side list each section with its concepts, its subtotal and the total", async () => {
  houses = [PRICING_HOUSE, ADUANA_HOUSE];
  await show(IngresosControlGastos, { master_houses: houses, origin: "ADUANA" });
  await click(".v-expansion-panel-title");

  const rows = conceptRows();
  expect(rows.map((text) => text.replace(/ No$/, "").replace(/ 0\.00.*$/, ""))).toEqual([
    "Aduana", "COMISIÓN 180.00 180.00", "Subtotal Aduana 180.00 180.00",
    "Almacén", "ALMACENAJE 110.00 110.00", "Subtotal Almacén 110.00 110.00",
    "Total 290.00 290.00",
  ]);
});

test("a Pricing house lists its concepts without sections or subtotals", async () => {
  houses = [{ ...PRICING_HOUSE, unified_with: null }];
  await show(IngresosControlGastos, { master_houses: houses });
  await click(".v-expansion-panel-title");

  expect(conceptRows()).toHaveLength(1);
  expect(conceptRows()[0]).toContain("FLETE");
});

test("a provider with costs on both sides shows on each side only its own amount", async () => {
  const totalOn = async (origin: string) => {
    await show(EgresosControlGastos, { master_egresos: [PROVIDER], origin });
    const total = document.body.querySelector('[data-label="Total Pricing"]')!.textContent!.trim();
    wrapper!.unmount();
    return Number(total);
  };

  expect(await totalOn("PRICING")).toBe(300);
  expect(await totalOn("ADUANA")).toBe(120);
});

test("the payment request started on one side still covers the provider's costs of both, since the server sends them together", async () => {
  await show(EgresosControlGastos, { master_egresos: [{ ...PROVIDER, docs: 1 }], origin: "ADUANA" });

  expect(document.body.textContent).toContain("También tiene costos en Pricing");
  buttons().find((button) => textOf(button) === "Solicitar")!.click();
  await flushPromises();

  const requested = [...document.body.querySelectorAll(".solnueva__concepto span:first-child")].map(textOf);
  expect(requested).toEqual(["Flete marítimo", "Comisión agente"]);
});

test("costs without a provider offer no provider actions until each one gets a provider", async () => {
  await show(EgresosControlGastos, { master_egresos: [NO_PROVIDER] });

  expect(document.body.textContent).toContain("Sin proveedor");
  expect(document.body.textContent).toContain("Edita cada concepto y elige su proveedor");
  expect(summaryButtons()).toEqual([]);
});

test("a new cost on the Aduanas side starts on the Aduanas house", async () => {
  houses = [PRICING_HOUSE, ADUANA_HOUSE];
  await show(EgresosControlGastos, { master_egresos: [PROVIDER], origin: "ADUANA" });

  buttons().find((button) => textOf(button) === "Nuevo Control Gastos Egresos")!.click();
  await flushPromises();

  expect(document.body.querySelector(".v-dialog .v-autocomplete__selection")!.textContent).toContain("ACME · COT-11-A");
});

const partsShown = async () => {
  await vi.dynamicImportSettled();
  await flushPromises();
  return [...document.body.querySelectorAll("section.cg-seccion--dividida, section.cg-parte")].map(textOf);
};

test("a unified pair splits the incomes and then the costs in Pricing and Aduanas, and the taxes only inform", async () => {
  houses = [ADUANA_HOUSE, PRICING_HOUSE];
  providers = [PROVIDER, NO_PROVIDER];
  await show(FrmControlGastosComponent, { editable: false });

  const [incomes, pricingIncomes, aduanaIncomes, costs, pricingCosts, aduanaCosts, ...rest] = await partsShown();

  expect(rest).toEqual([]);
  expect(incomes).toMatch(/^Ingresos.*PR: 790\.00/);
  expect(pricingIncomes).toMatch(/^Pricing · COT-900.*PR: 500\.00/);
  expect(aduanaIncomes).toMatch(/^Aduanas · COT-11-A.*PR: 290\.00/);
  expect(costs).toMatch(/^Costos.*PR: 445\.00/);
  expect(pricingCosts).toMatch(/^Pricing · COT-900.*PR: 300\.00.*Profit: 200\.00/);
  expect(aduanaCosts).toMatch(/^Aduanas · COT-11-A.*PR: 145\.00.*Profit: 145\.00/);
  expect(document.body.textContent).toMatch(/Total impuestos\s*230\.00/);
});

test("a unified quote whose pair is in another expediente says where it is, and one not sent yet says so", async () => {
  providers = [];
  houses = [{ ...ADUANA_HOUSE, unified_with: { quote: "COT-900", here: false, id_master: 6, code_master: "2026-01763" } }];
  await show(FrmControlGastosComponent, { editable: false });
  expect(await partsShown()).toEqual([]);
  expect(document.body.textContent).toContain("COT-11-A está unificada con COT-900. Los montos de COT-900 están en el expediente 2026-01763.");
  wrapper!.unmount();

  houses = [{ ...ADUANA_HOUSE, unified_with: { quote: "COT-900", here: false, id_master: null, code_master: null } }];
  await show(FrmControlGastosComponent, { editable: false });
  await partsShown();
  expect(document.body.textContent).toContain("COT-11-A está unificada con COT-900, que aún no se envía a Operaciones.");
});
