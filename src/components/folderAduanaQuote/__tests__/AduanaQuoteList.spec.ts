import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { h } from "vue";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import { VLayout } from "vuetify/components";
import http from "@/api/http";
import type { AduanaQuoteListRow, AduanaQuoteView } from "@/types/aduanaQuote";
import AduanaQuoteList from "../AduanaQuoteList.vue";

vi.mock("@/api/http", () => ({ default: vi.fn() }));
vi.mock("@/composables/usePermissions", () => ({ usePermissions: () => ({ can: () => true }) }));

const vuetify = createVuetify({ components, directives });
const httpMock = vi.mocked(http as unknown as (config: { url: string; params?: Record<string, unknown> }) => Promise<{ data: unknown }>);
const answered = (data: unknown[]) => ({ data: { estadoflag: true, mensaje: "", tipomensaje: "", data } });

const draftRow = (): Partial<AduanaQuoteListRow> => ({
  id: "91", number: 12, created_on: "2026-12-06", created_time: "10:00", client: "CLIENTE SA", status: "COTIZANDO", status_code: 3,
  is_complete: false, approved: false, total_count: "1", message_count: 0, pricing_request_blocked: true,
});
const CHIP = { id: 3, nombre_estado: "COTIZANDO SEGURO", cantidad: "1", color: "red" };

const listCalls = () => httpMock.mock.calls.map(([config]) => config).filter((config) => config.url.endsWith("aduana_quotes"));

const mountList = async (view: AduanaQuoteView) => {
  mount(() => h(VLayout, () => h(AduanaQuoteList, { view })), {
    global: { plugins: [vuetify], stubs: { RouterLink: true } },
    attachTo: document.body,
  });
  await flushPromises();
};

beforeEach(() => {
  document.body.innerHTML = "";
  setActivePinia(createPinia());
  sessionStorage.setItem("dataUser", JSON.stringify([{ id: 1, id_branch: 1 }]));
  httpMock.mockReset();
  httpMock.mockImplementation(async ({ url }) => {
    if (url.endsWith("aduana_quotes")) return answered([draftRow()]);
    if (url.endsWith("aduana_quote_status_summary")) return answered([CHIP]);
    return answered([]);
  });
});

test.each(["", "pending_send", "returned"] as const)("a draft is labeled Borrador (view %j)", async (view) => {
  await mountList(view);

  expect(document.body.textContent).toContain("12-A");
  expect(document.body.textContent).toContain("Borrador");
});

test("clicking a status chip lists only that status, from the first page", async () => {
  await mountList("");

  const chip = [...document.querySelectorAll(".v-chip")].find((item) => item.textContent?.includes("COTIZANDO SEGURO Total: 1"));
  (chip as HTMLElement).click();
  await flushPromises();

  expect(listCalls().at(-1)?.params).toMatchObject({ status_id: 3, offset: 0 });
});
