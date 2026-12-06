import { computed, ref } from "vue";
import { describe, expect, test, vi } from "vitest";
import { flushPromises, shallowMount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import AduanaQuoteInstructivoStep from "@/components/folderAduanaQuote/AduanaQuoteInstructivoStep.vue";
import AprobarDestinoDialog from "@/components/comun/AprobarDestinoDialog.vue";
import FileSequenceInstructivo from "@/components/comun/FileSequenceInstructivo.vue";
import { approveAduanaQuote } from "../aduanaQuoteInstructivoApi";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { useAppStore } from "@/stores/app";
import { usePricingStore } from "@/stores/pricing";
import Swal from "sweetalert2";
import moment from "moment";
import { savedQuote } from "./savedQuoteFixture";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn(async () => ({ isConfirmed: true })) } }));
const traffic = vi.hoisted(() => ({ sendQuote: vi.fn(async () => true), load: vi.fn(async () => {}) }));
vi.mock("@/composables/useQuoteTrafficSend", () => ({
  useQuoteTrafficSend: () => ({
    target: ref("TRAFFIC"),
    targets: computed(() => ["OPERATIONS", "TRAFFIC"]),
    pendingFile: computed(() => null),
    goesToTraffic: computed(() => true),
    trafficFile: ref(null),
    load: traffic.load,
    sendQuote: traffic.sendQuote,
  }),
}));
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

const mountStep = async (validUntil = "2099-12-31") => {
  setActivePinia(createPinia());
  sessionStorage.setItem("dataUser", JSON.stringify([{ id: 5, id_branch: 1, id_pais: 1 }]));
  useAduanaQuoteStore().saved = savedQuote({ approved_at: null, options: [{ ...savedQuote().options[1]!, valid_until: validUntil }] });
  const pricing = usePricingStore();
  for (const loader of ["getShipment", "getModality", "getIncoterms", "getPersonalPricing"] as const) {
    vi.spyOn(pricing, loader).mockResolvedValue(undefined as never);
  }
  vi.spyOn(useAppStore(), "cargarProveedores").mockResolvedValue(undefined as never);
  const wrapper = shallowMount(AduanaQuoteInstructivoStep, { global: { renderStubDefaultSlot: true } });
  await flushPromises();
  return { wrapper, pricing };
};

describe("step 5 of an Aduanas quote", () => {
  test("choosing Tráfico sends the quote to Tráfico after the instructivo instead of approving it", async () => {
    const { wrapper } = await mountStep();

    wrapper.findComponent(AprobarDestinoDialog).vm.$emit("continuar");
    await flushPromises();
    wrapper.findComponent(FileSequenceInstructivo).vm.$emit("continuar");
    await flushPromises();

    expect(traffic.sendQuote).toHaveBeenCalledTimes(1);
    expect(approveAduanaQuote).not.toHaveBeenCalled();
  });

  test("going to Tráfico skips the Operaciones validity warning, as Pricing", async () => {
    const { wrapper } = await mountStep(moment().add(5, "days").format("YYYY-MM-DD"));

    wrapper.findComponent(AprobarDestinoDialog).vm.$emit("continuar");
    await flushPromises();
    wrapper.findComponent(FileSequenceInstructivo).vm.$emit("continuar");
    await flushPromises();

    expect(Swal.fire).not.toHaveBeenCalledWith(expect.objectContaining({ confirmButtonText: "Enviar a Operaciones." }));
    expect(traffic.sendQuote).toHaveBeenCalled();
  });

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
