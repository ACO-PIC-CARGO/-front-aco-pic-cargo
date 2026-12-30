import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";

const request = vi.hoisted(() => vi.fn());
vi.mock("@/utils/request", () => ({ request }));

import ClientPickerDialog from "@/components/comun/ClientPickerDialog.vue";
import { useAppStore } from "@/stores/app";
import { useEntitiesStore } from "@/stores/entities";

Object.defineProperty(window, "visualViewport", {
  value: { width: 1024, height: 768, addEventListener() {}, removeEventListener() {} },
  configurable: true,
});
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const ana = { id: 1, document: "123", nombrecompleto: "ANA", phone: "+51999", total: 30 };
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  setActivePinia(createPinia());
  request.mockReset();
  request.mockResolvedValue({ estadoflag: true, data: [ana] });
});
afterEach(() => {
  wrapper?.unmount();
  vi.useRealTimers();
});

async function openDialog() {
  wrapper = mount(ClientPickerDialog, {
    props: { modelValue: false, canCreate: true },
    global: { plugins: [createVuetify({ components, directives })] },
    attachTo: document.body,
  });
  await wrapper.setProps({ modelValue: true });
  await flushPromises();
  return wrapper;
}
const lastParams = () => request.mock.calls.at(-1)![0].params;

test("opening asks the server for the first page only", async () => {
  await openDialog();

  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0]![0].url).toBe("buscar_clientes");
  expect(lastParams()).toEqual({ search: "", page: 1, limit: 10 });
  expect(document.body.textContent).toContain("ANA");
});

test("typing searches once, after the user stops, from page 1", async () => {
  const dialog = await openDialog();
  vi.useFakeTimers();
  const field = dialog.findComponent(components.VTextField);

  field.vm.$emit("update:modelValue", "an");
  await dialog.vm.$nextTick();
  field.vm.$emit("update:modelValue", "ana");
  await dialog.vm.$nextTick();
  expect(request).toHaveBeenCalledTimes(1);

  vi.advanceTimersByTime(400);
  await flushPromises();

  expect(request).toHaveBeenCalledTimes(2);
  expect(lastParams()).toEqual({ search: "ana", page: 1, limit: 10 });
});

test("changing page asks the server for that page", async () => {
  const dialog = await openDialog();

  dialog.findComponent(components.VDataTableServer).vm.$emit("update:options", { page: 2, itemsPerPage: 10 });
  await flushPromises();

  expect(lastParams()).toEqual({ search: "", page: 2, limit: 10 });
});

test("a client created from the dialog is chosen without reloading every client", async () => {
  const dialog = await openDialog();
  const created = { id: 77, document: null, nombrecompleto: "NUEVO", phone: "+51888", total: 1 };
  request.mockResolvedValueOnce({ estadoflag: true, data: [created] });

  useEntitiesStore().id = 77;
  useAppStore().registroClienteFlag = !useAppStore().registroClienteFlag;
  await flushPromises();

  expect(request).toHaveBeenCalledWith(expect.objectContaining({ params: { page: 1, limit: 10, id: 77 } }));
  expect(dialog.emitted("select")).toEqual([[created]]);
  expect(dialog.emitted("update:modelValue")).toEqual([[false]]);
});

test("a failed search shows the server message", async () => {
  request.mockResolvedValueOnce({ estadoflag: false, mensaje: "Tu sesión no es válida.", data: [] });

  await openDialog();

  expect(document.body.textContent).toContain("Tu sesión no es válida.");
});
