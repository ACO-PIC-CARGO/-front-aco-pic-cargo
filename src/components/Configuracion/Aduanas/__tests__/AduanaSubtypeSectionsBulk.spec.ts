import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import type { VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import Swal from "sweetalert2";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import AduanaSubtypeSections from "@/components/Configuracion/Aduanas/AduanaSubtypeSections.vue";
import { accepted, httpMock } from "@/stores/__tests__/catalogHttp";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn().mockResolvedValue({}) } }));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
globalThis.visualViewport ??= Object.assign(new EventTarget(), { width: 1200, height: 800, offsetLeft: 0, offsetTop: 0, scale: 1 }) as never;

const concept = (id: number, active: boolean) => ({
  id, section_id: 9, subtype_id: 1, concept: `C${id}`, cost: 0, multiplier_code: "1", multiplier: "EMBARQUE", use_minimum: false, minimum: 0, active,
});
const section = { id: 9, subtype_id: 1, name: "Aduana", active: true, concepts: 3 };
let wrapper: VueWrapper;

beforeEach(async () => {
  vi.clearAllMocks();
  document.body.innerHTML = "";
  sessionStorage.setItem("permissions", JSON.stringify({ screens: [{ route: "aduanaSubtypes", actions: ["VER", "MODIFICAR"] }], controlled: ["aduanaSubtypes"] }));
  setActivePinia(createPinia());
  httpMock.mockImplementation(async ({ url, method }) => ({
    data: accepted(method !== "get" ? [] : url.includes("sections") ? [section] : [concept(1, true), concept(2, false), concept(3, true)]),
  }));
  wrapper = mount(AduanaSubtypeSections, {
    attachTo: document.body,
    props: { subtype: { id: 1, name: "Exportación marítima", active: true } as never },
    global: { plugins: [createVuetify({ components, directives })], stubs: { AduanaSubtypeConceptDialog: true } },
  });
  await flushPromises();
});
afterEach(() => wrapper.unmount());

const saved = () => httpMock.mock.calls.map(([config]) => config).filter(({ method }) => method === "put");
const menuItem = async (text: string) => {
  await wrapper.find('[aria-label="Acciones de la sección Aduana"]').trigger("click");
  await flushPromises();
  return [...document.querySelectorAll<HTMLElement>(".v-list-item")].find((item) => item.textContent?.includes(text));
};

test("the section menu deactivates every active concept when none is marked", async () => {
  (await menuItem("Desactivar 2 conceptos"))!.click();
  await flushPromises();
  expect(saved()).toHaveLength(1);
  expect(saved()[0]).toMatchObject({ url: expect.stringContaining("aduana_catalog_subtype_concepts/active"), data: { ids: [1, 3], active: false } });
});

test("with marked concepts the menu and the bottom bar touch only those", async () => {
  wrapper.findComponent({ name: "VDataTable" }).vm.$emit("update:modelValue", [3]);
  await flushPromises();
  expect(await menuItem("Desactivar 1 concepto seleccionado")).toBeTruthy();
  await wrapper.findAll(".move-bar button").find((button) => button.text() === "Desactivar")!.trigger("click");
  await flushPromises();
  expect(saved()[0]!.data).toEqual({ ids: [3], active: false });
});

test("deactivating the section says it takes its concepts along and reloads them", async () => {
  (await menuItem("Desactivar sección y sus conceptos"))!.click();
  await flushPromises();
  expect(saved()[0]).toMatchObject({ url: expect.stringContaining("aduana_catalog_subtype_sections/9"), data: { active: false } });
  expect(httpMock.mock.calls.at(-1)![0].method).toBe("get");
  expect(vi.mocked(Swal.fire)).toHaveBeenCalledWith(expect.objectContaining({ titleText: "Desactivamos la sección Aduana y sus 3 conceptos." }));
});
