import { beforeEach, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import Swal from "sweetalert2";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import AduanaPricingRequestButton from "../AduanaPricingRequestButton.vue";
import { getAduanaPricingRequestInfo, requestAduanaPricing } from "../aduanaQuoteFlowApi";
import { aduanaThreadVersion } from "../useAduanaThread";

vi.mock("../aduanaQuoteFlowApi", () => ({
  getAduanaPricingRequestInfo: vi.fn(),
  requestAduanaPricing: vi.fn(),
  listAduanaQuoteMessages: vi.fn().mockResolvedValue({ estadoflag: false, mensaje: "", tipomensaje: "TMSGINF", data: [] }),
  sendAduanaQuoteMessage: vi.fn(),
}));
vi.mock("sweetalert2", () => ({ default: { fire: vi.fn() } }));
vi.mock("@/composables/usePermissions", () => ({ usePermissions: () => ({ can: () => true }) }));

const vuetify = createVuetify({ components, directives });
const info = (fields = {}) => ({
  estadoflag: true, mensaje: "", tipomensaje: "", data: [{
    quote_code: "12-A", pricing_name: "ANA PRICING", pricing_notes: null, pending_since: null, can_request: true, blocked_reason: null,
    already_requested: false, client_name: "CLIENTE SA", transport_name: "Marítimo", shipment_label: "LCL INDIVIDUAL", ...fields,
  }],
});
const REQUESTED = { can_request: false, already_requested: true, blocked_reason: "Ya fue solicitada el 04/12/2026 10:00. Edita la cotización para volver a solicitarla." };

const buttons = () => [...document.querySelectorAll("button")];
const button = (text: string) => buttons().find((item) => item.textContent?.trim() === text);
const mountButton = async (props: Record<string, unknown>) => {
  const wrapper = mount(AduanaPricingRequestButton, { props: { quoteId: 50, ...props }, global: { plugins: [vuetify] }, attachTo: document.body });
  await flushPromises();
  return wrapper;
};

beforeEach(() => {
  document.body.innerHTML = "";
  vi.mocked(getAduanaPricingRequestInfo).mockReset();
  vi.mocked(requestAduanaPricing).mockReset();
  vi.mocked(Swal.fire).mockReset();
});

test("in the bar, a quote already requested cannot be requested again", async () => {
  vi.mocked(getAduanaPricingRequestInfo).mockResolvedValue(info(REQUESTED) as never);

  await mountButton({ activator: "text" });

  expect(button("YA FUE SOLICITADO")?.disabled).toBe(true);
  expect(button("SOLICITAR A PRICING")).toBeUndefined();
});

test("in a list row, a quote marked as requested cannot be requested again", async () => {
  await mountButton({ blocked: true, requestedAt: "04/12/2026 10:00" });

  expect(document.querySelector<HTMLButtonElement>("button[aria-label='Ya fue solicitado']")?.disabled).toBe(true);
  expect(getAduanaPricingRequestInfo).not.toHaveBeenCalled();
});

test("sending posts the trimmed note, refreshes the thread and blocks the button", async () => {
  vi.mocked(getAduanaPricingRequestInfo).mockResolvedValue(info() as never);
  vi.mocked(requestAduanaPricing).mockResolvedValue({ estadoflag: true, mensaje: "Enviamos la solicitud a ANA PRICING.", tipomensaje: "TMSGSUC", data: [] });
  const wrapper = await mountButton({});
  const version = aduanaThreadVersion.value;

  document.querySelector<HTMLButtonElement>("button[aria-label='Solicitar a pricing']")!.click();
  await flushPromises();
  const note = document.querySelector<HTMLTextAreaElement>("#aduana-pricing-request-note")!;
  note.value = "  Revisar el flete  ";
  note.dispatchEvent(new Event("input"));
  button("SOLICITAR A PRICING")!.click();
  await flushPromises();

  expect(requestAduanaPricing).toHaveBeenCalledWith(50, "Revisar el flete");
  expect(aduanaThreadVersion.value).toBe(version + 1);
  expect(wrapper.emitted("requested")).toEqual([["Revisar el flete"]]);
  expect(document.querySelector<HTMLButtonElement>("button[aria-label='Ya fue solicitado']")?.disabled).toBe(true);
});

test("a quote that cannot be requested says why and cannot be sent", async () => {
  const reason = "Esta cotización no tiene pricing asignado. Edítala y elige uno en el campo Pricing.";
  vi.mocked(getAduanaPricingRequestInfo).mockResolvedValue(info({ can_request: false, blocked_reason: reason }) as never);
  await mountButton({});

  document.querySelector<HTMLButtonElement>("button[aria-label='Solicitar a pricing']")!.click();
  await flushPromises();

  expect(document.body.textContent).toContain(reason);
  expect(button("SOLICITAR A PRICING")?.disabled).toBe(true);
});
