import { beforeEach, describe, expect, test, vi } from "vitest";
import { pricingRequestDetails } from "@/components/folderPricing/QuoteNotifications/quoteNoticeContent";
import { noticeAsQuoteNotice, requestPricingAfterSave, returnPayload, returnReady } from "../aduanaQuoteFlow";
import { requestAduanaPricing, type AduanaQuoteNotice } from "../aduanaQuoteFlowApi";

vi.mock("../aduanaQuoteFlowApi", () => ({ requestAduanaPricing: vi.fn() }));

beforeEach(() => vi.resetAllMocks());

describe("requestPricingAfterSave", () => {
  test("only a save that worked, with the request chosen, asks Pricing", async () => {
    expect(await requestPricingAfterSave("save_only", { saved: true, quoteId: 50 })).toBeNull();
    expect(await requestPricingAfterSave("save_and_request", { saved: false, quoteId: 50 })).toBeNull();

    expect(requestAduanaPricing).not.toHaveBeenCalled();
  });

  test("a request sent reports the server's message", async () => {
    vi.mocked(requestAduanaPricing).mockResolvedValue({ estadoflag: true, mensaje: "Enviamos la solicitud a ANA.", tipomensaje: "TMSGSUC", data: [] });

    expect(await requestPricingAfterSave("save_and_request", { saved: true, quoteId: 50 })).toEqual({
      estadoflag: true,
      mensaje: "Enviamos la solicitud a ANA.",
    });
    expect(requestAduanaPricing).toHaveBeenCalledWith(50, null);
  });

  test("a refused request says why; a lost connection says the quote was saved anyway", async () => {
    const reason = "Esta cotización no tiene pricing asignado. Edítala y elige uno en el campo Pricing.";
    vi.mocked(requestAduanaPricing).mockResolvedValueOnce({ estadoflag: false, mensaje: reason, tipomensaje: "TMSGADV", data: [] });
    expect(await requestPricingAfterSave("save_and_request", { saved: true, quoteId: 50 })).toEqual({ estadoflag: false, mensaje: reason });

    vi.mocked(requestAduanaPricing).mockResolvedValueOnce({ estadoflag: false, mensaje: "No pudimos conectar con el servidor.", tipomensaje: "TMSGERR", data: [] });
    expect((await requestPricingAfterSave("save_and_request", { saved: true, quoteId: 50 }))?.mensaje).toMatch(/^Guardamos la cotización, pero/);
  });
});

describe("returning a quote to Sales", () => {
  const ONE = [{ id: 1, name: "OBSERVADA" }];
  const TWO = [...ONE, { id: 2, name: "INCOMPLETA" }];

  test("with a single return status the server picks it, so none is asked nor sent", () => {
    expect(returnReady(ONE, null, " falta el peso ")).toBe(true);
    expect(returnPayload(ONE, null, " falta el peso ")).toEqual({ reason: "falta el peso" });
  });

  test("with several, one must be chosen and is sent", () => {
    expect(returnReady(TWO, null, "falta el peso")).toBe(false);
    expect(returnPayload(TWO, 2, "falta el peso")).toEqual({ reason: "falta el peso", status_id: 2 });
  });

  test("a reason is always needed, and so is a status to return to", () => {
    expect(returnReady(ONE, null, "   ")).toBe(false);
    expect(returnReady([], null, "falta el peso")).toBe(false);
  });
});

test("a notice shows the shipment with its subtype, as the request dialog does", () => {
  const notice: AduanaQuoteNotice = {
    notification_id: 1, kind: "pricing_request", branch_id: 1, quote_id: 50, quote_code: "12-A", client_name: "CLIENTE SA",
    created_by_name: "VENDEDOR", pricing_notes: null, created_at: "04/12/2026 10:00", client_phone: null, transport_name: "Marítimo",
    shipment_name: "LCL", shipment_subtype: "INDIVIDUAL", containers: [], origin: null, destination: null, goods_value: null,
    weight: null, volume: null, priority_name: null, priority_color: null, return_reason: null, last_message_direction: null,
  };

  expect(pricingRequestDetails(noticeAsQuoteNotice(notice))).toContainEqual(
    expect.objectContaining({ label: "Tipo de Embarque", value: "LCL INDIVIDUAL" }),
  );
  expect(noticeAsQuoteNotice({ ...notice, kind: "from_pricing" }).kind).toBe("pricing_request");
});
