import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import Swal from "sweetalert2";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import AduanaQuoteComparisonStep from "@/components/folderAduanaQuote/AduanaQuoteComparisonStep.vue";
import AduanaQuoteConcepts from "@/components/folderAduanaQuote/AduanaQuoteConcepts.vue";
import { lineFromConcept, newOption, sectionChecked } from "@/components/folderAduanaQuote/aduanaQuoteLines";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import type { ConceptCandidate } from "@/types/aduanaQuote";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));

const CANDIDATE: ConceptCandidate = {
  id: "100", section_id: "1", section: "Despacho", concept: "A", multiplier_code: "1", cost: "1000", minimum: "0", use_minimum: false,
};

let wrapper: VueWrapper | undefined;

const show = (component: typeof AduanaQuoteConcepts | typeof AduanaQuoteComparisonStep) => {
  wrapper = mount(component, { global: { plugins: [createVuetify({ components, directives })] }, attachTo: document.body });
};
const firstBox = () => document.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
const clickFirstBox = async () => {
  firstBox().click();
  await flushPromises();
};

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
  const store = useAduanaQuoteStore();
  store.header.modality_id = 1;
  store.header.aduana_subtype_id = 7;
  store.candidates = [CANDIDATE];
  store.options = [{ ...newOption(1, "2026-11-29"), lines: [{ ...lineFromConcept(CANDIDATE), unit_sale: "1500" }] }, newOption(2, "2026-11-29")];
});

afterEach(() => wrapper?.unmount());

test("a section with an edited concept kept after the warning stays checked, so one click is enough to try again", async () => {
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: false } as never);
  show(AduanaQuoteConcepts);

  await clickFirstBox();
  expect(firstBox().checked).toBe(true);

  await clickFirstBox();
  expect(Swal.fire).toHaveBeenCalledTimes(2);
  expect(sectionChecked(useAduanaQuoteStore().options, CANDIDATE.section)).toBe(true);
});

test("a section with costs asks before it is unchecked, even when nothing was edited", async () => {
  vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: true } as never);
  useAduanaQuoteStore().options = [{ ...newOption(1, "2026-11-29"), lines: [lineFromConcept(CANDIDATE)] }];
  show(AduanaQuoteConcepts);

  await clickFirstBox();

  expect(Swal.fire).toHaveBeenCalledWith(expect.objectContaining({ titleText: "¿Quitar la sección «Despacho»?" }));
  expect(sectionChecked(useAduanaQuoteStore().options, CANDIDATE.section)).toBe(false);
});

test("before Costos has an option a section is unchecked without asking: there are no costs to lose", async () => {
  useAduanaQuoteStore().options = [];
  show(AduanaQuoteConcepts);

  await clickFirstBox();

  expect(Swal.fire).not.toHaveBeenCalled();
  expect(useAduanaQuoteStore().isSectionIncluded(CANDIDATE.section)).toBe(false);
});

test("the only used option stays checked after the warning", async () => {
  show(AduanaQuoteComparisonStep);

  await clickFirstBox();

  expect(firstBox().checked).toBe(true);
  expect(useAduanaQuoteStore().options[0]!.selected).toBe(true);
});
