import { beforeEach, expect, test, vi } from "vitest";
import { defineComponent, h } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";

const requestMock = vi.hoisted(() => vi.fn());
vi.mock("@/utils/request", () => ({ request: requestMock, notifySuccess: vi.fn() }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn().mockResolvedValue({ isConfirmed: true }) } }));
vi.mock("@/composables/usePermissions", () => ({ usePermissions: () => ({ can: () => true }) }));

import ComunicacionDialog from "../ComunicacionDialog.vue";
import ComunicacionProveedor from "@/views/folderPricing/ComunicacionProveedor.vue";
import { guardarComunicacion } from "../comunicacionProveedor";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Object.defineProperty(window, "visualViewport", {
  value: { width: 1280, height: 800, addEventListener() {}, removeEventListener() {} },
  configurable: true,
});

const vuetify = () => createVuetify({ components, directives });
const proveedor = {
  id: 16657, correlativo: "0009454", nombrecompleto: "ZHENGZHOU KOVI", documento: null, tipo_proveedor: "Shipper", pais: "China",
  telefono: "+86 155", contactos: [{ nombre: "AIMEE", cargo: null, telefono: "+86 155" }],
};
const fila = {
  id: 1, codigo: "COM-000001", id_proveedor: 16657, proveedor: "ZHENGZHOU KOVI", correlativo_proveedor: "0009454",
  tipo_proveedor: "Shipper", medio: "LLAMADA", fecha: "2026-12-21 10:30", contacto: "AIMEE", telefono: "+86 155",
  comentario: "Cotizó la máquina", registrado_por: "RAMIREZ CARLOS", total: 1,
};

beforeEach(() => requestMock.mockReset().mockResolvedValue({ estadoflag: true, mensaje: "ok", tipomensaje: "", data: [] }));

test("a new communication sends the provider, medium, date with time and texts", async () => {
  requestMock.mockResolvedValue({ estadoflag: true, mensaje: "Registramos la comunicación COM-000002.", data: [{ id: 2, codigo: "COM-000002" }] });
  await guardarComunicacion({
    id: null, proveedor, medio: "WHATSAPP", fecha: "2026-12-21", hora: "09:15", contacto: " AIMEE ", telefono: "", comentario: " Envía tarifa ",
  });
  expect(requestMock).toHaveBeenCalledWith({
    method: "post",
    url: "comunicacion_proveedor",
    data: { id_proveedor: 16657, medio: "WHATSAPP", fecha: "2026-12-21 09:15", contacto: "AIMEE", telefono: "", comentario: "Envía tarifa" },
  });
});

test("the form does not save without a provider and asks to choose one", async () => {
  const w = mount(ComunicacionDialog, {
    props: { modelValue: true, comunicacion: null, canCreateProvider: true },
    global: { plugins: [vuetify()] },
    attachTo: document.body,
  });
  await flushPromises();
  (w.vm as unknown as { datos: { comentario: string } }).datos.comentario = "Hola";
  await (w.vm as unknown as { guardar: () => Promise<void> }).guardar();
  await flushPromises();
  expect(requestMock).not.toHaveBeenCalledWith(expect.objectContaining({ url: "comunicacion_proveedor", method: "post" }));
  expect(document.body.textContent).toContain("Elige el proveedor con el que te comunicaste.");
  w.unmount();
});

test("choosing a provider with one contact proposes that contact and its phone", async () => {
  const w = mount(ComunicacionDialog, {
    props: { modelValue: true, comunicacion: null, canCreateProvider: true },
    global: { plugins: [vuetify()] },
    attachTo: document.body,
  });
  await flushPromises();
  const vm = w.vm as unknown as { elegirProveedor: (p: typeof proveedor) => void; datos: { contacto: string; telefono: string } };
  vm.elegirProveedor(proveedor);
  expect(vm.datos.contacto).toBe("AIMEE");
  expect(vm.datos.telefono).toBe("+86 155");
  w.unmount();
});

test("the list shows each communication with its provider, medium and what was said, and deleting asks first", async () => {
  requestMock.mockImplementation(async (config?: { method: string; url: string }) =>
    config?.method === "delete" ? { estadoflag: true, mensaje: "Eliminamos la comunicación COM-000001." } : { estadoflag: true, data: [fila] });
  // el panel de filtros (v-navigation-drawer) vive dentro del layout de la app
  const EnLayout = defineComponent({ render: () => h(components.VLayout, () => h(components.VMain, () => h(ComunicacionProveedor))) });
  const w = mount(EnLayout, { global: { plugins: [vuetify()] }, attachTo: document.body });
  await flushPromises();
  const texto = w.text();
  expect(texto).toContain("ZHENGZHOU KOVI");
  expect(texto).toContain("Llamada");
  expect(texto).toContain("Cotizó la máquina");
  expect(texto).toContain("1 comunicación");

  await w.get('[aria-label="Eliminar comunicación COM-000001"]').trigger("click");
  await flushPromises();
  const Swal = (await import("sweetalert2")).default as unknown as { fire: ReturnType<typeof vi.fn> };
  expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ title: "¿Desea eliminar la comunicación?" }));
  expect(requestMock).toHaveBeenCalledWith({ method: "delete", url: "comunicacion_proveedor/1" });
  w.unmount();
});

test("the provider search in the bar shows 10 on open and choosing one filters the list by that provider", async () => {
  requestMock.mockImplementation(async (config?: { url: string; params?: Record<string, unknown> }) =>
    config?.url === "comunicacion_proveedor/proveedores" ? { estadoflag: true, data: [proveedor] } : { estadoflag: true, data: [fila] });
  const EnLayout = defineComponent({ render: () => h(components.VLayout, () => h(components.VMain, () => h(ComunicacionProveedor))) });
  const w = mount(EnLayout, { global: { plugins: [vuetify()] }, attachTo: document.body });
  await flushPromises();
  const vista = w.findComponent(ComunicacionProveedor).vm as unknown as {
    alAbrirProveedor: (abierto: boolean) => void;
    alElegirProveedor: (p: typeof proveedor | null) => void;
  };
  vista.alAbrirProveedor(true);
  await flushPromises();
  expect(requestMock).toHaveBeenCalledWith(expect.objectContaining({
    url: "comunicacion_proveedor/proveedores", params: expect.objectContaining({ page: 1, limit: 10 }),
  }));

  vista.alElegirProveedor(proveedor);
  await flushPromises();
  expect(requestMock).toHaveBeenLastCalledWith(expect.objectContaining({
    url: "comunicacion_proveedor", params: expect.objectContaining({ id_proveedor: 16657, pagina: 1 }),
  }));
  w.unmount();
});
