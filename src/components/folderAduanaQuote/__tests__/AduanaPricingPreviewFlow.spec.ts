import { defineComponent, nextTick, shallowRef } from "vue";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import Swal from "sweetalert2";
import AduanaPricingPreviewFlow from "@/components/folderAduanaQuote/AduanaPricingPreviewFlow.vue";

const hold = vi.fn<(id: unknown) => Promise<string | null>>();
const release = vi.fn();
/** Stands for Pricing's notes component: its report type, preview, print and WhatsApp dialogs. */
const pricingDialogsOpen = shallowRef(false);
const openPricingFlow = vi.fn(() => (pricingDialogsOpen.value = true));

vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));
vi.mock("@/components/quoteConsolidation/usePricingQuoteHold", () => ({ usePricingQuoteHold: () => ({ hold, release }) }));
// __esModule lets defineAsyncComponent take the default export instead of the module itself.
vi.mock("@/components/folderPricing/VerComponent/NotasComponent.vue", () => ({
  __esModule: true,
  default: defineComponent({
    setup(_, { expose }) {
      expose({ abrirModalTipoReportePreview: openPricingFlow, previewOpen: pricingDialogsOpen });
      return () => null;
    },
  }),
}));

enableAutoUnmount(afterEach);

async function openFlow() {
  const wrapper = mount(AduanaPricingPreviewFlow, { props: { pricingQuoteId: 77 } });
  await (wrapper.vm as unknown as { open: () => Promise<void> }).open();
  // Pricing's notes component is imported on demand: let the import resolve and the component mount.
  for (let tick = 0; tick < 5; tick++) {
    await flushPromises();
    await nextTick();
  }
  return wrapper;
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  pricingDialogsOpen.value = false;
  hold.mockResolvedValue(null);
});

test("opening runs Pricing's preview flow on the held Pricing quote and keeps it held", async () => {
  await openFlow();

  expect(hold).toHaveBeenCalledWith(77);
  expect(openPricingFlow).toHaveBeenCalledTimes(1);
  expect(release).not.toHaveBeenCalled();
});

test("closing Pricing's dialogs gives the store back the Aduanas quote", async () => {
  await openFlow();

  pricingDialogsOpen.value = false;
  await flushPromises();

  expect(release).toHaveBeenCalledTimes(1);
});

test("a Pricing quote that cannot be held says why and opens nothing", async () => {
  hold.mockResolvedValue("A la cotización de Pricing 14962 le falta el incoterm. Complétala en Pricing y vuelve a intentarlo.");

  await openFlow();

  expect(openPricingFlow).not.toHaveBeenCalled();
  expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ icon: "error", text: expect.stringContaining("le falta el incoterm") }));
});
