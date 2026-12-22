import { beforeEach, expect, test, vi } from "vitest";
import { reactive } from "vue";
import { shallowMount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import AdValoremCertificado from "@/components/folderPricing/AdValoremCertificado.vue";
import { usePricingStore } from "@/stores/pricing";
import type { AdValoremCotizacion } from "@/types/cotizacion";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("@/router", () => ({ default: { push: vi.fn(), currentRoute: { value: { params: {} } } } }));

const answer = (wrapper: ReturnType<typeof shallowMount>, value: boolean) =>
  wrapper.findComponent({ name: "VSelect" }).vm.$emit("update:modelValue", value);

beforeEach(() => setActivePinia(createPinia()));

test("Pricing keeps its answer in its own store", () => {
  const pricing = usePricingStore();
  answer(shallowMount(AdValoremCertificado), true);

  expect(pricing.datosPrincipales.advalorem).toMatchObject({ exonera: true });
});

test("another module's answer goes to that module and never to the Pricing store", () => {
  const pricing = usePricingStore();
  const aduana = reactive<AdValoremCotizacion>({ exonera: true, partida: "8471.30", captura: { id: 5, ruta: "a.pdf", name: "a.pdf" } });
  answer(shallowMount(AdValoremCertificado, { props: { modelValue: aduana } }), false);

  expect(aduana).toEqual({ exonera: false, partida: "", captura: null });
  expect(pricing.datosPrincipales.advalorem).toBeUndefined();
});
