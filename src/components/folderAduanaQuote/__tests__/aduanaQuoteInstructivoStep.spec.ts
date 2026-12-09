import { computed, ref } from "vue";
import { describe, expect, test, vi } from "vitest";
import { flushPromises, shallowMount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import http from "@/api/http";
import AduanaQuoteInstructivoStep from "@/components/folderAduanaQuote/AduanaQuoteInstructivoStep.vue";
import AprobarDestinoDialog from "@/components/comun/AprobarDestinoDialog.vue";
import FileSequenceInstructivo from "@/components/comun/FileSequenceInstructivo.vue";
import { approveAduanaQuote, getAduanaInstructivoData } from "../aduanaQuoteInstructivoApi";
import { reversarCotizacion } from "@/utils/reversarCotizacion";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import { useAppStore } from "@/stores/app";
import { usePricingStore } from "@/stores/pricing";
import Swal from "sweetalert2";
import moment from "moment";
import { savedQuote } from "./savedQuoteFixture";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("@/utils/reversarCotizacion", () => ({ reversarCotizacion: vi.fn(async () => false) }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn(async () => ({ isConfirmed: true })) } }));
const traffic = vi.hoisted(() => ({
  sendQuote: vi.fn(async () => true),
  load: vi.fn(async () => {}),
  reloadQuote: undefined as (() => Promise<unknown>) | undefined,
}));
vi.mock("@/composables/useQuoteTrafficSend", () => ({
  useQuoteTrafficSend: (options: { reloadQuote?: () => Promise<unknown> }) => {
    traffic.reloadQuote = options.reloadQuote;
    return {
      target: ref("TRAFFIC"),
      targets: computed(() => ["OPERATIONS", "TRAFFIC"]),
      pendingFile: computed(() => null),
      goesToTraffic: computed(() => true),
      trafficFile: ref(null),
      load: traffic.load,
      sendQuote: traffic.sendQuote,
    };
  },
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

const mountStep = async (
  validUntil = "2099-12-31",
  { approvedAt = null, consolidatedWith = null }: { approvedAt?: string | null; consolidatedWith?: string | null } = {},
) => {
  setActivePinia(createPinia());
  sessionStorage.setItem("dataUser", JSON.stringify([{ id: 5, id_branch: 1, id_pais: 1 }]));
  useAduanaQuoteStore().saved = savedQuote({ approved_at: approvedAt, options: [{ ...savedQuote().options[1]!, valid_until: validUntil }] });
  const pricing = usePricingStore();
  for (const loader of ["getShipment", "getModality", "getIncoterms", "getPersonalPricing"] as const) {
    vi.spyOn(pricing, loader).mockResolvedValue(undefined as never);
  }
  vi.spyOn(useAppStore(), "cargarProveedores").mockResolvedValue(undefined as never);
  const wrapper = shallowMount(AduanaQuoteInstructivoStep, { props: { consolidatedWith }, global: { renderStubDefaultSlot: true } });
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

  test("staying in the quote after sending it to Tráfico offers its instructivo and its reversal without reloading the page", async () => {
    const { wrapper } = await mountStep();
    expect(wrapper.text()).not.toContain("Ver Instructivo");
    const approved = savedQuote({ approved_at: "2026-12-08T10:00:00" });
    vi.mocked(http).mockResolvedValueOnce({ data: { estadoflag: true, mensaje: "", tipomensaje: "", data: [{ quote: approved }] } } as never);
    const answer = await getAduanaInstructivoData("1");
    vi.mocked(getAduanaInstructivoData).mockResolvedValueOnce({ ...answer, data: [{ ...answer.data[0]!, code_house: "H-1" }] } as never);

    await traffic.reloadQuote?.();
    await flushPromises();

    expect(wrapper.text()).toContain("Ver Instructivo");
    expect(wrapper.text()).toContain("Reversar Aprobación");
  });

  test("a consolidated quote offers no send and says where it is sent from", async () => {
    const { wrapper } = await mountStep("2099-12-31", { consolidatedWith: "45" });

    expect(wrapper.findComponent(AprobarDestinoDialog).props("targets")).toEqual([]);
    expect(wrapper.text()).not.toContain("Enviar a Operaciones / Tráfico");
    expect(wrapper.text()).toContain("Esta cotización está consolidada con la de Pricing 45. Se envía desde ahí.");
  });

  test("a sent consolidated quote says it is reversed from Pricing instead of reversing", async () => {
    const answer = await getAduanaInstructivoData("1");
    vi.mocked(getAduanaInstructivoData).mockResolvedValueOnce({ ...answer, data: [{ ...answer.data[0]!, code_house: "H-1" }] } as never);
    const { wrapper } = await mountStep("2099-12-31", { approvedAt: "2026-12-01T10:00:00", consolidatedWith: "45" });

    await wrapper.findAll("v-btn-stub").find((button) => button.text().includes("Reversar"))!.trigger("click");

    expect(reversarCotizacion).not.toHaveBeenCalled();
    expect(Swal.fire).toHaveBeenCalledWith(
      expect.objectContaining({ text: "Esta cotización está consolidada con la de Pricing 45. Se reversa desde ahí." }),
    );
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
