import { describe, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import TelefonoVista from "@/components/comun/TelefonoVista.vue";
import { useAppStore } from "@/stores/app";

vi.mock("@/utils/request", () => ({ notifySuccess: vi.fn() }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

function montar(props: Record<string, unknown>) {
  const pinia = createPinia();
  setActivePinia(pinia);
  useAppStore().itemsPais = [{ id: 44, name: "China", phoneprefix: "+86", codigo_iso: "CN" }] as never;
  return mount(TelefonoVista, { props, global: { plugins: [createVuetify({ components, directives }), pinia] } });
}

describe("TelefonoVista", () => {
  test("sin copiable no muestra el botón de copiar", () => {
    expect(montar({ telefono: "+86 15516916259", paisEntidad: 44 }).find(".tel-vista__copiar").exists()).toBe(false);
  });

  test("copia el número con el código de país", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const wrapper = montar({ telefono: "15516916259", paisEntidad: 44, copiable: true });
    await wrapper.find(".tel-vista__copiar").trigger("click");
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith("+8615516916259");
  });
});
