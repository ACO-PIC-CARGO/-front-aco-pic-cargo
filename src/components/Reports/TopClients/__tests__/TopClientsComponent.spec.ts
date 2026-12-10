import { afterEach, expect, test, vi } from "vitest";
import { defineComponent } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import type { VueWrapper } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import TopClientsComponent from "../TopClientsComponent.vue";
import { accepted, httpMock } from "@/stores/__tests__/catalogHttp";
import { downloadPdf } from "@/utils/pdfDownload";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("@/utils/pdfDownload", () => ({ downloadPdf: vi.fn(async () => true) }));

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

const clientsInOrder = () => wrapper!.findAll("tbody tr").map((row) => row.findAll("td")[1]!.find("div").text());

afterEach(() => {
  httpMock.mockReset();
  vi.mocked(downloadPdf).mockClear();
  sessionStorage.removeItem("permissions");
  wrapper?.unmount();
  wrapper = undefined;
});

test("asks the ranking for the last three years and lists it by shipments", async () => {
  const errorHandler = await mountScreen();
  const year = new Date().getFullYear();

  expect(httpMock.mock.calls[0]![0].params).toEqual({ years: `${year - 2},${year - 1},${year}` });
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
  expect(options.map((option) => option.textContent?.trim())).toEqual(["Cantidad de embarques", "Utilidad"]);

  (options[1] as HTMLElement).click();
  await flushPromises();
  expect(clientsInOrder()).toEqual(["NOVA SAC", "COMERCIAL LIZET"]);
  expect(errorHandler).not.toHaveBeenCalled();
});

test("clicking Último embarque sorts by date", async () => {
  await mountScreen();

  await wrapper!.findAll("th.top-clients__sortable")[2]!.trigger("click");

  expect(clientsInOrder()).toEqual(["NOVA SAC", "COMERCIAL LIZET"]);
  expect(wrapper!.findAll("th.top-clients__sortable")[2]!.classes()).toContain("top-clients__active");
});

test("the year chips show each chosen year", async () => {
  await mountScreen();
  const year = new Date().getFullYear();

  expect(wrapper!.findAll(".top-clients__years .v-chip").map((chip) => chip.text())).toEqual([
    String(year - 2),
    String(year - 1),
    String(year),
  ]);
});

test("choosing years waits until the menu closes to reload", async () => {
  await mountScreen();
  const screen = wrapper!.findComponent(TopClientsComponent);
  const select = screen.findAllComponents({ name: "VSelect" })[0]!;
  const year = new Date().getFullYear();

  select.vm.$emit("update:menu", true);
  select.vm.$emit("update:modelValue", [year]);
  await flushPromises();
  expect(httpMock).toHaveBeenCalledTimes(1);

  select.vm.$emit("update:menu", false);
  await flushPromises();
  expect(httpMock).toHaveBeenCalledTimes(2);
  expect(httpMock.mock.calls[1]![0].params).toEqual({ years: String(year) });

  select.vm.$emit("update:menu", true);
  select.vm.$emit("update:menu", false);
  await flushPromises();
  expect(httpMock).toHaveBeenCalledTimes(2);
});

test("removing a chip with the menu closed reloads at once", async () => {
  await mountScreen();
  const year = new Date().getFullYear();

  await wrapper!.findAll(".top-clients__years .v-chip__close")[0]!.trigger("click");
  await flushPromises();

  expect(httpMock).toHaveBeenCalledTimes(2);
  expect(httpMock.mock.calls[1]![0].params).toEqual({ years: `${year - 1},${year}` });
});

const exportButton = () => wrapper!.findAll("button").find((button) => button.text().includes("Exportar PDF"));

test("Exportar PDF prints the years and order on screen", async () => {
  sessionStorage.setItem("permissions", JSON.stringify({ controlled: ["TopClientes"], screens: [{ route: "TopClientes", actions: ["VER", "EXPORTAR"] }] }));
  await mountScreen();
  const year = new Date().getFullYear();
  await wrapper!.findAll("th.top-clients__sortable")[1]!.trigger("click");

  await exportButton()!.trigger("click");
  await flushPromises();

  expect(downloadPdf).toHaveBeenCalledWith(
    expect.objectContaining({ params: { years: `${year - 2},${year - 1},${year}`, order: "profit", direction: "desc" } }),
    `TOP_CLIENTES_${year - 2}_${year - 1}_${year}.pdf`,
  );
});

test("Exportar PDF is hidden without the EXPORTAR permission", async () => {
  sessionStorage.setItem("permissions", JSON.stringify({ controlled: ["TopClientes"], screens: [{ route: "TopClientes", actions: ["VER"] }] }));
  await mountScreen();

  expect(exportButton()).toBeUndefined();
});
