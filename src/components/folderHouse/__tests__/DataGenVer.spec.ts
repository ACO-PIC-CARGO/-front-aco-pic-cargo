import { expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import DataGenVer from "@/components/folderHouse/DataGenVer.vue";
import { useHousesStore } from "@/stores/houses";
import { useHouseEditStore } from "@/stores/houseEdit";

vi.mock("@/api/http", () => ({ default: vi.fn().mockResolvedValue({ data: { data: [] } }) }));
vi.mock("@/router", () => ({ default: { push: vi.fn() } }));
const routerPush = vi.fn();
const routerResolve = vi.fn((to: unknown) => ({ href: typeof to === "string" ? `/#${to}` : "/#resolved-route" }));
vi.mock("vue-router", () => ({
  useRoute: () => ({ params: { id: "2892" } }),
  useRouter: () => ({ push: routerPush, resolve: routerResolve }),
}));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

async function mountCard(editing: boolean) {
  const pinia = createPinia();
  setActivePinia(pinia);
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 22 }]));
  useHousesStore().house = { shipment: "LCL", bultos: 5 } as never;
  const wrapper = mount(DataGenVer, {
    props: { editing },
    global: { plugins: [createVuetify({ components, directives }), pinia] },
  });
  await flushPromises();
  return wrapper;
}

const bultosInput = (wrapper: Awaited<ReturnType<typeof mountCard>>) =>
  wrapper.findAll(".v-text-field").find((field) => field.text().includes("Bultos"))!.find("input");

test("bultos are read-only in view mode", async () => {
  const wrapper = await mountCard(false);
  expect(bultosInput(wrapper).attributes("readonly")).toBeDefined();
  wrapper.unmount();
});

test("bultos are edited into the house edit form in edit mode", async () => {
  const wrapper = await mountCard(true);
  const input = bultosInput(wrapper);
  expect(input.attributes("readonly")).toBeUndefined();
  await input.setValue("8");
  expect(useHouseEditStore().form.bultos).toBe(8);
  wrapper.unmount();
});

test("the customs quote of a house that already has one is never editable", async () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 22 }]));
  useHousesStore().house = { shipment: "LCL", id_cot: 1, id_quoteaduana: 3 } as never;
  const wrapper = mount(DataGenVer, {
    props: { editing: true },
    global: { plugins: [createVuetify({ components, directives }), pinia] },
  });
  await flushPromises();
  const quote = wrapper.findAll(".v-autocomplete").find((field) => field.text().includes("Quote aduana"))!;
  expect(quote.classes()).toContain("v-input--readonly");
  wrapper.unmount();
});

test("the house's master opens in another tab", async () => {
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  const pinia = createPinia();
  setActivePinia(pinia);
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 22 }]));
  useHousesStore().house = { shipment: "LCL", id_master: 2714, code_master: "2026MBL01739" } as never;
  const wrapper = mount(DataGenVer, {
    props: { editing: false },
    global: { plugins: [createVuetify({ components, directives }), pinia] },
  });
  await flushPromises();
  const master = wrapper.findAll(".v-text-field").find((field) => field.text().includes("N° de Expedientes Master"))!;
  await master.find("input").trigger("click");
  expect(open).toHaveBeenCalledWith("/#/home/folderMaster/control/ver/2714", "_blank", "noopener");
  wrapper.unmount();
  open.mockRestore();
});

test("the linked quote opens in another tab, from the loaded house", async () => {
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  const pinia = createPinia();
  setActivePinia(pinia);
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 22 }]));
  const houses = useHousesStore();
  houses.house = { shipment: "LCL", id_cot: 9, quote: "Q-9" } as never;
  houses.house_cotizacion = 4 as never;
  const wrapper = mount(DataGenVer, {
    props: { editing: false },
    global: { plugins: [createVuetify({ components, directives }), pinia] },
  });
  await flushPromises();
  await wrapper.findAll(".v-text-field").find((field) => field.text().includes("Cot Nro"))!.find("input").trigger("click");
  expect(open).toHaveBeenCalledWith("/#/home/folderPricing/verQuote/9", "_blank", "noopener");
  expect(routerPush).not.toHaveBeenCalled();
  wrapper.unmount();
  open.mockRestore();
});

test("a house born from an Aduanas quote shows that quote's code and opens it in another tab", async () => {
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  const pinia = createPinia();
  setActivePinia(pinia);
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 22 }]));
  useHousesStore().house = { shipment: "LCL", id_aduana_quote: "4908", aduana_quote_code: "12-A" } as never;
  const wrapper = mount(DataGenVer, {
    props: { editing: false },
    global: { plugins: [createVuetify({ components, directives }), pinia] },
  });
  await flushPromises();
  const quote = wrapper.findAll(".v-text-field").find((field) => field.text().includes("Cot Nro"))!.find("input");

  expect(quote.element.value).toBe("12-A");
  await quote.trigger("click");
  expect(routerResolve).toHaveBeenCalledWith({ name: "aduanaQuoteView", params: { quoteId: 4908 }, query: {} });
  expect(open).toHaveBeenCalledWith("/#resolved-route", "_blank", "noopener");
  wrapper.unmount();
  open.mockRestore();
});
