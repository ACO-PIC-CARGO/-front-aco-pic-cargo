import { describe, expect, test, vi } from "vitest";
import { flushPromises, shallowMount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import AduanaQuoteInstructivoStep from "@/components/folderAduanaQuote/AduanaQuoteInstructivoStep.vue";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { useAppStore } from "@/stores/app";
import { usePricingStore } from "@/stores/pricing";
import { savedQuote } from "./savedQuoteFixture";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));
vi.mock("vue-router", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push: vi.fn() }),
  useRoute: () => ({ query: {} }),
}));
vi.mock("@/composables/usePermissions", () => ({ usePermissions: () => ({ can: () => true }) }));
vi.mock("../aduanaQuoteInstructivoApi", () => ({
  getAduanaInstructivoData: vi.fn(async () => ({
    estadoflag: true,
    mensaje: "",
    tipomensaje: "",
    data: [
      {
        client_document: "20123456789", client_address: "Av. Demo 123", client_email: null,
        id_house: null, code_house: null, id_master: null, code_master: null, master_folder: null,
      },
    ],
  })),
  approveAduanaQuote: vi.fn(),
  printAduanaInstructivo: vi.fn(),
}));

describe("step 5 of an Aduanas quote", () => {
  test("leaving it gives the Pricing store back to Pricing, so other screens never save into the Aduanas quote", async () => {
    setActivePinia(createPinia());
    useAduanaQuoteStore().saved = savedQuote({ approved_at: null });
    const pricing = usePricingStore();
    const app = useAppStore();
    for (const loader of ["getShipment", "getModality", "getIncoterms", "getPersonalPricing"] as const) {
      vi.spyOn(pricing, loader).mockResolvedValue(undefined as never);
    }
    vi.spyOn(app, "cargarProveedores").mockResolvedValue(undefined as never);

    const wrapper = shallowMount(AduanaQuoteInstructivoStep);
    await flushPromises();
    expect(pricing.quoteKind).toBe("ADUANA_QUOTE");

    wrapper.unmount();

    expect(pricing.quoteKind).toBe("PRICING");
  });
});
