import { expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import TelefonoPaisInput from "@/components/comun/TelefonoPaisInput.vue";
import { separarTelefono } from "@/components/comun/telefonoPais";
import ProveedorDatosContactos from "@/components/folderEntities/Proveedor/ProveedorDatosContactos.vue";
import { useAppStore } from "@/stores/app";
import { useEntitiesStore } from "@/stores/entities";
import type { Pais } from "@/types/catalogos";

vi.mock("@/api/http", () => ({ default: vi.fn().mockResolvedValue({ data: { estadoflag: true, data: [] } }) }));
vi.mock("@/router", () => ({ default: { push: vi.fn(), currentRoute: { value: { params: {} } } } }));
vi.mock("vue-router", () => ({ useRoute: () => ({ name: "verProveedor", params: {} }), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const CHINA: Pais = { id: 38, name: "China", phoneprefix: "+86", codigo_iso: "CN" };
const PERU: Pais = { id: 139, name: "Peru", phoneprefix: "+51", codigo_iso: "PE" };
const USA: Pais = { id: 1, name: "Estados Unidos", phoneprefix: "+1", codigo_iso: "US" };
const PAISES = [USA, CHINA, PERU];

test("numbers are read in the new format and in the older bare-digit ones", () => {
  expect(separarTelefono("+86 17665472626", PAISES, PERU)).toEqual({ pais: CHINA, local: "17665472626" });
  expect(separarTelefono("+8617665472626", PAISES, CHINA)).toEqual({ pais: CHINA, local: "17665472626" });
  // Older numbers: the entity's country, without repeating a code that is already there.
  expect(separarTelefono("8617665472626", PAISES, CHINA)).toEqual({ pais: CHINA, local: "17665472626" });
  expect(separarTelefono("15900633167", PAISES, CHINA)).toEqual({ pais: CHINA, local: "15900633167" });
  expect(separarTelefono("0972811739", PAISES, PERU)).toEqual({ pais: PERU, local: "972811739" });
  expect(separarTelefono("", PAISES, PERU)).toEqual({ pais: PERU, local: "" });
});

const mountWith = (setup: () => void, component: unknown, props: Record<string, unknown> = {}) => {
  const pinia = createPinia();
  setActivePinia(pinia);
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 1 }]));
  useAppStore().itemsPais = PAISES;
  setup();
  return mount(component as never, {
    props: props as never,
    global: { plugins: [createVuetify({ components, directives }), pinia], stubs: { VOverlay: true } },
  });
};

test("a provider's phones show its country's dialing code", async () => {
  const wrapper = mountWith(() => {
    const entities = useEntitiesStore();
    entities.proveedor.id_pais = 38;
    entities.lstTelefonos.push({ id_tipotelefono: 1, telefono: "8617665472626" });
    entities.lstContactos.push({ nombre: "Andy", id_tipotelefono: 1, telefono: "15900633167" });
  }, ProveedorDatosContactos);
  await flushPromises();

  // Each number shows the fixed country box (flag + code) beside the local number.
  const telefonos = wrapper.findAll(".tel-vista");
  expect(telefonos.map((t) => t.find(".tel-prefijo").text())).toEqual(["+86", "+86"]);
  expect(telefonos.map((t) => t.findAll(":scope > span").at(-1)!.text())).toEqual(["17665472626", "15900633167"]);
  expect(telefonos[0]!.find("img").attributes("src")).toContain("/cn.png");
  wrapper.unmount();
});

test("the phone input splits the country from the number and saves them together", async () => {
  const wrapper = mountWith(() => {}, TelefonoPaisInput, { modelValue: "8617665472626", paisDefecto: 38 });
  await flushPromises();

  // The code is a fixed box, not a field.
  expect(wrapper.find(".tel-prefijo").text()).toBe("+86");
  expect(wrapper.findAll("input")).toHaveLength(1);
  const numero = wrapper.find(".tel-pais__numero input");
  expect((numero.element as HTMLInputElement).value).toBe("17665472626");

  await numero.setValue("17665470000");
  expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["+86 17665470000"]);
  wrapper.unmount();
});

test("a new number starts with the entity's country", async () => {
  const wrapper = mountWith(() => {}, TelefonoPaisInput, { modelValue: "", paisDefecto: 139 });
  await flushPromises();

  expect(wrapper.text()).toContain("+51");
  await wrapper.find(".tel-pais__numero input").setValue("972811739");
  expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["+51 972811739"]);
  wrapper.unmount();
});
