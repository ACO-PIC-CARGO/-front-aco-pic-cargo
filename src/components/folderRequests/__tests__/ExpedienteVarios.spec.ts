import { flushPromises, mount } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import { beforeEach, expect, test, vi } from "vitest";
import ExpedienteVarios from "../ExpedienteVarios.vue";

const { requestMock, swalMock, adminMock, notifyMock } = vi.hoisted(() => ({
  requestMock: vi.fn(), swalMock: vi.fn(), adminMock: vi.fn(), notifyMock: vi.fn(),
}));
vi.mock("@/utils/request", () => ({ CONNECTION_ERROR_MESSAGE: "error", request: requestMock, notifySuccess: notifyMock }));
vi.mock("sweetalert2", () => ({ default: { fire: swalMock } }));
vi.mock("@/utils/adminCredentials", async (importOriginal) => ({
  ...(await importOriginal<object>()), askAdminCredentials: adminMock,
}));
vi.mock("@/utils/sesion", async (importOriginal) => ({ ...(await importOriginal<object>()), sessionBranchId: () => 1 }));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const vuetify = createVuetify({ components, directives });
const fila = (expediente: string, cliente_pago: string, pr: number, op: number) => ({
  proveedor: "HYDE (GUANGZHOU)", fechasolicitud: "2026-11-23", moneda: "USD", monto_solicitud: 28550,
  id_master: 1, expediente, correlativo: "0001", cliente: "PIC CARGO SAC", cliente_pago,
  monto_pricing: pr, monto_operaciones: op, ganancia: pr - op,
});

beforeEach(() => {
  document.body.innerHTML = "";
  swalMock.mockReset().mockResolvedValue({ isConfirmed: true });
  adminMock.mockReset().mockResolvedValue({ usuario: "admin", clave: "123" });
  notifyMock.mockReset();
  requestMock.mockReset().mockResolvedValue({
    estadoflag: true,
    data: [fila("2026MBL01647", "SI", 9500, 9200), fila("2026MBL01658", "NO", 7800, 7680)],
  });
});

const montar = (solicitud: Record<string, unknown>) =>
  mount(ExpedienteVarios, {
    props: { tipo: "pago" as const, solicitud },
    slots: { default: "<span class='original'>EXP-UNO</span>" },
    global: { plugins: [vuetify] },
    attachTo: document.body,
  });

test("una solicitud con un solo expediente muestra el expediente de siempre", () => {
  const w = montar({ id: 7, expediente: "2026MBL01647", multiexpedienteflag: true });
  expect(w.text()).toContain("EXP-UNO");
  expect(w.text()).not.toContain("Varios");
  w.unmount();
});

test("con varios expedientes muestra Varios y Ver Detalle abre los expedientes asociados", async () => {
  const w = montar({ id: 42, expediente: "2026MBL01647, 2026MBL01658", multiexpedienteflag: true });
  expect(w.text()).toContain("Varios");
  expect(w.text()).not.toContain("EXP-UNO");
  [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Ver Detalle"))!.click();
  await flushPromises();
  expect(requestMock).toHaveBeenCalledWith(expect.objectContaining({ url: import.meta.env.VITE_URL_MAIN + "solicitud_pago_detalle_expedientes/42" }));
  const texto = document.body.textContent ?? "";
  expect(texto).toContain("Expedientes Asociados");
  expect(texto).toContain("HYDE (GUANGZHOU)");
  expect(texto).toContain("Totales del Expediente (2)");
  expect(texto).toContain("17,300.00 USD"); // pricing
  expect(texto).toContain("420.00 USD"); // ganancia total
  w.unmount();
});

test("un expediente con varios clientes dice Cliente Varios y Ver Expediente abre su Control de Gastos", async () => {
  requestMock.mockResolvedValue({
    estadoflag: true,
    data: [
      { ...fila("2026MBL01436", "NO", 100, 90), id_master: 1436, cliente: "ALFREDO, DAIVITS", clientes_cantidad: 2 },
      { ...fila("2026MBL01647", "SI", 9500, 9200), clientes_cantidad: 1 },
    ],
  });
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  const w = montar({ id: 42, expediente: "2026MBL01436, 2026MBL01647", multiexpedienteflag: true });
  [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Ver Detalle"))!.click();
  await flushPromises();
  const texto = document.body.textContent ?? "";
  expect(texto).toContain("Cliente Varios");
  expect(texto).toContain("PIC CARGO SAC");
  [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Ver Expediente"))!.click();
  expect(open).toHaveBeenCalledWith("/home/folderBilling/editControlGastos/view/1436/1", "Instructivo", "width=1593,height=1293");
  open.mockRestore();
  w.unmount();
});

const botonesQuitar = () => [...document.querySelectorAll<HTMLButtonElement>("button[aria-label^='Quitar el expediente']")];

test("quitar un expediente pide confirmación y clave, lo quita y avisa al listado", async () => {
  const w = montar({ id: 42, expediente: "2026MBL01647, 2026MBL01658", multiexpedienteflag: true });
  [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Ver Detalle"))!.click();
  await flushPromises();
  expect(botonesQuitar()).toHaveLength(2);
  requestMock.mockResolvedValueOnce({ estadoflag: true, mensaje: "Se quitó el expediente" })
    .mockResolvedValueOnce({ estadoflag: true, data: [fila("2026MBL01647", "SI", 9500, 9200)] });
  botonesQuitar()[1].click();
  await flushPromises();
  expect(swalMock).toHaveBeenCalledTimes(1);
  expect(adminMock).toHaveBeenCalledTimes(1);
  expect(requestMock).toHaveBeenCalledWith(expect.objectContaining({
    method: "put",
    url: import.meta.env.VITE_URL_MAIN + "solicitud_pago_quitar_expediente/42",
    data: { id_master: 1, correlativo: "0001", autorizacion: { usuario: "admin", clave: "123" } },
  }));
  expect(notifyMock).toHaveBeenCalledWith("Se quitó el expediente");
  expect(w.emitted("actualizado")).toHaveLength(1);
  // queda uno solo: ya no se puede quitar (eso es eliminar la solicitud)
  expect(botonesQuitar()).toHaveLength(0);
  w.unmount();
});

test("si cancela la confirmación no se quita nada", async () => {
  swalMock.mockResolvedValue({ isConfirmed: false });
  const w = montar({ id: 42, expediente: "2026MBL01647, 2026MBL01658", multiexpedienteflag: true });
  [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Ver Detalle"))!.click();
  await flushPromises();
  botonesQuitar()[0].click();
  await flushPromises();
  expect(adminMock).not.toHaveBeenCalled();
  expect(requestMock).toHaveBeenCalledTimes(1);
  expect(w.emitted("actualizado")).toBeUndefined();
  w.unmount();
});

test("Añadir expediente lista los disponibles, pide confirmación y clave y los suma a la solicitud", async () => {
  const w = montar({ id: 42, expediente: "2026MBL01647, 2026MBL01658", multiexpedienteflag: true });
  [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Ver Detalle"))!.click();
  await flushPromises();
  requestMock.mockResolvedValueOnce({
    estadoflag: true,
    data: [{
      id_master: 77, expediente: "2026MBL01700", id_correlativo: 9, correlativo: "0001", moneda: "USD",
      monto: 450, monto_pricing: 500, ganancia: 50, fecha_disponibilidad: "2026-12-20", solicitud_rechazada: null,
    }],
  });
  [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Añadir expediente"))!.click();
  await flushPromises();
  expect(requestMock).toHaveBeenLastCalledWith(expect.objectContaining({
    url: import.meta.env.VITE_URL_MAIN + "solicitud_pago_expedientes_disponibles/42",
  }));
  expect(document.body.textContent).toContain("2026MBL01700");
  // marcar el expediente (checkbox de la fila) y añadir
  const fila = [...document.querySelectorAll("tr")].find((tr) => tr.textContent?.includes("2026MBL01700"))!;
  fila.querySelector<HTMLInputElement>("input[type=checkbox]")!.click();
  await flushPromises();
  expect(document.body.textContent).toContain("29,000.00 USD"); // 28,550 + 450
  requestMock.mockResolvedValueOnce({ estadoflag: true, mensaje: "Se añadieron 1 expediente(s)" })
    .mockResolvedValueOnce({ estadoflag: true, data: [fila_("2026MBL01647"), fila_("2026MBL01658"), fila_("2026MBL01700")] });
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith("Añadir (1)"))!.click();
  await flushPromises();
  expect(swalMock).toHaveBeenCalledTimes(1);
  expect(adminMock).toHaveBeenCalledTimes(1);
  expect(requestMock).toHaveBeenCalledWith(expect.objectContaining({
    method: "put",
    url: import.meta.env.VITE_URL_MAIN + "solicitud_pago_agregar_expedientes/42",
    data: {
      expedientes: [{ id_master: 77, id_correlativo: 9, comentario: null }],
      autorizacion: { usuario: "admin", clave: "123" },
    },
  }));
  expect(notifyMock).toHaveBeenCalledWith("Se añadieron 1 expediente(s)");
  expect(w.emitted("actualizado")).toHaveLength(1);
  expect(document.body.textContent).toContain("Totales del Expediente (3)");
  w.unmount();
});

function fila_(expediente: string) {
  return fila(expediente, "SI", 100, 90);
}
