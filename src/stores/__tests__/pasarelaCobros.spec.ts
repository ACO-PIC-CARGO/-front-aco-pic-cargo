import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

vi.mock("@/utils/request", () => ({
  request: vi.fn(),
  hasFailed: (response: { estadoflag: boolean; tipomensaje?: string }) => !response.estadoflag && response.tipomensaje !== "TMSGINF",
}));

import { request } from "@/utils/request";
import { estadoCobro, sePuedeCobrar, usePasarelaCobrosStore } from "@/stores/pasarelaCobros";
import type { Cobro } from "@/stores/pasarelaCobros";

const cobro = (overrides: Partial<Cobro> = {}): Cobro => ({
  id: 1,
  codigo: "PAG-00000001",
  descripcion: "Flete",
  cliente_nombre: null,
  cliente_correo: null,
  referencia: null,
  monto: "150.50",
  moneda: "USD",
  pagadoflag: false,
  rechazadoflag: false,
  en_procesoflag: false,
  status: true,
  respuesta_estado: null,
  respuesta_mensaje: null,
  pagado_at: null,
  created_at: "2026-12-24T15:00:00Z",
  creado_por: null,
  ...overrides,
});

describe("estadoCobro", () => {
  test.each([
    [{}, "pendiente", true],
    [{ rechazadoflag: true, respuesta_estado: "DECLINED" }, "rechazado", true],
    [{ en_procesoflag: true }, "en_proceso", false],
    [{ respuesta_estado: "AUTHORIZED_PENDING_REVIEW" }, "revision", false],
    [{ pagadoflag: true }, "pagado", false],
    [{ status: false }, "anulado", false],
    [{ pagadoflag: true, status: false }, "pagado", false],
  ] as const)("%o is %s (cobrable: %s)", (overrides, estado, cobrable) => {
    expect(estadoCobro(cobro(overrides))).toBe(estado);
    expect(sePuedeCobrar(cobro(overrides))).toBe(cobrable);
  });
});

describe("usePasarelaCobrosStore", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.mocked(request).mockReset();
  });

  test("loads the charges between the dates", async () => {
    vi.mocked(request).mockResolvedValue({ estadoflag: true, mensaje: "", tipomensaje: "", data: [cobro()] });
    const store = usePasarelaCobrosStore();

    expect(await store.loadCobros({ desde: "2026-12-01", hasta: "2026-12-24" })).toBeNull();
    expect(request).toHaveBeenCalledWith({ method: "get", url: "pasarela_cobros", params: { desde: "2026-12-01", hasta: "2026-12-24" } });
    expect(store.cobros).toHaveLength(1);
  });

  test("answers the server message when the list fails", async () => {
    vi.mocked(request).mockResolvedValue({ estadoflag: false, mensaje: "Sin permiso", tipomensaje: "TMSGADV", data: [] });
    expect(await usePasarelaCobrosStore().loadCobros({ desde: null, hasta: null })).toBe("Sin permiso");
  });

  test("pays with the transient token only, never the amount", async () => {
    vi.mocked(request).mockResolvedValue({ estadoflag: true, mensaje: "Pago aprobado.", tipomensaje: "TMSGEXI", data: [] });
    await usePasarelaCobrosStore().payCobro("PAG-00000001", "a.b.c");
    expect(request).toHaveBeenCalledWith({ method: "post", url: "pasarela_cobros/PAG-00000001/pagar", data: { transientToken: "a.b.c" } });
  });

  test("keeps the gateway off until the server says it is configured", async () => {
    vi.mocked(request).mockResolvedValue({ estadoflag: true, mensaje: "", tipomensaje: "", data: [{ habilitado: true, monedas: ["USD"], mensaje: null }] });
    const store = usePasarelaCobrosStore();
    expect(store.config.habilitado).toBe(false);
    await store.loadConfig();
    expect(store.config).toEqual({ habilitado: true, monedas: ["USD"], mensaje: null });
  });
});
