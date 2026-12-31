import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import type { VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import { VAutocomplete, VSwitch } from "vuetify/components";
import * as directives from "vuetify/directives";
import http from "@/api/http";
import EditUserComponent from "@/components/Users/EditUserComponent.vue";
import { useUserStore } from "@/stores/user";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("@/router", () => ({ default: { push: vi.fn(), currentRoute: { value: { params: {} } } } }));
vi.mock("vue-router", () => ({ useRoute: () => ({ params: { id: "4" } }), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn().mockResolvedValue({ isConfirmed: true }) } }));
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const URL_MAIN = String(import.meta.env.VITE_URL_MAIN);
const branch = { id: 7, trade_name: "PIC LOGISTICA SAC", document: "20100000001", status: 1 };
const userDetail = (extra: Record<string, unknown> = {}) => ({
  id: 4,
  status: 1,
  id_document: 1,
  document: "12345678",
  names: "ANA",
  surname: "RAMOS",
  address: "AV. QA 123",
  phone: "999888777",
  id_sex: 1,
  id_pais: 1,
  departamento: 1,
  positions: [
    { id: 10, id_position: 2, code: "02", name: "MASTER PRICING", status: false },
    { id: 11, id_position: 3, code: "03", name: "MASTER OPERATIVO", status: true },
    { id: 12, id_position: 4, code: "04", name: "MASTER ADMINISTRATIVO", status: true },
  ],
  sucursales: [{ id: 30, id_branch: 7, trade_name: "PIC LOGISTICA SAC", status: true }],
  ...extra,
});

const roleOptions = [{ id: 6, name: "VENTAS", description: "Equipo comercial" }];
const answer = (data: unknown[]) => ({ data: { estadoflag: true, mensaje: "ok", tipomensaje: "TMSGINF", data } });

const mountEditor = async (detail: Record<string, unknown>) => {
  vi.mocked(http).mockImplementation((async (config: { url: string }) => {
    const path = config.url.slice(URL_MAIN.length);
    if (path.startsWith("ver_usuario")) return answer([detail]);
    if (path.startsWith("CargarBranch")) return answer([branch]);
    if (path.startsWith("roles/options")) return answer(roleOptions);
    return answer([]);
  }) as never);
  const pinia = createPinia();
  setActivePinia(pinia);
  const wrapper = mount(EditUserComponent, {
    global: { plugins: [createVuetify({ components, directives }), pinia], stubs: { VOverlay: true } },
  });
  await flushPromises();
  return wrapper;
};

const clickButton = async (wrapper: VueWrapper, name: string) => {
  await wrapper.findAll("button").find((button) => button.text().trim() === name)!.trigger("click");
  await flushPromises();
};
// cada rol es un chip con su ✕ (Quitar ...)
const removeRole = async (wrapper: VueWrapper, name: string) => {
  await wrapper.find(`button[aria-label="Quitar ${name}"]`).trigger("click");
  await flushPromises();
};

beforeEach(() => {
  sessionStorage.setItem("dataUser", JSON.stringify([{ id_branch: 7, id_user: 4 }]));
});

test("removing a role removes that role, even when an earlier role is hidden", async () => {
  const wrapper = await mountEditor(userDetail());

  await removeRole(wrapper, "MASTER ADMINISTRATIVO");

  const statusByCode = Object.fromEntries(useUserStore().positions.map((role) => [role.code, role.status]));
  expect(statusByCode).toEqual({ "02": false, "03": true, "04": false });
  wrapper.unmount();
});

test("a role added and removed before saving is not sent at all", async () => {
  const wrapper = await mountEditor(userDetail());
  const picker = wrapper.findAllComponents(VAutocomplete).find((field) => field.props("placeholder") === "Selecciona un rol")!;
  picker.vm.$emit("update:modelValue", { id: 5, code: "05", name: "MASTER SISTEMA", estado: true });
  await flushPromises();
  await clickButton(wrapper, "Asignar rol");

  await removeRole(wrapper, "MASTER SISTEMA");

  expect(useUserStore().positions.map((role) => role.code)).toEqual(["02", "03", "04"]);
  wrapper.unmount();
});

test("the Activo switch sends the numbers the API stores, so a user can be switched off and back on", async () => {
  const wrapper = await mountEditor(userDetail());
  const statusSwitch = wrapper.findComponent(VSwitch).find("input");
  const toggle = async () => {
    await statusSwitch.trigger("click");
    await statusSwitch.trigger("input");
  };

  await toggle();
  expect(useUserStore().model.status).toBe(0);

  await toggle();
  expect(useUserStore().model.status).toBe(1);
  wrapper.unmount();
});

test("a branch added in Editar is sent with its branch id, and removing it before saving drops it", async () => {
  const wrapper = await mountEditor(userDetail({ sucursales: [] }));
  await clickButton(wrapper, "Guardar Cambios");

  const picker = wrapper.findAllComponents(VAutocomplete).find((field) => field.props("placeholder") === "Selecciona una sucursal")!;
  picker.vm.$emit("update:modelValue", branch);
  await flushPromises();
  await clickButton(wrapper, "Agregar");

  const store = useUserStore();
  expect(store.sucursales).toEqual([expect.objectContaining({ id_branch: 7, status: true })]);

  const row = wrapper.findAll("tr").find((tableRow) => tableRow.text().includes("PIC LOGISTICA SAC"))!;
  await row.find("button").trigger("click");
  expect(store.sucursales).toEqual([]);
  wrapper.unmount();
});

test("the role picker offers the roles the user may assign, and a role added from it is saved active", async () => {
  const wrapper = await mountEditor(userDetail());
  const picker = wrapper.findAllComponents(VAutocomplete).find((field) => field.props("placeholder") === "Selecciona un rol")!;

  expect(picker.props("items")).toEqual(roleOptions);
  picker.vm.$emit("update:modelValue", { ...roleOptions[0] });
  await flushPromises();
  await clickButton(wrapper, "Asignar rol");

  expect(useUserStore().positions).toContainEqual(expect.objectContaining({ id_position: 6, status: true }));
  expect(wrapper.find(`button[aria-label="Quitar VENTAS"]`).exists()).toBe(true);
  const paths = vi.mocked(http).mock.calls.map(([config]) => (config as unknown as { url: string }).url);
  expect(paths.some((url) => url.includes("cargar_posicion"))).toBe(false);
  wrapper.unmount();
});

test("two tabs, one form: Guardar Cambios sends the edited names and the corporate email", async () => {
  const wrapper = await mountEditor(userDetail({ email: "ana@gmail.com", email_corporativo: "ana@gmail.com" }));
  vi.mocked(http).mockClear();
  expect(wrapper.findAll(".v-tab").map((tab) => tab.text())).toEqual(["Información personal", "Acceso y permisos"]);

  const store = useUserStore();
  store.model.names = "ANA LUCIA";
  store.model.second_surname = "VEGA";
  store.model.email_corporativo = "ana.ramos@empresa.com";
  await clickButton(wrapper, "Guardar Cambios");

  const update = vi.mocked(http).mock.calls.find(([config]) => (config as unknown as { url: string }).url.endsWith("actualizar_usuario"));
  expect((update![0] as unknown as { data: Record<string, unknown> }).data).toMatchObject({
    names: "ANA LUCIA",
    surname: "RAMOS",
    second_surname: "VEGA",
    email_corporativo: "ana.ramos@empresa.com",
  });
  wrapper.unmount();
});

test("a malformed corporate email is not sent and its field says why", async () => {
  const wrapper = await mountEditor(userDetail({ email_corporativo: "no-es-correo" }));
  vi.mocked(http).mockClear();
  await wrapper.findAll(".v-tab").find((tab) => tab.text() === "Acceso y permisos")!.trigger("click");
  await clickButton(wrapper, "Guardar Cambios");

  const paths = vi.mocked(http).mock.calls.map(([config]) => (config as unknown as { url: string }).url);
  expect(paths.some((url) => url.endsWith("actualizar_usuario"))).toBe(false);
  expect(wrapper.text()).toContain("Escribe un correo válido");
  // el error está en la otra pestaña: se abre sola
  expect(wrapper.find(".v-tab--selected").text()).toBe("Información personal");
  wrapper.unmount();
});

test("Ver usuario is the same screen, read only: no Guardar, no role picker and no way to remove a role", async () => {
  vi.mocked(http).mockImplementation((async (config: { url: string }) => {
    const path = config.url.slice(URL_MAIN.length);
    return path.startsWith("ver_usuario") ? answer([userDetail()]) : answer([]);
  }) as never);
  const pinia = createPinia();
  setActivePinia(pinia);
  const wrapper = mount(EditUserComponent, {
    props: { soloVer: true },
    global: { plugins: [createVuetify({ components, directives }), pinia], stubs: { VOverlay: true } },
  });
  await flushPromises();

  expect(wrapper.text()).toContain("MASTER OPERATIVO");
  expect(wrapper.findAll("button").some((button) => button.text().includes("Guardar"))).toBe(false);
  expect(wrapper.findAllComponents(VAutocomplete).some((field) => field.props("placeholder") === "Selecciona un rol")).toBe(false);
  expect(wrapper.find('button[aria-label^="Quitar"]').exists()).toBe(false);
  wrapper.unmount();
});
