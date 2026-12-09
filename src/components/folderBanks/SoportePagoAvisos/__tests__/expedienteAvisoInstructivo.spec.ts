import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import http from "@/api/http";
import ExpedienteNuevoAviso from "../ExpedienteNuevoAviso.vue";
import SoportePagoAvisoPopup from "../SoportePagoAvisoPopup.vue";
import { DISMISS_GUARD_MS } from "../useSoportePagoAvisoInbox";
import type { AvisoExpedienteDatos, SoportePagoAviso } from "../soportePagoAviso";

const resolve = vi.hoisted(() => vi.fn(() => ({ href: "/opened" })));
vi.mock("vue-router", () => ({ useRouter: () => ({ resolve, push: vi.fn() }) }));
vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("@/utils/sesion", () => ({ sessionBranchId: () => 1 }));
Object.defineProperty(window, "visualViewport", {
  value: { width: 1024, height: 768, addEventListener() {}, removeEventListener() {} },
  configurable: true,
});
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const trafficNotice = (datos: AvisoExpedienteDatos): SoportePagoAviso => ({
  aviso_id: "9", tipo: "EXP_TRAFICO", branch_id: 1, solicitud_id: 0, quote_id: null, quote_code: null, cliente: null,
  expediente: null, house: null, proveedor: null, monto: null, moneda: null, fechapago: null, usuario: "czuritar",
  created_at: "2026-12-08 10:00", datos,
});

async function openInstructivoOf(datos: AvisoExpedienteDatos) {
  vi.mocked(http).mockResolvedValue({ data: { estadoflag: true, data: [trafficNotice(datos)] } } as never);
  const wrapper = mount(SoportePagoAvisoPopup, {
    props: { socket: { on: vi.fn(), off: vi.fn() } },
    global: { plugins: [createVuetify({ components })], stubs: { ExpedienteNuevoAviso: true } },
  });
  await flushPromises();
  vi.advanceTimersByTime(DISMISS_GUARD_MS);
  wrapper.findComponent(ExpedienteNuevoAviso).vm.$emit("instructivo");
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.spyOn(window, "open").mockReturnValue(null);
  resolve.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("the notice of an Aduanas quote opens that quote's instructivo in Aduanas, never a Pricing quote with the same id", async () => {
  await openInstructivoOf({ quote_kind: "ADUANA_QUOTE", id_quote: 4908 });

  expect(resolve).toHaveBeenCalledWith({ name: "aduanaQuoteView", params: { quoteId: 4908 }, query: { step: "5" } });
  expect(window.open).toHaveBeenCalledWith("/opened", "_blank", "noopener");
});

test("the notice of a Pricing quote opens its instructivo in Pricing", async () => {
  await openInstructivoOf({ quote_kind: "PRICING", id_quote: 15376 });

  expect(resolve).toHaveBeenCalledWith({ name: "verQuote", params: { id: 15376, step: 5 } });
});
