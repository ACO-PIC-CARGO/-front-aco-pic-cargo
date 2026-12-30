import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import type { VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import DatosContactoDialog from "@/components/comun/DatosContactoDialog.vue";
import { avisoContacto, pedirDatosCliente, pedirDatosProveedor } from "@/composables/useDatosContacto";
import { accepted, httpMock } from "@/stores/__tests__/catalogHttp";
import { useAppStore } from "@/stores/app";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("@/router", () => ({ default: { push: vi.fn(), currentRoute: { value: { params: {} } } } }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
globalThis.visualViewport ??= new EventTarget() as never;

const ficha = { nombre: "FRIO LA MERCED", contacto: null, correo: null, telefono: "+51 936443395", id_pais: 1, id_tipoproveedor: null, producto: null, falta_contacto: true, falta_tipo: false };
let respuesta: Record<string, unknown>;
let wrapper: VueWrapper;
let id = 100;

beforeEach(() => {
  id += 10;
  respuesta = { ...ficha };
  httpMock.mockReset();
  httpMock.mockImplementation(async (config) => ({
    data: accepted(config.method === "get" ? [{ ...respuesta, id: config.params.id }] : [{}]),
  }));
  const pinia = createPinia();
  setActivePinia(pinia);
  const app = useAppStore();
  app.itemsPais = [{ id: 1, name: "Peru", phoneprefix: "+51", codigo_iso: "PE" }, { id: 2, name: "China", phoneprefix: "+86", codigo_iso: "CN" }] as never;
  app.itemsDataRoleList = [{ id: 3, code: 9003, name: "TR - Transportista" }, { id: 6, code: 9006, name: "0 - Shipper" }] as never;
  wrapper = mount(DatosContactoDialog, { attachTo: document.body, global: { plugins: [createVuetify({ components, directives }), pinia] } });
});
afterEach(async () => {
  avisoContacto.cerrar(false);
  await flushPromises();
  wrapper.unmount();
});

const texto = () => document.body.textContent ?? "";
const boton = (nombre: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(nombre))!;
const escribir = async (selector: string, valor: string) => {
  const campo = document.querySelector<HTMLInputElement>(selector)!;
  campo.value = valor;
  campo.dispatchEvent(new Event("input"));
  await flushPromises();
};
const envio = () => httpMock.mock.calls.map(([config]) => config).find((config) => config.method === "put")?.data;

test("a un cliente sin contacto le pide los datos, con el teléfono ya puesto, y los guarda", async () => {
  const resultado = pedirDatosCliente(id);
  await flushPromises();
  expect(texto()).toContain("Agregar datos de contacto");
  boton("Guardar").click();
  await flushPromises();
  expect(envio()).toBeUndefined();

  await escribir("#dc-contacto", "Ana Pérez");
  boton("Guardar").click();
  await flushPromises();
  expect(envio()).toEqual({ id, tipo: "cliente", contacto: "Ana Pérez", correo: "", telefono: "+51 936443395" });
  expect(await resultado).toMatchObject({ id });
  expect(avisoContacto.abierto).toBe(false);
});

test("al proveedor sin tipo solo le pide el tipo, y a Shipper también los productos", async () => {
  Object.assign(respuesta, { falta_contacto: false, falta_tipo: true });
  void pedirDatosProveedor({ id });
  await flushPromises();
  expect(texto()).toContain("Selecciona el tipo de proveedor");
  expect(texto()).toContain("CLASIFICADO");
  expect(texto()).not.toContain("Persona de contacto");

  wrapper.findComponent({ name: "VAutocomplete" }).vm.$emit("update:modelValue", 6);
  await flushPromises();
  await escribir("#dc-producto", "Telas");
  boton("Guardar").click();
  await flushPromises();
  expect(envio()).toEqual({ id, tipo: "proveedor", id_tipoproveedor: 6, producto: "Telas" });
});

test("si está completo no molesta, y si se omite no vuelve a salir para el mismo", async () => {
  respuesta.falta_contacto = false;
  expect(await pedirDatosCliente(id)).toBeNull();
  expect(avisoContacto.abierto).toBe(false);

  respuesta.falta_contacto = true;
  const omitido = pedirDatosCliente(id + 1);
  await flushPromises();
  boton("Omitir por ahora").click();
  expect(await omitido).toBeNull();
  const consultas = httpMock.mock.calls.length;
  expect(await pedirDatosCliente(id + 1)).toBeNull();
  expect(httpMock.mock.calls.length).toBe(consultas);
});

test("ignora el combo vacío y muestra de a uno cuando se eligen varios", async () => {
  expect(await pedirDatosCliente(null)).toBeNull();
  expect(httpMock).not.toHaveBeenCalled();
  void pedirDatosCliente(id);
  const segundo = pedirDatosCliente(id + 1);
  await flushPromises();
  expect(avisoContacto.ficha?.id).toBe(id);
  boton("Omitir por ahora").click();
  await flushPromises();
  expect(avisoContacto.ficha?.id).toBe(id + 1);
  avisoContacto.cerrar(false);
  await segundo;
});
