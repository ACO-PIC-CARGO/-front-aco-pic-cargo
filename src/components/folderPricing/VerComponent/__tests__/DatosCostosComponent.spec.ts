import { expect, test, vi } from "vitest";
import { shallowMount } from "@vue/test-utils";
import { nextTick } from "vue";
import { createPinia, setActivePinia } from "pinia";
import DatosCostosComponent from "@/components/folderPricing/VerComponent/DatosCostosComponent.vue";
import { usePricingStore } from "@/stores/pricing";
import type { OpcionCosto } from "@/types/cotizacion";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("@/router", () => ({ default: { push: vi.fn(), currentRoute: { value: { params: {} } } } }));

test("costs that change after the quote opened, as when it is unified, are shown without opening it again", async () => {
  setActivePinia(createPinia());
  const pricing = usePricingStore();
  const optionNumber = (nro_propuesta: number, selected = true) => ({ nro_propuesta, selected, listCostos: [], listImpuestos: [], listNotasQuote: [] }) as unknown as OpcionCosto;
  pricing.page = 1;
  pricing.opcionCostos = [optionNumber(1)];
  const wrapper = shallowMount(DatosCostosComponent, { global: { renderStubDefaultSlot: true } });
  await nextTick();
  expect(wrapper.find("h1").text()).toContain("1");

  pricing.opcionCostos = [optionNumber(1, false), optionNumber(2)];
  await nextTick();

  expect(wrapper.find("h1").text()).toContain("2");
});
