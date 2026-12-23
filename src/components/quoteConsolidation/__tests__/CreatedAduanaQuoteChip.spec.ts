import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import http from "@/api/http";
import LinkedQuoteChip from "@/components/comun/LinkedQuoteChip.vue";
import CreatedAduanaQuoteChip from "@/components/quoteConsolidation/CreatedAduanaQuoteChip.vue";

const canOpen = vi.hoisted(() => vi.fn());
vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("@/composables/usePermissions", () => ({ usePermissions: () => ({ canOpen }) }));

const httpMock = vi.mocked(http as unknown as (config: { url: string }) => Promise<{ data: unknown }>);
const CREATED = { estadoflag: true, mensaje: "", tipomensaje: "", data: [{ id: "50", code: "11-A" }] };
const NONE = { estadoflag: false, mensaje: "No se encontraron registros", tipomensaje: "TMSGINF", data: [] };

const chipOf = async (answer: object | Error) => {
  httpMock.mockImplementation(async () => {
    if (answer instanceof Error) throw answer;
    return { data: answer };
  });
  const wrapper = mount(CreatedAduanaQuoteChip, {
    props: { quoteId: "77" },
    global: { plugins: [createVuetify({ components })], stubs: { RouterLink: true } },
  });
  await flushPromises();
  return wrapper.findComponent(LinkedQuoteChip);
};

beforeEach(() => {
  vi.resetAllMocks();
  canOpen.mockReturnValue(true);
});

test("a Pricing quote names the Aduanas quote it created and links to it", async () => {
  const chip = await chipOf(CREATED);

  expect(httpMock.mock.calls[0]![0].url).toContain("aduana_quote_created_from_pricing/77");
  expect(chip.props()).toEqual({ label: "Creó la cotización de Aduanas 11-A", to: { name: "aduanaQuoteView", params: { quoteId: "50" } } });
});

test("without permission to open Aduanas quotes it is named without a link", async () => {
  canOpen.mockReturnValue(false);

  expect((await chipOf(CREATED)).props("to")).toBeUndefined();
});

test.each([
  ["it created none", NONE],
  ["the answer fails", new Error("network")],
])("nothing is shown when %s", async (_, answer) => {
  expect((await chipOf(answer)).exists()).toBe(false);
});
