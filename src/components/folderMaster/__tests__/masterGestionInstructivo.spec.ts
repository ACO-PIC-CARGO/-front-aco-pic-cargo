import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import http from "@/api/http";
import MasterGestionBanner from "../MasterGestionBanner.vue";
import MasterGestionPendienteModal from "../MasterGestionPendienteModal.vue";
import type { AvisoExpedienteDatos } from "@/components/folderBanks/SoportePagoAvisos/soportePagoAviso";

const resolve = vi.hoisted(() => vi.fn(() => ({ href: "/opened" })));
vi.mock("vue-router", () => ({ useRouter: () => ({ resolve }) }));
vi.mock("@/api/http", () => ({ default: vi.fn() }));

async function openInstructivoOfUnmanagedMaster(datos: AvisoExpedienteDatos) {
  const unmanaged = { gestion_confirmada: false, gestion_fecha: null, gestion_usuario: null, datos };
  vi.mocked(http).mockResolvedValue({ data: { estadoflag: true, data: [unmanaged] } } as never);
  const wrapper = mount(MasterGestionBanner, {
    props: { masterId: 7 },
    global: {
      plugins: [createVuetify({ components })],
      stubs: { VDialog: { template: "<div><slot /></div>" }, MasterGestionPendienteModal: true },
    },
  });
  await flushPromises();
  wrapper.findComponent(MasterGestionPendienteModal).vm.$emit("instructivo");
}

beforeEach(() => {
  vi.spyOn(window, "open").mockReturnValue(null);
  resolve.mockClear();
});
afterEach(() => vi.restoreAllMocks());

test("the master of an Aduanas quote opens that quote's instructivo in Aduanas, never a Pricing quote with the same id", async () => {
  await openInstructivoOfUnmanagedMaster({ quote_kind: "ADUANA_QUOTE", id_quote: 4908 });

  expect(resolve).toHaveBeenCalledWith({ name: "aduanaQuoteView", params: { quoteId: 4908 }, query: { step: "5" } });
  expect(window.open).toHaveBeenCalledWith("/opened", "_blank", "noopener");
});
