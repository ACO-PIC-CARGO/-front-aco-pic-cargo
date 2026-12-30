import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { defineComponent } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import { DISMISS_GUARD_MS, POSPONER_MS, useSoportePagoAvisoInbox } from "../useSoportePagoAvisoInbox";
import http from "@/api/http";
import { SOPORTE_PAGO_AVISO_EVENT, fechaCorta, montoConMoneda, type SoportePagoAviso } from "../soportePagoAviso";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("@/utils/sesion", () => ({ sessionBranchId: () => 1 }));

const aviso = (id: number, campos: Partial<SoportePagoAviso> = {}): SoportePagoAviso => ({
  aviso_id: String(id), tipo: "SOPORTE_SUBIDO", branch_id: 1, solicitud_id: 66, quote_id: 14083, quote_code: "15868",
  cliente: "DAVID VEGA ALFARO", expediente: "2026-01751-0002", house: "2026HBL002790", proveedor: "WENZHOU",
  monto: "1250.0000", moneda: "USD", fechapago: "2026-11-28", usuario: "czuritar", created_at: "2026-11-28 23:10",
  ...campos,
});

function montar() {
  const listeners = new Map<string, (a: SoportePagoAviso) => void>();
  const socket = { on: vi.fn((event: string, fn: (a: SoportePagoAviso) => void) => listeners.set(event, fn)), off: vi.fn() };
  let inbox!: ReturnType<typeof useSoportePagoAvisoInbox>;
  mount(defineComponent({ setup() { inbox = useSoportePagoAvisoInbox(socket); return () => null; } }));
  return { inbox, push: (a: SoportePagoAviso) => listeners.get(SOPORTE_PAGO_AVISO_EVENT)!(a) };
}

// GET pendientes devuelve "lista"; PUT visto responde vacío
function pendientes(lista: SoportePagoAviso[]) {
  vi.mocked(http).mockReset().mockImplementation((async (config: { method: string }) =>
    ({ data: config.method === "get" ? { estadoflag: true, data: lista } : { estadoflag: true } })) as never);
}
const visto = (id: string) =>
  vi.mocked(http).mock.calls.some(([config]) => (config as unknown as { url: string }).url.endsWith(`solicitud_pago_avisos/${id}/visto`));

const listo = () => vi.advanceTimersByTime(DISMISS_GUARD_MS);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  pendientes([]);
});
afterEach(() => vi.useRealTimers());

test("los pendientes y los que llegan en vivo se muestran una sola vez y de uno en uno", async () => {
  pendientes([aviso(1)]);
  const { inbox, push } = montar();
  await flushPromises();
  push(aviso(2));
  push(aviso(1));

  expect(inbox.pendientes.value).toBe(2);
  listo();
  expect(inbox.dismiss()?.aviso_id).toBe("1");
  expect(visto("1")).toBe(true);
  listo();
  expect(inbox.dismiss()?.aviso_id).toBe("2");
  expect(inbox.current.value).toBeNull();
});

test("no muestra avisos de otra sucursal", async () => {
  const { inbox, push } = montar();
  await flushPromises();
  push(aviso(3, { branch_id: 2 }));
  expect(inbox.current.value).toBeNull();
});

test("formatos de fecha y monto del aviso", () => {
  expect(fechaCorta("2026-11-27")).toBe("27-Nov-2026");
  expect(fechaCorta("2026-11-27 16:32")).toBe("27-Nov-2026 16:32");
  expect(fechaCorta(null)).toBe("—");
  expect(montoConMoneda("1250.0000", "USD")).toBe("1,250.00 USD");
});

test("con varias alertas, Cerrar las deja todas vistas", async () => {
  pendientes([aviso(1), aviso(2, { tipo: "COBRO_CONFIRMADO", codigo_cobro: "SC-000035" })]);
  const { inbox } = montar();
  await flushPromises();
  expect(inbox.avisos.value.map((a) => a.aviso_id)).toEqual(["1", "2"]);
  listo();
  expect(inbox.dismissAll().map((a) => a.aviso_id)).toEqual(["1", "2"]);
  await flushPromises();
  expect(inbox.pendientes.value).toBe(0);
  expect(visto("1") && visto("2")).toBe(true);
});

test("Ver más tarde lo deja pospuesto en el servidor y vuelve a salir a las 4 horas si sigue pendiente", async () => {
  vi.useFakeTimers();
  pendientes([aviso(5)]);
  const { inbox } = montar();
  await flushPromises();
  listo();
  expect(inbox.postpone()?.aviso_id).toBe("5");
  expect(inbox.current.value).toBeNull();
  expect(visto("5")).toBe(false);
  const pospuesto = vi.mocked(http).mock.calls.some(([config]) =>
    (config as unknown as { url: string; method: string }).url.endsWith("solicitud_pago_avisos/5/posponer"));
  expect(pospuesto).toBe(true);

  await vi.advanceTimersByTimeAsync(POSPONER_MS - 60_000);
  expect(inbox.current.value).toBeNull();
  await vi.advanceTimersByTimeAsync(2 * 60_000);
  await flushPromises();
  expect(inbox.current.value?.aviso_id).toBe("5");
});

test("Tráfico y Operaciones no se mezclan: cada grupo sale seguido y con su propio contador", async () => {
  pendientes([
    aviso(1, { tipo: "EXP_TRAFICO" }), aviso(2, { tipo: "EXP_CREADO" }), aviso(3, { tipo: "SOPORTE_SUBIDO" }),
    aviso(4, { tipo: "EXP_TRAFICO" }), aviso(5, { tipo: "EXP_CREADO" }), aviso(6, { tipo: "EXP_CREADO" }),
  ]);
  const { inbox, push } = montar();
  await flushPromises();
  push(aviso(7, { tipo: "EXP_TRAFICO" }));

  const vistos: string[] = [];
  while (inbox.current.value) {
    vistos.push(`${inbox.current.value.tipo} ${inbox.current.value.aviso_id} de ${inbox.pendientes.value}`);
    listo();
    inbox.dismiss();
  }
  expect(vistos).toEqual([
    "EXP_TRAFICO 1 de 3", "EXP_TRAFICO 4 de 2", "EXP_TRAFICO 7 de 1",
    "EXP_CREADO 2 de 3", "EXP_CREADO 5 de 2", "EXP_CREADO 6 de 1",
    "SOPORTE_SUBIDO 3 de 1",
  ]);
});
