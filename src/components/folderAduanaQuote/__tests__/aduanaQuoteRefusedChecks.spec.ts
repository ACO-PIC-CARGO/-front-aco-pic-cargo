import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import Swal from "sweetalert2";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import AduanaQuoteComparisonStep from "@/components/folderAduanaQuote/AduanaQuoteComparisonStep.vue";
import AduanaQuoteServices from "@/components/folderAduanaQuote/AduanaQuoteServices.vue";
import { lineFromCandidate, newOption } from "@/components/folderAduanaQuote/aduanaQuoteLines";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { CostCandidate } from "@/types/aduanaQuote";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));

const CANDIDATE: CostCandidate = {
  id: "100", service_id: "1", service: "Despacho", service_position: 1, concept: "A", billing_nature: "AGENT_FEE",
  provider_id: null, provider: null, basis: "QUANTITY", multiplier_code: null, quantity_unit: "trámite", default_quantity: "1",
  included_lines: null, cost: "0", sale: "1000", minimum: "0", use_minimum: false, preloaded: true, tax_ids: [],
};

let wrapper: VueWrapper | undefined;

const mounted = (component: typeof AduanaQuoteServices | typeof AduanaQuoteComparisonStep) => {
  wrapper = mount(component, { global: { plugins: [createVuetify({ components, directives })] }, attachTo: document.body });
  return wrapper.element.parentElement!.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
};

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
  const store = useAduanaQuoteStore();
  store.header.modality_id = 1;
  store.header.shipment_id = 3;
  store.services = [{ service_id: "1", name: "Despacho", position: 1, included: true }];
  store.options = [{ ...newOption(1, "2026-11-29"), lines: [lineFromCandidate(CANDIDATE, [])] }, newOption(2, "2026-11-29")];
});

afterEach(() => wrapper?.unmount());

test("a service kept after the warning stays checked, so one click is enough to try again", async () => {
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: false } as never);
  mounted(AduanaQuoteServices)[0]!.click();
  await flushPromises();

  expect(document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(true);

  document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
  await flushPromises();
  expect(Swal.fire).toHaveBeenCalledTimes(2);
  expect(useAduanaQuoteStore().services[0]!.included).toBe(true);
});

test("the only used option stays checked after the warning", async () => {
  mounted(AduanaQuoteComparisonStep)[0]!.click();
  await flushPromises();

  expect(document.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(true);
  expect(useAduanaQuoteStore().options[0]!.selected).toBe(true);
});
