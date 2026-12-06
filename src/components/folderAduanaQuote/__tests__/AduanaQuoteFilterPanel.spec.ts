import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { h } from "vue";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import { VLayout } from "vuetify/components";
import { useAduanaQuoteStore } from "@/stores/aduanaQuote";
import AduanaQuoteFilterPanel from "../AduanaQuoteFilterPanel.vue";

vi.mock("@/api/http", () => ({ default: vi.fn() }));

const vuetify = createVuetify({ components, directives });
const NO_FILTERS = { client_id: null, marketing_id: null, status_id: null, pricing_user_id: null, seller_id: null, modality_id: null, shipment_id: null, incoterm_id: null };

beforeEach(() => {
  document.body.innerHTML = "";
  setActivePinia(createPinia());
});

test("the chosen Pricing user and executive are shown by name", async () => {
  useAduanaQuoteStore().people = [{ id: 4, nombrecompleto: "ANA PRICING" }, { id: 5, nombrecompleto: "LUIS VENTAS" }] as never;
  const filters = { ...NO_FILTERS, pricing_user_id: 4, seller_id: 5 };

  mount(() => h(VLayout, () => h(AduanaQuoteFilterPanel, { modelValue: true, filters, from: null, to: null, dated: true })), {
    global: { plugins: [vuetify] },
    attachTo: document.body,
  });
  await flushPromises();

  expect(document.body.textContent).toContain("ANA PRICING");
  expect(document.body.textContent).toContain("LUIS VENTAS");
});
