import { afterEach, expect, test, vi } from "vitest";
import { defineComponent } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import type { VueWrapper } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import TopClientsComponent from "../TopClientsComponent.vue";
import { accepted, httpMock } from "@/stores/__tests__/catalogHttp";
import { downloadExcel, downloadPdf } from "@/utils/pdfDownload";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("@/utils/pdfDownload", () => ({ downloadPdf: vi.fn(async () => true), downloadExcel: vi.fn(async () => true) }));
vi.mock("@/router", () => ({ default: { resolve: ({ name, params }: { name: string; params: Record<string, number> }) => ({ href: `/#/${name}/${Object.values(params).join("/")}` }) } }));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const ROWS = [
  { id_client: 1, client: "COMERCIAL LIZET", document: "20111", shipments: 9, profit_pr: 0, profit_op: 1500, last_shipment: "2025-12-03" },
  { id_client: 2, client: "NOVA SAC", document: "20222", shipments: 3, profit_pr: 0, profit_op: 8000, last_shipment: "2026-01-10" },
];

let wrapper: VueWrapper | undefined;

const mountScreen = async () => {
  httpMock.mockResolvedValue({ data: accepted(ROWS) });
  const errorHandler = vi.fn();
  wrapper = mount(defineComponent({ components: { TopClientsComponent }, template: "<v-app><TopClientsComponent /></v-app>" }), {
    global: { plugins: [createVuetify({ components, directives })], config: { errorHandler } },
    attachTo: document.body,
  });
  await flushPromises();
  return errorHandler;
};

const clientsInOrder = () => wrapper!.findAll("tr.top-clients__row").map((row) => row.findAll("td")[1]!.find(".font-weight-bold").text());

afterEach(() => {
  httpMock.mockReset();
  vi.mocked(downloadPdf).mockClear();
  vi.mocked(downloadExcel).mockClear();
  sessionStorage.removeItem("permissions");
  wrapper?.unmount();
  wrapper = undefined;
});

test("asks the ranking for the current year and lists it by shipments", async () => {
  const errorHandler = await mountScreen();
  const year = new Date().getFullYear();

  expect(httpMock.mock.calls[0]![0].params).toEqual({ years: `${year}` });
  expect(clientsInOrder()).toEqual(["COMERCIAL LIZET", "NOVA SAC"]);
  expect(wrapper!.text()).toContain("US$ 8,000.00");
  expect(wrapper!.text()).toContain("Mostrando 1 – 2 de 2 clientes");
  expect(errorHandler).not.toHaveBeenCalled();
});

test("the order menu offers shipments and profit and reorders the table", async () => {
  const errorHandler = await mountScreen();

  await wrapper!.findAll(".top-clients__order .v-field")[0]!.trigger("mousedown");
  await flushPromises();
  const options = [...document.querySelectorAll(".v-overlay--active .v-list-item")];
  expect(options.map((option) => option.textContent?.trim())).toEqual(["Cantidad de embarques", "Profit PR", "Profit OP"]);

  (options[2] as HTMLElement).click();
  await flushPromises();
  expect(clientsInOrder()).toEqual(["NOVA SAC", "COMERCIAL LIZET"]);
  expect(errorHandler).not.toHaveBeenCalled();
});

test("the columns go Embarques, Último embarque, Profit PR and Profit OP; Último embarque sorts by date", async () => {
  await mountScreen();
  const headers = wrapper!.findAll("th.top-clients__sortable");

  expect(headers.map((header) => header.text())).toEqual([
    expect.stringContaining("Embarques"),
    expect.stringContaining("Último embarque"),
    expect.stringContaining("Profit PR"),
    expect.stringContaining("Profit OP"),
  ]);
  await headers[1]!.trigger("click");

  expect(clientsInOrder()).toEqual(["NOVA SAC", "COMERCIAL LIZET"]);
  expect(wrapper!.findAll("th.top-clients__sortable")[1]!.classes()).toContain("top-clients__active");
});

test("the year chip shows the current year by default", async () => {
  await mountScreen();

  expect(wrapper!.findAll(".top-clients__years .v-chip").map((chip) => chip.text())).toEqual([String(new Date().getFullYear())]);
});

test("choosing years waits until the menu closes to reload", async () => {
  await mountScreen();
  const screen = wrapper!.findComponent(TopClientsComponent);
  const select = screen.findAllComponents({ name: "VSelect" })[0]!;
  const year = new Date().getFullYear();

  select.vm.$emit("update:menu", true);
  select.vm.$emit("update:modelValue", [year - 1, year]);
  await flushPromises();
  expect(httpMock).toHaveBeenCalledTimes(1);

  select.vm.$emit("update:menu", false);
  await flushPromises();
  expect(httpMock).toHaveBeenCalledTimes(2);
  expect(httpMock.mock.calls[1]![0].params).toEqual({ years: `${year - 1},${year}` });

  select.vm.$emit("update:menu", true);
  select.vm.$emit("update:menu", false);
  await flushPromises();
  expect(httpMock).toHaveBeenCalledTimes(2);
});

test("removing the only year chip asks for a year without calling the server", async () => {
  await mountScreen();

  await wrapper!.findAll(".top-clients__years .v-chip__close")[0]!.trigger("click");
  await flushPromises();

  expect(httpMock).toHaveBeenCalledTimes(1);
  expect(wrapper!.text()).toContain("Elige al menos un año para ver el ranking.");
});

const exportButton = () => wrapper!.findAll("button").find((button) => button.text().includes("Exportar PDF"));

test("Exportar PDF prints the years and order on screen", async () => {
  sessionStorage.setItem("permissions", JSON.stringify({ controlled: ["TopClientes"], screens: [{ route: "TopClientes", actions: ["VER", "EXPORTAR"] }] }));
  await mountScreen();
  const year = new Date().getFullYear();
  await wrapper!.findAll("th.top-clients__sortable")[3]!.trigger("click");

  await exportButton()!.trigger("click");
  await flushPromises();

  expect(downloadPdf).toHaveBeenCalledWith(
    expect.objectContaining({ params: { years: `${year}`, order: "profit", direction: "desc" } }),
    `TOP_CLIENTES_${year}.pdf`,
  );
});

test("Exportar PDF is hidden without the EXPORTAR permission", async () => {
  sessionStorage.setItem("permissions", JSON.stringify({ controlled: ["TopClientes"], screens: [{ route: "TopClientes", actions: ["VER"] }] }));
  await mountScreen();

  expect(exportButton()).toBeUndefined();
});

test("Exportar Excel downloads the ranking with the same years and order", async () => {
  sessionStorage.setItem("permissions", JSON.stringify({ controlled: ["TopClientes"], screens: [{ route: "TopClientes", actions: ["VER", "EXPORTAR"] }] }));
  await mountScreen();
  const year = new Date().getFullYear();

  await wrapper!.findAll("button").find((button) => button.text().includes("Exportar Excel"))!.trigger("click");
  await flushPromises();

  expect(downloadExcel).toHaveBeenCalledWith(
    expect.objectContaining({ url: expect.stringContaining("top_clientes/excel"), params: { years: `${year}`, order: "shipments", direction: "desc" } }),
    `TOP_CLIENTES_${year}.xlsx`,
  );
});

const SHIPMENTS = [
  { id_client: 1, id_master: 77, id_branch: 1, code_master: "2026MBL01700", code_house: "2026HBL02500", fecha: "2026-03-05",
    income_pr: 1200, cost_pr: 800, income_op: 1300, cost_op: 850, profit_pr: 400, profit_op: 450, houses_master: 3, reparto_pct: 66.67, reparto: "contenedores" },
];

test("clicking a client opens its expedientes with income, cost and profit, and the eye opens the expediente", async () => {
  sessionStorage.setItem("permissions", JSON.stringify({ controlled: ["TopClientes", "listControlGastos"], screens: [{ route: "TopClientes", actions: ["VER"] }, { route: "listControlGastos", actions: ["VER"] }] }));
  await mountScreen();
  const year = new Date().getFullYear();
  httpMock.mockResolvedValue({ data: accepted(SHIPMENTS) });
  const open = vi.spyOn(window, "open").mockReturnValue(null);

  await wrapper!.findAll("tr.top-clients__row")[0]!.trigger("click");
  await flushPromises();

  expect(httpMock.mock.calls[1]![0]).toMatchObject({ url: expect.stringContaining("top_clientes/expedientes"), params: { years: `${year}`, client: 1 } });
  const detail = wrapper!.find(".top-clients__detail").text();
  expect(detail).toContain("2026MBL01700");
  expect(detail).toContain("05/03/2026");
  expect(detail).toContain("US$ 1,200.00");
  expect(detail).toContain("US$ 850.00");
  expect(detail).toContain("Cliente Varios");
  expect(detail).toContain("Grupal");
  expect(detail).toContain("3 houses · 66.67% de contenedores");
  expect(detail).toContain("Profit PR");
  expect(detail).toContain("US$ 400.00");
  expect(detail).toContain("US$ 450.00");

  await wrapper!.find('.top-clients__detail button[aria-label="Ver el control de gastos"]').trigger("click");
  expect(open).toHaveBeenCalledWith("/#/verControlGasto/77/1", "_blank", "noopener");

  await wrapper!.findAll("tr.top-clients__row")[0]!.trigger("click");
  expect(wrapper!.find(".top-clients__detail").exists()).toBe(false);
  open.mockRestore();
});

test("without access to the expedientes the detail shows no eye", async () => {
  sessionStorage.setItem("permissions", JSON.stringify({ controlled: ["TopClientes", "listControlGastos"], screens: [{ route: "TopClientes", actions: ["VER"] }] }));
  await mountScreen();
  httpMock.mockResolvedValue({ data: accepted(SHIPMENTS) });

  await wrapper!.findAll("tr.top-clients__row")[0]!.trigger("click");
  await flushPromises();

  expect(wrapper!.find(".top-clients__detail").text()).toContain("2026MBL01700");
  expect(wrapper!.find('.top-clients__detail button[aria-label="Ver el control de gastos"]').exists()).toBe(false);
});
